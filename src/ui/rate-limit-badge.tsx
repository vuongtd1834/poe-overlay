import { useTranslation } from "react-i18next";
import type { RateLimitState } from "./tauri-contract-types";

interface Props {
  limits: Record<string, RateLimitState>;
  /** Seconds left on the longest active lock (0 = not blocked). */
  remainingSecs: number;
}

/** Most-used window across buckets, as "used/max". */
function busiest(limits: Record<string, RateLimitState>) {
  let best: { used: number; max: number } | null = null;
  for (const s of Object.values(limits)) {
    for (const w of s.windows) {
      if (!best || w.used / Math.max(1, w.max) > best.used / Math.max(1, best.max)) best = w;
    }
  }
  return best;
}

export function RateLimitBadge({ limits, remainingSecs }: Props) {
  const { t } = useTranslation();
  const blocked = remainingSecs > 0;
  const b = busiest(limits);
  return (
    <span
      className={`badge ${blocked ? "badge-bad" : "badge-ok"}`}
      role="status"
      data-testid="rate-limit-badge"
      title={t("limit.title")}
    >
      {blocked
        ? t("limit.blocked", { secs: remainingSecs })
        : b
          ? t("limit.usage", { used: b.used, max: b.max })
          : t("limit.idle")}
    </span>
  );
}
