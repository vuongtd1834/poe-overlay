import { useTranslation } from "react-i18next";
import type { SearchState } from "./app-state-reducer";
import { ErrorBanner } from "./error-banner";
import { formatAmount, formatRelativeTime } from "./format-helpers";
import type { AppLanguage } from "./tauri-contract-types";

interface Props {
  search: SearchState;
  language: AppLanguage;
  blocked: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
  /** Opens this query on the official trade site in the default browser. */
  onOpenTrade: () => void;
  now?: number;
}

/**
 * Price / amount / listed-time rows (no seller names by design) + a last column linking to the
 * trade site search page (where the seller can be contacted) + total + load more.
 */
export function ListingTable({
  search,
  language,
  blocked,
  onLoadMore,
  onRetry,
  onOpenTrade,
  now,
}: Props) {
  const { t } = useTranslation();
  if (search.status === "idle") return null;
  const clock = now ?? Date.now();
  const hasMore = search.listings.length < search.ids.length;
  return (
    <section className="panel" aria-label={t("listings.title")}>
      <h2>{t("listings.title")}</h2>
      {search.error && (
        <ErrorBanner error={search.error} onRetry={search.listings.length ? onLoadMore : onRetry} />
      )}
      {search.status === "loading" && <p className="muted">{t("filters.searching")}</p>}
      {search.status === "done" && search.total === 0 && (
        <p className="banner">{t("listings.noResults")}</p>
      )}
      {search.listings.length > 0 && (
        <>
          <p className="muted small">{t("listings.total", { count: search.total })}</p>
          <table>
            <thead>
              <tr>
                <th>{t("listings.price")}</th>
                <th>{t("listings.amount")}</th>
                <th>{t("listings.listed")}</th>
                <th>{t("listings.link")}</th>
              </tr>
            </thead>
            <tbody>
              {search.listings.map((l) => (
                <tr key={l.id}>
                  <td>{l.priceCurrency ?? "-"}</td>
                  <td>{l.priceAmount == null ? "-" : formatAmount(l.priceAmount)}</td>
                  <td>{formatRelativeTime(l.indexed, clock, language)}</td>
                  <td>
                    <button
                      type="button"
                      className="link-button"
                      title={t("listings.openTradeHint")}
                      aria-label={t("listings.openTradeHint")}
                      onClick={onOpenTrade}
                    >
                      {t("listings.openTrade")} <span aria-hidden="true">↗</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {hasMore && search.status !== "loading" && (
        <button
          type="button"
          onClick={onLoadMore}
          disabled={blocked || search.status === "loadingMore"}
        >
          {t("listings.loadMore")}
        </button>
      )}
    </section>
  );
}
