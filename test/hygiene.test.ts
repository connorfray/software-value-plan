/**
 * House rules over every file a reader can see: src, test, index.html and README.md.
 * No real company names are listed here; a private scanner covers those.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, test } from "vitest";
import { BANNED_APIS, textProblem } from "./banned.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SKIP = new Set(["test/hygiene.test.ts", "test/banned.ts"]);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const files = [...walk(join(ROOT, "src")), ...walk(join(ROOT, "test")), join(ROOT, "index.html"), join(ROOT, "README.md")]
  .map((path) => ({ path, name: relative(ROOT, path).split(sep).join("/") }))
  .filter((f) => !SKIP.has(f.name));

describe("hygiene", () => {
  test("finds the files it should check", () => {
    assert.ok(files.some((f) => f.name === "src/main.ts"));
    assert.ok(files.some((f) => f.name === "README.md"));
    assert.ok(files.some((f) => f.name === "test/contract-math.test.ts"));
  });

  for (const file of files) {
    test(file.name, () => {
      const text = readFileSync(file.path, "utf8");
      const problem = textProblem(text);
      assert.equal(problem, null, `${file.name} ${problem}`);
      for (const api of BANNED_APIS) {
        assert.ok(!text.includes(api), `${file.name} uses ${api}`);
      }
      if (!file.name.startsWith("src/lib/contract-math/")) {
        assert.ok(!/import[^;]*\bsavingsSummary\b[^;]*from/.test(text), `${file.name} imports savingsSummary`);
      }
    });
  }
});
