import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ParseFailure } from "./app-state-reducer";

const KNOWN = new Set(["empty", "too_long", "wrong_language", "unknown", "parse_error"]);

/** Friendly parse failure + copy-raw button (for bug reports). */
export function ParseErrorView({ failure }: { failure: ParseFailure }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const key = failure.code.replace(/^item\./, "");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(failure.rawText);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <section className="panel" role="alert">
      <h2>{t("parse.title")}</h2>
      <p>{t(`parse.error.${KNOWN.has(key) ? key : "parse_error"}`)}</p>
      {key === "wrong_language" && <p className="muted small">{failure.message}</p>}
      <button type="button" onClick={() => void copy()}>
        {copied ? t("parse.copied") : t("parse.copyRaw")}
      </button>
    </section>
  );
}
