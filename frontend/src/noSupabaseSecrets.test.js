// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

// The frontend only talks to our backend. A Supabase project URL or key in the source would ship
// to every browser, so none may appear in any frontend file. The files are read from disk:
// Vitest turns a CSS import into an empty string, even with ?raw, which would hide a stylesheet.
const SRC = fileURLToPath(new URL(".", import.meta.url));

function sources(dir = SRC) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(js|jsx|css|html)$/.test(entry.name) ? [[relative(SRC, path), readFileSync(path, "utf8")]] : [];
  });
}

test("no frontend file contains a Supabase URL or key", () => {
  const files = sources();
  const offenders = files
    .filter(([path]) => !path.endsWith("noSupabaseSecrets.test.js"))
    .filter(([, text]) => /supabase\.co|supabase_url|supabase_anon|anon[_-]?key|sb_publishable_|sb_secret_/i.test(text))
    .map(([path]) => path);

  expect(files.filter(([path]) => path.endsWith(".css")).length).toBeGreaterThan(20);
  expect(files.every(([, text]) => text.length > 0)).toBe(true);
  expect(offenders).toEqual([]);
});
