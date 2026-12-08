import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BridgeProvider } from "./ui/bridge-context";
import { FilterPanel } from "./ui/filter-panel";
import { ListingTable } from "./ui/listing-table";
import { ParseErrorView } from "./ui/parse-error-view";
import { RenderErrorBoundary } from "./ui/parse-error-boundary";
import { PauseToggle } from "./ui/pause-toggle";
import { PricePanel } from "./ui/price-panel";
import { RateLimitBadge } from "./ui/rate-limit-badge";
import { useLockRemaining } from "./ui/rate-limit-countdown";
import { SettingsDialog } from "./ui/settings-dialog";
import { realBridge, type TauriBridge } from "./ui/tauri-bridge";
import { useAppController, type ControllerOptions } from "./ui/use-app-controller";
import "./ui/app.css";

interface AppProps extends ControllerOptions {
  /** Injected in tests; defaults to the real Tauri bridge. */
  bridge?: TauriBridge;
}

export function App({ bridge = realBridge, loadGameData }: AppProps) {
  return (
    <BridgeProvider bridge={bridge}>
      <AppBody bridge={bridge} loadGameData={loadGameData} />
    </BridgeProvider>
  );
}

function AppBody({ bridge, loadGameData }: { bridge: TauriBridge } & ControllerOptions) {
  const { t } = useTranslation();
  const c = useAppController(bridge, { loadGameData });
  const { state, dispatch } = c;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const remaining = useLockRemaining(state.limits, state.limitsReceivedAt);
  const blocked = remaining > 0;
  const cur = state.current;
  const language = state.settings?.language ?? "en";

  return (
    <main className="app">
      <header className="topbar">
        <h1>{t("app.title")}</h1>
        <div className="row">
          {/* Badge-only boundary: a bad limiter payload must not blank the whole window. */}
          <RenderErrorBoundary resetKey={state.limitsReceivedAt}>
            <RateLimitBadge limits={state.limits} remainingSecs={remaining} />
          </RenderErrorBoundary>
          <PauseToggle paused={state.paused} onToggle={() => void c.togglePause()} />
          <button type="button" onClick={() => setSettingsOpen(true)} disabled={!state.settings}>
            {t("settings.open")}
          </button>
        </div>
      </header>
      {state.settings && !state.settings.league && <p className="banner">{t("app.noLeague")}</p>}
      {state.leagueNotice && (
        <p className="banner" role="status" data-testid="league-notice">
          {t("app.leagueEnded", { ...state.leagueNotice })}{" "}
          <button type="button" onClick={() => dispatch({ type: "leagueNotice", notice: null })}>
            {t("app.dismiss")}
          </button>
        </p>
      )}
      {state.gameData === "loading" && <p className="muted">{t("app.loading")}</p>}
      {state.gameData === "error" && <p className="banner banner-error">{t("app.dataError")}</p>}
      {settingsOpen && state.settings && (
        <SettingsDialog
          settings={state.settings}
          leagues={state.leagues}
          recovered={state.settingsRecovered}
          onSave={c.saveSettings}
          onClose={() => {
            setSettingsOpen(false);
            dispatch({ type: "dismissRecovered" });
          }}
          onReloadLeagues={() => void c.reloadLeagues()}
        />
      )}
      {!cur && !state.parseFailure && state.gameData !== "loading" && (
        <p className="hint">{t("app.hint")}</p>
      )}
      {state.parseFailure && <ParseErrorView failure={state.parseFailure} />}
      {cur && (
        <RenderErrorBoundary resetKey={cur.rawText}>
          <h2 className="item-title">
            {cur.item.info.name}
            {cur.item.info.refName !== cur.item.info.name && (
              <small className="muted"> {cur.item.info.refName}</small>
            )}
          </h2>
          {cur.route.source !== "trade" && (
            <PricePanel
              price={state.price}
              language={language}
              filtersShown={cur.showFilters}
              onSearchTrade={() => dispatch({ type: "showFilters" })}
            />
          )}
          {cur.showFilters && (
            <FilterPanel
              key={cur.rawText}
              item={cur.item}
              preset={cur.preset}
              searching={state.search.status === "loading"}
              blocked={blocked}
              noLeague={!state.settings?.league}
              onStat={(index, patch) => dispatch({ type: "stat", index, patch })}
              onItemFilter={(key, patch) => dispatch({ type: "itemFilter", key, patch })}
              onSearch={() => void c.search()}
            />
          )}
          <ListingTable
            search={state.search}
            language={language}
            blocked={blocked}
            onLoadMore={() => void c.loadMore()}
            onRetry={() => void c.search()}
            onOpenTrade={() => void c.openTrade()}
          />
        </RenderErrorBoundary>
      )}
    </main>
  );
}
