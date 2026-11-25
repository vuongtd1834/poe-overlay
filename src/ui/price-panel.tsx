import { useTranslation } from "react-i18next";
import type { PriceState } from "./app-state-reducer";
import { CurrencyAmount } from "./currency-amount";
import { ErrorBanner } from "./error-banner";
import { formatRelativeTime } from "./format-helpers";
import type { AppLanguage } from "./tauri-contract-types";

interface Props {
  price: PriceState;
  language: AppLanguage;
  filtersShown: boolean;
  onSearchTrade: () => void;
  now?: number;
}

/** Aggregator (poe.ninja) price; null result offers the trade search instead. */
export function PricePanel({ price, language, filtersShown, onSearchTrade, now }: Props) {
  const { t } = useTranslation();
  return (
    <section className="panel" aria-label={t("price.title")}>
      <h2>{t("price.title")}</h2>
      {price.status === "loading" && <p className="muted">{t("price.loading")}</p>}
      {price.status === "error" && <ErrorBanner error={price.error} />}
      {price.status === "done" && price.entry && (
        <div>
          <CurrencyAmount exalted={price.entry.exalted} divine={price.entry.divine} />
          <p className="muted small">
            {price.entry.listingCount != null &&
              `${t("price.listings", { count: price.entry.listingCount })} · `}
            {t("price.updated", {
              when: formatRelativeTime(
                new Date(price.entry.updatedAt).toISOString(),
                now ?? Date.now(),
                language,
              ),
            })}
            {price.entry.stale && <span className="tag tag-warn"> {t("price.stale")}</span>}
          </p>
        </div>
      )}
      {price.status === "done" && !price.entry && <p>{t("price.noAggregator")}</p>}
      {!filtersShown && (
        <button type="button" onClick={onSearchTrade}>
          {t("price.searchTrade")}
        </button>
      )}
    </section>
  );
}
