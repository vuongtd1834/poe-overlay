/** Lock countdown derived from `rate-limit-state` snapshots + receive time. */
import { useEffect, useState } from "react";
import type { RateLimitState } from "./tauri-contract-types";

/** Max remaining lock seconds across all buckets at time `now` (ms). */
export function remainingLockSecs(
  limits: Record<string, RateLimitState>,
  receivedAt: number,
  now: number,
): number {
  const elapsed = Math.max(0, Math.floor((now - receivedAt) / 1000));
  let max = 0;
  for (const s of Object.values(limits)) {
    if (s.lockedForSecs) max = Math.max(max, s.lockedForSecs - elapsed);
  }
  return max;
}

/** Re-renders every second while a lock is active. */
export function useLockRemaining(
  limits: Record<string, RateLimitState>,
  receivedAt: number,
): number {
  const [now, setNow] = useState(() => Date.now());
  const remaining = remainingLockSecs(limits, receivedAt, now);
  useEffect(() => {
    setNow(Date.now());
  }, [limits, receivedAt]);
  useEffect(() => {
    if (remaining <= 0) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [remaining > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  return remaining;
}
