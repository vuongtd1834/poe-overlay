import { useTranslation } from "react-i18next";
import { formatAmount } from "./format-helpers";

/** Auto primary unit (divine when >= 1 div, else exalted) and the other unit alongside. */
export function CurrencyAmount({ exalted, divine }: { exalted: number; divine: number }) {
  const { t } = useTranslation();
  const divinePrimary = divine >= 1;
  const primary = divinePrimary
    ? `${formatAmount(divine)} ${t("currency.divine")}`
    : `${formatAmount(exalted)} ${t("currency.exalted")}`;
  const secondary = divinePrimary
    ? `${formatAmount(exalted)} ${t("currency.exalted")}`
    : `${formatAmount(divine)} ${t("currency.divine")}`;
  return (
    <span className="currency-amount">
      <strong data-testid="currency-primary">{primary}</strong>
      <span className="muted" data-testid="currency-secondary">
        {" "}
        ({secondary})
      </span>
    </span>
  );
}
