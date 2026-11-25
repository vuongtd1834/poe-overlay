import type { UiError } from "./app-state-reducer";

const isObj = (e: unknown): e is Record<string, unknown> => typeof e === "object" && e !== null;

/** Normalise anything thrown by a Tauri command into a `UiError`. */
export function toUiError(e: unknown): UiError {
  if (isObj(e) && typeof e.kind === "string") {
    switch (e.kind) {
      case "rate_limited":
        return { kind: "rate_limited", retryAfterSecs: Number(e.retryAfterSecs) || 0 };
      case "network":
      case "io":
      case "parse":
        return { kind: e.kind, message: String(e.message ?? "") };
      case "upstream":
        return {
          kind: "upstream",
          status: Number(e.status) || 0,
          message: String(e.message ?? ""),
        };
    }
  }
  return { kind: "unknown", message: e instanceof Error ? e.message : String(e) };
}

/** Rust gate cancel maps to Network "request superseded": a newer search won; stay silent. */
export function isSupersededError(e: UiError): boolean {
  return e.kind === "network" && /superseded/i.test(e.message);
}
