//! Error type returned from Tauri commands; serialized as `{ "kind": ..., ...}` (spec §7).
use serde::Serialize;

#[derive(Debug, thiserror::Error, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum AppError {
    #[error("rate limited, retry after {retry_after_secs}s")]
    #[serde(rename_all = "camelCase")]
    RateLimited { retry_after_secs: u64 },
    #[error("network error: {message}")]
    Network { message: String },
    #[error("upstream error {status}: {message}")]
    Upstream { status: u16, message: String },
    #[error("io error: {message}")]
    Io { message: String },
    #[error("parse error: {message}")]
    Parse { message: String },
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn rate_limited_shape() {
        let v = serde_json::to_value(AppError::RateLimited {
            retry_after_secs: 12,
        })
        .unwrap();
        assert_eq!(v, json!({"kind": "rate_limited", "retryAfterSecs": 12}));
    }

    #[test]
    fn network_and_parse_shape() {
        let n = serde_json::to_value(AppError::Network {
            message: "x".into(),
        })
        .unwrap();
        assert_eq!(n, json!({"kind": "network", "message": "x"}));
        let p = serde_json::to_value(AppError::Parse {
            message: "y".into(),
        })
        .unwrap();
        assert_eq!(p, json!({"kind": "parse", "message": "y"}));
    }

    #[test]
    fn io_shape() {
        let v = serde_json::to_value(AppError::Io {
            message: "disk".into(),
        })
        .unwrap();
        assert_eq!(v, json!({"kind": "io", "message": "disk"}));
    }

    #[test]
    fn upstream_shape() {
        let u = serde_json::to_value(AppError::Upstream {
            status: 502,
            message: "bad".into(),
        })
        .unwrap();
        assert_eq!(
            u,
            json!({"kind": "upstream", "status": 502, "message": "bad"})
        );
    }
}
