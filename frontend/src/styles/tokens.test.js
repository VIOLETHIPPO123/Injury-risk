// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Read from disk: Vitest turns a CSS import into an empty string, even with ?raw.
const SRC = fileURLToPath(new URL("..", import.meta.url));
const TOKENS = readFileSync(join(SRC, "styles/tokens.css"), "utf8");

// Every stylesheet and source file but the tests and tokens.css: { path: text }.
function sources(dir = SRC) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    if (!/\.(css|js|jsx)$/.test(entry.name) || /\.test\.jsx?$/.test(entry.name)) return [];
    if (entry.name === "tokens.css") return [];
    // Google's logo keeps Google's own colors, as its brand rules require.
    if (entry.name === "GoogleSignInButton.jsx") return [];
    return [[relative(SRC, path), readFileSync(path, "utf8")]];
  });
}
const SOURCES = Object.fromEntries(sources());

// The custom properties in one block of tokens.css: { name: value }.
function properties(block) {
  const found = {};
  for (const [, name, value] of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    found[name] = value.replace(/\/\*.*?\*\//g, "").trim();
  }
  return found;
}

const darkStart = TOKENS.indexOf("@media (prefers-color-scheme: dark)");
// The light theme is the first :root block; overrides (the phone sizes, dark mode) follow it.
const LIGHT = properties(TOKENS.slice(0, TOKENS.indexOf("@media")));
const DARK = { ...LIGHT, ...properties(TOKENS.slice(darkStart)) };

// A token's color as [r, g, b, alpha], following var() references.
function color(theme, name) {
  const value = theme[name];
  if (value === undefined) throw new Error(`No token --${name}`);
  const ref = value.match(/^var\(--([\w-]+)\)$/);
  if (ref) return color(theme, ref[1]);
  const hex = value.match(/^#([0-9a-f]+)$/i);
  if (hex) {
    let digits = hex[1];
    if (digits.length === 3) digits = [...digits].map((d) => d + d).join("");
    const [r, g, b, a = 255] = digits.match(/../g).map((pair) => parseInt(pair, 16));
    return [r, g, b, a / 255];
  }
  const rgba = value.match(/^rgba?\(([^)]+)\)$/);
  if (rgba) {
    const [r, g, b, a = 1] = rgba[1].split(",").map(Number);
    return [r, g, b, a];
  }
  throw new Error(`--${name} isn't a color: ${value}`);
}

// A see-through color as it shows over an opaque one.
function over([r, g, b, a], [br, bg, bb]) {
  return [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a), 1];
}

function luminance([r, g, b]) {
  const channel = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

// The contrast ratio of a text color on a background, either of which may be a tint over the page.
function contrast(theme, text, background) {
  const page = color(theme, "bg");
  const behind = over(color(theme, background), page);
  const front = over(color(theme, text), behind);
  const [lighter, darker] = [luminance(front), luminance(behind)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

// [text, background, minimum]: 4.5 for text (WCAG AA), 3 for large text and shapes.
const PAIRS = [
  ["text", "bg", 4.5],
  ["text-h", "bg", 4.5],
  ["text", "surface-sunken", 4.5],
  ["text-h", "surface-sunken", 4.5],
  ["text-h", "surface-raised", 4.5],
  ["accent-strong", "bg", 4.5],
  ["accent-strong", "accent-bg", 4.5],
  ["on-accent", "accent-strong", 4.5],
  ["risk-low-text", "bg", 4.5],
  ["risk-medium-text", "bg", 4.5],
  ["risk-high-text", "bg", 4.5],
  ["risk-unknown-text", "bg", 4.5],
  ["risk-low-text", "risk-low-bg", 4.5],
  ["risk-light-text", "risk-light-bg", 4.5],
  ["risk-light-text", "bg", 4.5],
  ["risk-light", "bg", 3],
  ["risk-medium-text", "risk-medium-bg", 4.5],
  ["risk-high-text", "risk-high-bg", 4.5],
  ["risk-unknown-text", "surface-sunken", 4.5],
  ["accent", "bg", 3],
  ["risk-low", "bg", 3],
  ["risk-medium", "bg", 3],
  ["risk-high", "bg", 3],
  ["text-h", "risk-low-bg", 4.5],
  ["text-h", "risk-medium-bg", 4.5],
  ["text-h", "risk-high-bg", 4.5],
  ["text-h", "injured-bg-soft", 4.5],
  ["injured-text", "injured-bg", 4.5],
  ["caution-text", "caution-bg", 4.5],
  ["danger", "danger-bg", 4.5],
  ["section-search", "bg", 3],
  ["section-my-roster", "bg", 3],
  ["section-about", "bg", 3],
];

describe.each([
  ["light", LIGHT],
  ["dark", DARK],
])("%s theme", (_, theme) => {
  it.each(PAIRS)("--%s on --%s has a contrast of at least %s", (text, background, minimum) => {
    expect(contrast(theme, text, background)).toBeGreaterThanOrEqual(minimum);
  });
});

describe("tokens", () => {
  it("are each defined once per block (the light theme, then each override)", () => {
    const names = (block) => [...block.matchAll(/^\s*--([\w-]+):/gm)].map((m) => m[1]);
    for (const block of TOKENS.split("@media")) {
      const all = names(block);
      expect(all.filter((name, i) => all.indexOf(name) !== i)).toEqual([]);
    }
  });

  it("are the only raw colors: no other file writes a hex, rgb() or hsl() color", () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(40);
    const offenders = Object.entries(SOURCES).flatMap(([path, text]) =>
      [...text.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(\s*\d/gi)]
        .map((m) => `${path}: ${m[0]}`),
    );
    expect(offenders).toEqual([]);
  });

  it("are the only place a stylesheet defines a custom property", () => {
    const offenders = Object.entries(SOURCES)
      .filter(([path]) => path.endsWith(".css"))
      .flatMap(([path, text]) => [...text.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => `${path}: ${m[1]}`))
      // Per-element values a component sets from a token, e.g. a feature card's own color.
      .filter((line) => !/--(card-color|section-color|shift)$/.test(line));
    expect(offenders).toEqual([]);
  });
});
