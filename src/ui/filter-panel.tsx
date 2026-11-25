import { useTranslation } from "react-i18next";
import { ITEM_NUMERIC_KEYS, type ItemNumericKey } from "./app-state-reducer";
import { FilterMinInput } from "./filter-min-input";
import { FilterStatRow } from "./filter-stat-row";
import type { ParsedItem } from "../parser";
import type { FilterNumeric, FilterPreset, StatFilter } from "../trade-query";

interface Props {
  item: ParsedItem;
  preset: FilterPreset;
  searching: boolean;
  blocked: boolean;
  /** No league chosen: a search would 404 and waste a rate-limit slot. */
  noLeague: boolean;
  onStat: (index: number, patch: Partial<StatFilter>) => void;
  onItemFilter: (key: ItemNumericKey, patch: Partial<FilterNumeric>) => void;
  onSearch: () => void;
}

/** Pre-ticked filters; no request is sent until the user presses Search. */
export function FilterPanel({
  item,
  preset,
  searching,
  blocked,
  noLeague,
  onStat,
  onItemFilter,
  onSearch,
}: Props) {
  const { t } = useTranslation();
  const numeric = ITEM_NUMERIC_KEYS.flatMap((key) => {
    const f = preset.filters[key];
    return f ? [[key, f] as const] : [];
  });
  return (
    <section className="panel" aria-label={t("filters.title")}>
      <h2>{t("filters.title")}</h2>
      {numeric.length > 0 && (
        <ul className="stat-list">
          {numeric.map(([key, f]) => (
            <li className="stat-row" key={key}>
              <label className="stat-label">
                <input
                  type="checkbox"
                  checked={!f.disabled}
                  onChange={(e) => onItemFilter(key, { disabled: !e.target.checked })}
                />
                <span>{t(`filters.item.${key}`)}</span>
              </label>
              <span className="range">
                <FilterMinInput
                  label={`${t(`filters.item.${key}`)} ${t("filters.min")}`}
                  value={f.value}
                  disabled={f.disabled}
                  onValue={(v) =>
                    onItemFilter(
                      key,
                      v === null ? { disabled: true } : { value: v, disabled: false },
                    )
                  }
                />
                <input
                  type="number"
                  aria-label={`${t(`filters.item.${key}`)} ${t("filters.max")}`}
                  value={f.max ?? ""}
                  onChange={(e) =>
                    onItemFilter(key, {
                      max: e.target.value === "" ? undefined : Number(e.target.value),
                    })
                  }
                />
              </span>
            </li>
          ))}
        </ul>
      )}
      <ul className="stat-list">
        {preset.stats.map((stat, i) =>
          stat.hidden ? null : (
            <FilterStatRow
              key={`${stat.tradeId.join("|")}-${i}`}
              stat={stat}
              onChange={(p) => onStat(i, p)}
            />
          ),
        )}
        {item.unknownModifiers.map((m, i) => (
          <li className="stat-row stat-unknown" key={`u${i}`}>
            <label className="stat-label">
              <input type="checkbox" disabled checked={false} readOnly />
              <span>{m.text}</span>
            </label>
            <span className="tag tag-warn">{t("filters.unrecognized")}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="primary"
        onClick={onSearch}
        disabled={searching || blocked || noLeague}
      >
        {noLeague
          ? t("filters.noLeague")
          : blocked
            ? t("filters.blocked")
            : searching
              ? t("filters.searching")
              : t("filters.search")}
      </button>
    </section>
  );
}
