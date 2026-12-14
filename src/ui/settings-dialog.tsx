import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AppLanguage, League, MouseCopyButton, Settings } from "./tauri-contract-types";

/** Mirrors Rust `clamp_ninja_ttl_min` (settings_model.rs). */
const MIN_TTL_MIN = 5;
const MAX_TTL_MIN = 1440;

interface Props {
  settings: Settings;
  leagues: League[];
  recovered: boolean;
  onSave: (s: Settings) => Promise<void>;
  onClose: () => void;
  onReloadLeagues: () => void;
}

export function SettingsDialog({
  settings,
  leagues,
  recovered,
  onSave,
  onClose,
  onReloadLeagues,
}: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(settings);
  const [error, setError] = useState(false);
  const leagueIds = leagues.some((l) => l.id === draft.league)
    ? leagues
    : draft.league
      ? [{ id: draft.league, text: draft.league }, ...leagues]
      : leagues;

  // Dialog may open before the auto-picked league arrives; never persist "" over it.
  const league = draft.league || leagueIds[0]?.id || "";

  const save = async () => {
    try {
      await onSave({ ...draft, league });
      onClose();
    } catch {
      setError(true);
    }
  };

  return (
    <div className="dialog" role="dialog" aria-modal="true" aria-label={t("settings.title")}>
      <h2>{t("settings.title")}</h2>
      {recovered && <p className="banner">{t("settings.recovered")}</p>}
      <label>
        {t("settings.league")}
        <select value={league} onChange={(e) => setDraft({ ...draft, league: e.target.value })}>
          {leagueIds.map((l) => (
            <option key={l.id} value={l.id}>
              {l.text || l.id}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={onReloadLeagues}>
        {t("settings.reloadLeagues")}
      </button>
      <label>
        {t("settings.language")}
        <select
          value={draft.language}
          onChange={(e) => setDraft({ ...draft, language: e.target.value as AppLanguage })}
        >
          <option value="en">English</option>
          <option value="vi">Tiếng Việt</option>
        </select>
      </label>
      <label>
        {t("settings.ninjaTtl")}
        <input
          type="number"
          min={MIN_TTL_MIN}
          max={MAX_TTL_MIN}
          value={draft.ninjaTtlMin}
          onChange={(e) =>
            setDraft({
              ...draft,
              ninjaTtlMin: Math.min(
                MAX_TTL_MIN,
                Math.max(MIN_TTL_MIN, Number(e.target.value) || MIN_TTL_MIN),
              ),
            })
          }
        />
      </label>
      <label>
        {t("settings.mouseCopy")}
        <select
          value={draft.mouseCopyButton}
          onChange={(e) =>
            setDraft({ ...draft, mouseCopyButton: e.target.value as MouseCopyButton })
          }
        >
          <option value="off">{t("settings.mouseCopyOff")}</option>
          <option value="mouse4">{t("settings.mouseCopyMouse4")}</option>
          <option value="mouse5">{t("settings.mouseCopyMouse5")}</option>
        </select>
      </label>
      {draft.mouseCopyButton !== "off" && <p className="hint">{t("settings.mouseCopyHint")}</p>}
      <label className="inline">
        <input
          type="checkbox"
          checked={draft.debug}
          onChange={(e) => setDraft({ ...draft, debug: e.target.checked })}
        />
        {t("settings.debug")}
      </label>
      {error && <p className="banner banner-error">{t("settings.saveFailed")}</p>}
      <div className="row">
        <button type="button" className="primary" onClick={() => void save()}>
          {t("settings.save")}
        </button>
        <button type="button" onClick={onClose}>
          {t("settings.cancel")}
        </button>
      </div>
    </div>
  );
}
