//! `GET /api/trade2/fetch/{ids}?query={id}&realm=poe2` (max 10 ids per call).
use super::trade_response_types::{FetchWire, Listing};
use super::upstream_error_mapper::map_parse_error;
use super::{TradeClient, KEY_FETCH};
use crate::AppError;

pub const MAX_FETCH_IDS: usize = 10;

impl TradeClient {
    pub async fn fetch(&self, query_id: &str, ids: &[String]) -> Result<Vec<Listing>, AppError> {
        if ids.is_empty() || ids.len() > MAX_FETCH_IDS {
            return Err(AppError::Parse {
                message: format!("fetch needs 1..={MAX_FETCH_IDS} ids, got {}", ids.len()),
            });
        }
        let url = format!(
            "{}/api/trade2/fetch/{}?query={}&realm=poe2",
            self.base_url,
            ids.iter()
                .map(|i| urlencoding::encode(i).into_owned())
                .collect::<Vec<_>>()
                .join(","),
            urlencoding::encode(query_id)
        );
        let body = self.send(KEY_FETCH, self.http.get(url)).await?;
        let wire: FetchWire =
            serde_json::from_str(&body).map_err(|e| map_parse_error("fetch response", e))?;
        Ok(wire
            .result
            .into_iter()
            .flatten()
            .map(Listing::from)
            .collect())
    }
}
