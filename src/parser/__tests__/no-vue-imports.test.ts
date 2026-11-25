/** Guard: the ported EE2 code must stay decoupled from Vue (and EE2 aliases). */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(__dirname, "../..");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

describe("decoupling", () => {
  const files = walk(SRC).filter((f) => !f.endsWith("no-vue-imports.test.ts"));
  it("has no vue / vueuse / EE2 `@/` imports in src/", () => {
    const bad = files.filter((f) =>
      /from\s+["'](vue|@vueuse\/[^"']*|@\/[^"']*)["']/.test(readFileSync(f, "utf8")),
    );
    expect(bad).toEqual([]);
  });
});
