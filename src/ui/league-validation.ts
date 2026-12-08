/**
 * Saved-league validation. Temp leagues end (e.g. before a major patch) and trade2 then answers
 * every search in that league with 400 "Invalid query", so a saved league must be checked
 * against the live list instead of being trusted forever.
 */
import type { League } from "./tauri-contract-types";

/** League shown to the user after an automatic switch. */
export interface LeagueSwitchNotice {
  from: string;
  to: string;
}

/**
 * League to switch to, or `null` to keep `saved`.
 * Switches when nothing is saved or the saved league is no longer listed; an empty list means
 * "unknown" (fetch failed), never "every league ended", so it never triggers a switch.
 * `leagues[0]` is GGG's first entry: the current challenge league while one runs.
 */
export function replacementLeague(saved: string, leagues: League[]): string | null {
  if (!leagues.length) return null;
  if (saved && leagues.some((l) => l.id === saved)) return null;
  return leagues[0].id;
}
