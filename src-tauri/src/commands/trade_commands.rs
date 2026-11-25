//! Tauri wrappers for the trade client. After each call (success or error) the limiter
//! snapshot is emitted as `rate-limit-state` so the UI can show usage/lock countdown.
use crate::http_client::{build_http_client, DEFAULT_TIMEOUT};
use crate::rate_limit::async_gate::RequestGate;
use crate::rate_limit::clock::SystemClock;
use crate::rate_limit::lock_persistence::LOCK_FILE_NAME;
use crate::rate_limit::RateLimiter;
use crate::trade::trade_response_types::{League, Listing, SearchResult};
use crate::trade::{TradeClient, PROD_BASE_URL};
use crate::AppError;
use std::path::Path;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};

pub const RATE_LIMIT_EVENT: &str = "rate-limit-state";

/// Managed state; build once in `setup` and `app.manage(..)` it.
pub struct TradeState {
    pub client: TradeClient,
}

pub fn build_trade_state(data_dir: &Path) -> Result<TradeState, AppError> {
    let clock = Arc::new(SystemClock::new());
    let limiter = Arc::new(RateLimiter::new(
        clock.clone(),
        Some(data_dir.join(LOCK_FILE_NAME)),
    ));
    let gate = Arc::new(RequestGate::new(limiter));
    let http = build_http_client(DEFAULT_TIMEOUT)?;
    Ok(TradeState {
        client: TradeClient::new(
            http,
            PROD_BASE_URL,
            gate,
            clock,
            Some(data_dir.to_path_buf()),
        ),
    })
}

/// Payload is a JSON ARRAY of `RateLimitState` (one entry per limiter key); the UI replaces its map.
fn emit_state(app: &AppHandle, state: &TradeState) {
    let snapshot = state.client.gate().limiter().snapshot();
    if let Err(e) = app.emit(RATE_LIMIT_EVENT, snapshot) {
        log::warn!("emit {RATE_LIMIT_EVENT}: {e}");
    }
}

#[tauri::command]
pub async fn trade_search(
    app: AppHandle,
    state: State<'_, TradeState>,
    league: String,
    query: serde_json::Value,
) -> Result<SearchResult, AppError> {
    let r = state.client.search(&league, &query).await;
    emit_state(&app, &state);
    r
}

#[tauri::command]
pub async fn trade_fetch(
    app: AppHandle,
    state: State<'_, TradeState>,
    query_id: String,
    ids: Vec<String>,
) -> Result<Vec<Listing>, AppError> {
    let r = state.client.fetch(&query_id, &ids).await;
    emit_state(&app, &state);
    r
}

#[tauri::command]
pub async fn leagues_list(
    app: AppHandle,
    state: State<'_, TradeState>,
    force: Option<bool>,
) -> Result<Vec<League>, AppError> {
    let r = state.client.leagues(force.unwrap_or(false)).await;
    emit_state(&app, &state);
    r
}
