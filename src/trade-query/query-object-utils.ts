/**
 * Tiny helpers for building the trade query object deterministically.
 * Replaces EE2's `dot-prop` setProperty; adds canonical (sorted-key) JSON for
 * cache hashing.
 */

/** Set `obj[a][b][c] = value` for path "a.b.c", creating objects. Skips undefined. */
export function setIn(obj: object, path: string, value: unknown): void {
  if (value === undefined) return;
  const keys = path.split(".");
  let cur = obj as Record<string, unknown>;
  for (let i = 0; i < keys.length - 1; i++) {
    const next = cur[keys[i]];
    cur = (typeof next === "object" && next !== null ? next : (cur[keys[i]] = {})) as Record<
      string,
      unknown
    >;
  }
  cur[keys[keys.length - 1]] = value;
}

/** Only finite numbers reach the query (UI may hold "" / NaN while typing). */
export const finiteNumber = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, sortKeys(v)]),
    );
  }
  return value;
}

/** JSON with recursively sorted object keys (array order preserved). */
export function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}
