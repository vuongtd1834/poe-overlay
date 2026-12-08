//! `POST /api/trade2/search/poe2/{league}` with query-hash cache (hit = 0 requests).
use super::query_result_cache::cache_key;
use super::trade_response_types::{SearchResult, SearchWire};
use super::upstream_error_mapper::map_parse_error;
use super::{TradeClient, KEY_SEARCH};
use crate::AppError;
use serde_json::Value;

impl TradeClient {
    pub async fn search(&self, league: &str, query: &Value) -> Result<SearchResult, AppError> {
        // Reject before touching the limiter: an empty league is a guaranteed 404 that would
        // burn a search slot.
        if league.trim().is_empty() {
            return Err(AppError::Parse {
                message: "league is required".into(),
            });
        }
        let key = cache_key(league, query);
        if let Some(hit) = self.search_cache.get(&key) {
            return Ok(hit);
        }
        let url = format!(
            "{}/api/trade2/search/poe2/{}",
            self.base_url,
            urlencoding::encode(league)
        );
        let body = self
            .send(KEY_SEARCH, self.http.post(url).json(query))
            .await
            .inspect_err(|e| {
                if matches!(e, AppError::Upstream { status: 400, .. }) {
                    // Usually an ended league or a filter value trade2 no longer accepts.
                    log::warn!("search rejected for league {league:?}");
                    log::debug!("rejected query: {query}");
                }
            })?;
        let wire: SearchWire =
            serde_json::from_str(&body).map_err(|e| map_parse_error("search response", e))?;
        let result = SearchResult {
            query_id: wire.id,
            total: wire.total,
            ids: wire.result,
        };
        self.search_cache.put(key, result.clone());
        Ok(result)
    }
}
