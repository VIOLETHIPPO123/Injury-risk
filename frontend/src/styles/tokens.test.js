// Guards the design system (DEV-118) by reading the stylesheets themselves:
//  - every color, font size, spacing step and corner radius comes from tokens.css;
//  - every color token has a dark-mode value;
//  - the text/background pairs the components use meet WCAG AA in both themes.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
const TOKENS_FILE = join(SRC, "styles", "tokens.css");

const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

function cssFiles(dir = SRC) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return cssFiles(path);
    return entry.name.endsWith(".css") ? [path] : [];
  });
}

// The body of the first `:root { … }` at or after `from`, braces balanced.
function rootBlock(css, from = 0) {
  const start = css.indexOf(":root {", from);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(css.indexOf("{", start) + 1, i);
  }
  throw new Error("unbalanced :root block");
}

function declarations(block) {
  return [...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [
    name,
    value.trim().replace(/\s+/g, " "),
  ]);
}

const tokensCss = stripComments(readFileSync(TOKENS_FILE, "utf8"));
const lightDecls = declarations(rootBlock(tokensCss));
const darkDecls = declarations(rootBlock(tokensCss, tokensCss.indexOf("prefers-color-scheme: dark")));
const light = Object.fromEntries(lightDecls);
const dark = { ...light, ...Object.fromEntries(darkDecls) };

const LITERAL_COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(/i;

// ---- Color math (WCAG 2.x relative luminance) ----

function parseHex(hex) {
  let h = hex.slice(1);
  if (h.length <= 4) h = [...h].map((c) => c + c).join("");
  const n = (i) => parseInt(h.slice(i, i + 2), 16);
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
}

// Resolves a token's value to { r, g, b, a } for the given theme's tokens.
function resolve(value, theme) {
  const v = value.trim();
  const ref = v.match(/^var\((--[\w-]+)\)$/);
  if (ref) return resolve(theme[ref[1]], theme);
  if (v.startsWith("#")) return parseHex(v);
  if (v === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  const rgb = v.match(/^rgba?\(([^)]+)\)$/);
  if (rgb) {
    const [r, g, b, a = 1] = rgb[1].split(",").map(Number);
    return { r, g, b, a };
  }
  // color-mix(in srgb, A p%, B): B is either `transparent` (A at p% opacity) or a color.
  const mix = v.match(/^color-mix\(in srgb, (.+) (\d+)%, (.+)\)$/);
  if (mix) {
    const a = resolve(mix[1], theme);
    const p = Number(mix[2]) / 100;
    if (mix[3].trim() === "transparent") return { ...a, a: a.a * p };
    const b = resolve(mix[3], theme);
    const lerp = (k) => a[k] * p + b[k] * (1 - p);
    return { r: lerp("r"), g: lerp("g"), b: lerp("b"), a: 1 };
  }
  throw new Error(`Can't resolve color: ${value}`);
}

const over = (top, bottom) => {
  const k = (c) => top[c] * top.a + bottom[c] * (1 - top.a);
  return { r: k("r"), g: k("g"), b: k("b"), a: 1 };
};

function luminance({ r, g, b }) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

// The contrast of a text token on a background token, both laid over the page background.
function contrast(fgToken, bgToken, theme) {
  const page = resolve(theme["--bg"], theme);
  const bg = over(resolve(`var(${bgToken})`, theme), page);
  const fg = over(resolve(`var(${fgToken})`, theme), bg);
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Text color → backgrounds it's drawn on somewhere in the app.
const TEXT_PAIRS = {
  "--text": ["--bg", "--code-bg", "--accent-bg", "--risk-safe-bg", "--risk-caution-bg", "--risk-high-bg"],
  "--text-h": ["--bg", "--code-bg", "--accent-bg", "--risk-safe-bg", "--risk-caution-bg", "--risk-high-bg"],
  "--accent": ["--bg", "--accent-bg"],
  "--on-accent": ["--accent"],
  "--danger": ["--bg", "--danger-bg"],
  "--risk-safe-text": ["--bg", "--code-bg", "--risk-safe-bg"],
  "--risk-caution-text": ["--bg", "--code-bg", "--risk-caution-bg"],
  "--risk-high-text": ["--bg", "--code-bg", "--risk-high-bg"],
  "--risk-muted-text": ["--bg", "--code-bg"],
};

// ---- Tests ----

describe("design tokens", () => {
  it("defines each token once per theme", () => {
    for (const decls of [lightDecls, darkDecls]) {
      const names = decls.map(([name]) => name);
      expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
    }
  });

  it("gives every color token a dark-mode value", () => {
    const literalColors = lightDecls.filter(([, value]) => LITERAL_COLOR.test(value)).map(([n]) => n);
    const darkNames = new Set(darkDecls.map(([name]) => name));

    expect(literalColors.filter((name) => !darkNames.has(name))).toEqual([]);
  });

  it("isn't redefined in any other stylesheet", () => {
    const offenders = cssFiles()
      .filter((file) => file !== TOKENS_FILE)
      .flatMap((file) =>
        declarations(stripComments(readFileSync(file, "utf8")))
          .filter(([name]) => name in light)
          .map(([name]) => `${relative(SRC, file)}: ${name}`),
      );

    expect(offenders).toEqual([]);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ])("keeps text contrast at WCAG AA (4.5:1) in the %s theme", (_, theme) => {
    const failures = Object.entries(TEXT_PAIRS).flatMap(([fg, bgs]) =>
      bgs
        .map((bg) => [bg, contrast(fg, bg, theme)])
        .filter(([, ratio]) => ratio < 4.5)
        .map(([bg, ratio]) => `${fg} on ${bg}: ${ratio.toFixed(2)}:1`),
    );

    expect(failures).toEqual([]);
  });
});

describe("stylesheets", () => {
  const others = cssFiles().filter((file) => file !== TOKENS_FILE);

  it("use color tokens instead of hard-coded colors", () => {
    const offenders = others.flatMap((file) =>
      stripComments(readFileSync(file, "utf8"))
        .split("\n")
        .filter((line) => LITERAL_COLOR.test(line))
        .map((line) => `${relative(SRC, file)}: ${line.trim()}`),
    );

    expect(offenders).toEqual([]);
  });

  it("use tokens for font sizes, spacing and corner radius", () => {
    const SIZED = /^\s*(font-size|padding[\w-]*|margin[\w-]*|gap|row-gap|column-gap|border-radius)\s*:\s*([^;]+);/;
    // Whatever's left once the var(--…) references are taken out must be one of these.
    const ALLOWED = new Set(["", "0", "auto", "inherit", "calc", "-1", "*", "+"]);

    const offenders = others.flatMap((file) =>
      stripComments(readFileSync(file, "utf8"))
        .split("\n")
        .filter((line) => {
          const match = line.match(SIZED);
          if (!match) return false;
          const rest = match[2].replace(/var\(--[\w-]+\)/g, " ").replace(/[()]/g, " ");
          return rest.split(/\s+/).some((part) => !ALLOWED.has(part));
        })
        .map((line) => `${relative(SRC, file)}: ${line.trim()}`),
    );

    expect(offenders).toEqual([]);
  });
});
