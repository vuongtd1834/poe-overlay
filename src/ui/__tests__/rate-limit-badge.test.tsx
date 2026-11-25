import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n } from "../../i18n/i18n-init";
import { RateLimitBadge } from "../rate-limit-badge";
import { remainingLockSecs, useLockRemaining } from "../rate-limit-countdown";
import type { RateLimitState } from "../tauri-contract-types";

const locked = (secs: number): Record<string, RateLimitState> => ({
  search: { key: "search", policy: "p", windows: [], lockedForSecs: secs },
});

function Harness({ limits, at }: { limits: Record<string, RateLimitState>; at: number }) {
  const remaining = useLockRemaining(limits, at);
  return <RateLimitBadge limits={limits} remainingSecs={remaining} />;
}

describe("rate limit countdown", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    initI18n("en");
  });
  afterEach(() => vi.useRealTimers());

  it("computes remaining seconds from snapshot time", () => {
    expect(remainingLockSecs(locked(10), 1000, 4500)).toBe(7);
    expect(remainingLockSecs(locked(2), 0, 9000)).toBe(0);
    expect(remainingLockSecs({}, 0, 0)).toBe(0);
  });

  it("ticks down each second and clears when expired", () => {
    const limits = locked(3);
    render(<Harness limits={limits} at={Date.now()} />);
    expect(screen.getByTestId("rate-limit-badge").textContent).toBe("Rate limited: 3s");
    act(() => void vi.advanceTimersByTime(1000));
    expect(screen.getByTestId("rate-limit-badge").textContent).toBe("Rate limited: 2s");
    act(() => void vi.advanceTimersByTime(2000));
    expect(screen.getByTestId("rate-limit-badge").textContent).toBe("Rate: idle");
  });

  it("shows busiest window usage when not locked", () => {
    const limits = {
      search: {
        key: "search",
        policy: null,
        lockedForSecs: null,
        windows: [
          { hits: 1, periodSecs: 10, max: 10, used: 2 },
          { hits: 1, periodSecs: 60, max: 20, used: 15 },
        ],
      },
    };
    render(<RateLimitBadge limits={limits} remainingSecs={0} />);
    expect(screen.getByTestId("rate-limit-badge").textContent).toBe("Rate 15/20");
  });
});
