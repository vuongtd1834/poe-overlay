import { useTranslation } from "react-i18next";
import {
  ELEMENTAL_INFO_KEYS,
  ItemIsElementalModifier,
  type StatFilter,
  type StatFilterRoll,
} from "../trade-query";

interface Props {
  stat: StatFilter;
  onChange: (patch: Partial<StatFilter>) => void;
}

const ELEMENTS = [
  ["any", ItemIsElementalModifier.Any],
  ["fire", ItemIsElementalModifier.Fire],
  ["cold", ItemIsElementalModifier.Cold],
  ["lightning", ItemIsElementalModifier.Lightning],
] as const;

const toBound = (v: string): number | "" => (v === "" ? "" : Number(v));

/** One stat/property row: checkbox + text + min/max (+ element picker for elemental DPS). */
export function FilterStatRow({ stat, onChange }: Props) {
  const { t } = useTranslation();
  const roll = stat.roll;
  const setRoll = (patch: Partial<StatFilterRoll>) =>
    roll && onChange({ roll: { ...roll, ...patch } });
  const elemental = stat.additionalInfo?.elementalInfo;

  // Picking an element copies that entry's roll into `roll` (as EE2 does).
  const pickElement = (value: number) => {
    const next = elemental?.[ELEMENTAL_INFO_KEYS[value]];
    onChange({ option: { value }, ...(next ? { roll: { ...next } } : {}) });
  };

  return (
    <li className="stat-row">
      <label className="stat-label">
        <input
          type="checkbox"
          checked={!stat.disabled}
          onChange={(e) => onChange({ disabled: !e.target.checked })}
        />
        <span>{stat.text}</span>
      </label>
      {elemental && (
        <select
          aria-label={t("filters.element.label")}
          value={stat.option?.value ?? ItemIsElementalModifier.Any}
          onChange={(e) => pickElement(Number(e.target.value))}
        >
          {ELEMENTS.map(([key, v]) => (
            <option key={key} value={v}>
              {t(`filters.element.${key}`)}
            </option>
          ))}
        </select>
      )}
      {roll && (
        <span className="range">
          <input
            type="number"
            aria-label={`${stat.text} ${t("filters.min")}`}
            value={roll.min ?? ""}
            onChange={(e) => setRoll({ min: toBound(e.target.value) })}
          />
          <input
            type="number"
            aria-label={`${stat.text} ${t("filters.max")}`}
            value={roll.max ?? ""}
            onChange={(e) => setRoll({ max: toBound(e.target.value) })}
          />
        </span>
      )}
    </li>
  );
}
