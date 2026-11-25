//! Short-TTL cache of search results keyed by sha256(league + canonical query). Hit = 0 requests.
use super::trade_response_types::SearchResult;
use crate::rate_limit::clock::Clock;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

pub const SEARCH_CACHE_TTL_MS: u64 = 3 * 60 * 1000;

/// JSON with object keys sorted recursively, so key order never changes the hash.
pub fn canonical_json(v: &Value) -> String {
    match v {
        Value::Object(m) => {
            let mut keys: Vec<&String> = m.keys().collect();
            keys.sort();
            let parts: Vec<String> = keys
                .into_iter()
                .map(|k| format!("{}:{}", Value::String(k.clone()), canonical_json(&m[k])))
                .collect();
            format!("{{{}}}", parts.join(","))
        }
        Value::Array(a) => {
            let parts: Vec<String> = a.iter().map(canonical_json).collect();
            format!("[{}]", parts.join(","))
        }
        other => other.to_string(),
    }
}

pub fn cache_key(league: &str, query: &Value) -> String {
    let mut h = Sha256::new();
    h.update(league.as_bytes());
    h.update([0u8]);
    h.update(canonical_json(query).as_bytes());
    h.finalize().iter().map(|b| format!("{b:02x}")).collect()
}

pub struct QueryResultCache {
    clock: Arc<dyn Clock>,
    ttl_ms: u64,
    entries: Mutex<HashMap<String, (u64, SearchResult)>>,
}

impl QueryResultCache {
    pub fn new(clock: Arc<dyn Clock>, ttl_ms: u64) -> Self {
        Self {
            clock,
            ttl_ms,
            entries: Mutex::new(HashMap::new()),
        }
    }

    pub fn get(&self, key: &str) -> Option<SearchResult> {
        let now = self.clock.now_ms();
        let mut map = self.entries.lock().unwrap_or_else(|e| e.into_inner());
        map.retain(|_, (ts, _)| ts.saturating_add(self.ttl_ms) > now);
        map.get(key).map(|(_, r)| r.clone())
    }

    pub fn put(&self, key: String, value: SearchResult) {
        let now = self.clock.now_ms();
        let mut map = self.entries.lock().unwrap_or_else(|e| e.into_inner());
        map.insert(key, (now, value));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rate_limit::clock::MockClock;
    use serde_json::json;

    fn sr() -> SearchResult {
        SearchResult {
            query_id: "q".into(),
            total: 1,
            ids: vec!["a".into()],
        }
    }

    #[test]
    fn key_order_independent_and_league_sensitive() {
        let a = json!({"query": {"status": {"option": "online"}, "type": "x"}, "sort": {"price": "asc"}});
        let b = json!({"sort": {"price": "asc"}, "query": {"type": "x", "status": {"option": "online"}}});
        assert_eq!(cache_key("L", &a), cache_key("L", &b));
        assert_ne!(cache_key("L", &a), cache_key("M", &a));
        assert_ne!(cache_key("L", &a), cache_key("L", &json!({"x": 1})));
    }

    #[test]
    fn expires_after_ttl() {
        let clock = Arc::new(MockClock::new(0));
        let c = QueryResultCache::new(clock.clone(), 1000);
        c.put("k".into(), sr());
        clock.advance(999);
        assert!(c.get("k").is_some());
        clock.advance(1);
        assert!(c.get("k").is_none());
    }
}
