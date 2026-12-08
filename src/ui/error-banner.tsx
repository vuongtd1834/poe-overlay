import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { UiError } from "./app-state-reducer";

/** Counts `secs` down to 0 once per second; restarts whenever `resetKey` changes. */
function useCountdown(secs: number, resetKey: unknown): number {
  const [left, setLeft] = useState(secs);
  useEffect(() => {
    setLeft(secs);
    if (secs <= 0) return;
    const id = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(id);
  }, [secs, resetKey]);
  return left;
}

/** Friendly message per spec §9; server/network detail is English-only by design. */
export function ErrorBanner({ error, onRetry }: { error: UiError; onRetry?: () => void }) {
  const { t } = useTranslation();
  const secsLeft = useCountdown(error.kind === "rate_limited" ? error.retryAfterSecs : 0, error);
  let msg: string;
  let retry = false;
  switch (error.kind) {
    case "rate_limited":
      // Live countdown; manual retry only appears once it reaches 0 (never automatic).
      msg = t("error.rateLimited", { secs: secsLeft });
      retry = secsLeft === 0;
      break;
    case "network":
      msg = t("error.network");
      retry = true;
      break;
    case "io":
      msg = t("error.io");
      break;
    case "upstream":
      msg =
        error.status === 400 ? t("error.badQuery") : t("error.upstream", { status: error.status });
      retry = error.status >= 500;
      break;
    case "open_browser":
      msg = t("error.openBrowser");
      break;
    default:
      msg = t("error.unknown");
      retry = true;
  }
  return (
    <div className="banner banner-error" role="alert">
      <span>{msg}</span>
      {error.kind !== "rate_limited" && "message" in error && error.message && (
        <small className="muted"> {error.message}</small>
      )}
      {retry && onRetry && (
        <button type="button" onClick={onRetry}>
          {t("error.retry")}
        </button>
      )}
    </div>
  );
}
