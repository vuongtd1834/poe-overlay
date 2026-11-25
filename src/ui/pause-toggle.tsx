import { useTranslation } from "react-i18next";

export function PauseToggle({ paused, onToggle }: { paused: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      <span className={`badge ${paused ? "badge-warn" : "badge-ok"}`} data-testid="pause-badge">
        {paused ? t("pause.paused") : t("pause.active")}
      </span>
      <button type="button" aria-pressed={paused} onClick={onToggle}>
        {paused ? t("pause.resume") : t("pause.pause")}
      </button>
    </>
  );
}
