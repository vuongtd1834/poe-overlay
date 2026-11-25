//! Trade client vs wiremock only (never real network). Request counts are asserted.
use poe_filter_local_lib::http_client::build_http_client;
use poe_filter_local_lib::rate_limit::async_gate::RequestGate;
use poe_filter_local_lib::rate_limit::clock::MockClock;
use poe_filter_local_lib::rate_limit::RateLimiter;
use poe_filter_local_lib::trade::TradeClient;
use poe_filter_local_lib::AppError;
use serde_json::json;
use std::sync::Arc;
use std::time::Duration;
use wiremock::matchers::{header, method, path, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

struct Env {
    server: MockServer,
    clock: Arc<MockClock>,
    client: TradeClient,
}

async fn env_with(timeout: Duration, dir: Option<std::path::PathBuf>) -> Env {
    let server = MockServer::start().await;
    let clock = Arc::new(MockClock::new(1_000_000));
    let limiter = Arc::new(RateLimiter::new(clock.clone(), None));
    let gate = Arc::new(RequestGate::new(limiter));
    let client = TradeClient::new(
        build_http_client(timeout).unwrap(),
        server.uri(),
        gate,
        clock.clone(),
        dir,
    );
    Env {
        server,
        clock,
        client,
    }
}

async fn env() -> Env {
    env_with(Duration::from_secs(5), None).await
}

fn search_ok() -> ResponseTemplate {
    ResponseTemplate::new(200)
        .insert_header("X-Rate-Limit-Policy", "trade-search-request-limit")
        .insert_header("X-Rate-Limit-Rules", "Ip")
        .insert_header("X-Rate-Limit-Ip", "8:10:60")
        .insert_header("X-Rate-Limit-Ip-State", "1:10:0")
        .set_body_json(json!({"id": "QID", "total": 3, "result": ["a", "b", "c"]}))
}

fn fetch_ok() -> ResponseTemplate {
    ResponseTemplate::new(200).set_body_json(json!({"result": [
        {"id": "a", "listing": {"indexed": "2026-01-01T00:00:00Z",
            "account": {"name": "secret"}, "price": {"type": "~price", "amount": 5, "currency": "divine"}}, "item": {}},
        null,
        {"id": "b", "listing": {}}
    ]}))
}

#[tokio::test]
async fn search_then_fetch_is_exactly_two_requests() {
    let e = env().await;
    Mock::given(method("POST"))
        .and(path("/api/trade2/search/poe2/Rise%20of%20the%20Abyssal"))
        .and(header(
            "user-agent",
            concat!("poe-filter-local/", env!("CARGO_PKG_VERSION")),
        ))
        .respond_with(search_ok())
        .expect(1)
        .mount(&e.server)
        .await;
    Mock::given(method("GET"))
        .and(path("/api/trade2/fetch/a,b"))
        .and(query_param("query", "QID"))
        .and(query_param("realm", "poe2"))
        .respond_with(fetch_ok())
        .expect(1)
        .mount(&e.server)
        .await;

    let q = json!({"query": {"type": "x"}});
    let r = e.client.search("Rise of the Abyssal", &q).await.unwrap();
    assert_eq!((r.query_id.as_str(), r.total, r.ids.len()), ("QID", 3, 3));
    // Wait out the default 1/2s window of the "fetch" key is not needed: separate key.
    let l = e
        .client
        .fetch("QID", &["a".into(), "b".into()])
        .await
        .unwrap();
    assert_eq!(l.len(), 2); // null entry dropped
    assert_eq!(l[0].price_amount, Some(5.0));
    assert_eq!(l[0].price_currency.as_deref(), Some("divine"));
    assert_eq!(l[1].price_amount, None);
    assert!(!serde_json::to_string(&l).unwrap().contains("secret"));
    // wiremock verifies .expect(1) on drop.
}

#[tokio::test]
async fn cache_hit_makes_zero_requests() {
    let e = env().await;
    Mock::given(method("POST"))
        .respond_with(search_ok())
        .expect(1)
        .mount(&e.server)
        .await;
    let q1 = json!({"a": 1, "b": {"x": 1, "y": 2}});
    let q2 = json!({"b": {"y": 2, "x": 1}, "a": 1});
    let first = e.client.search("L", &q1).await.unwrap();
    let second = e.client.search("L", &q2).await.unwrap();
    assert_eq!(first, second);
}

#[tokio::test]
async fn cache_expires_after_ttl() {
    let e = env().await;
    Mock::given(method("POST"))
        .respond_with(search_ok())
        .expect(2)
        .mount(&e.server)
        .await;
    let q = json!({"a": 1});
    e.client.search("L", &q).await.unwrap();
    e.clock.advance(3 * 60 * 1000 + 1);
    e.client.search("L", &q).await.unwrap();
}

#[tokio::test]
async fn http_429_returns_rate_limited_and_blocks_next_call_without_hitting_server() {
    let e = env().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(429).insert_header("Retry-After", "30"))
        .expect(1)
        .mount(&e.server)
        .await;
    let err = e.client.search("L", &json!({"a": 1})).await.unwrap_err();
    assert!(matches!(
        err,
        AppError::RateLimited {
            retry_after_secs: 30
        }
    ));
    let err2 = e.client.search("L", &json!({"a": 2})).await.unwrap_err();
    assert!(matches!(err2, AppError::RateLimited { retry_after_secs } if retry_after_secs == 30));
    // Lock expires -> server is reachable again (would be a 2nd hit; here only verify unlock).
    e.clock.advance(30_000);
    assert!(e.client.gate().limiter().snapshot()[0]
        .locked_for_secs
        .is_none());
}

#[tokio::test]
async fn restricted_state_locks_even_on_200() {
    let e = env().await;
    Mock::given(method("POST"))
        .respond_with(
            ResponseTemplate::new(200)
                .insert_header("X-Rate-Limit-Rules", "Ip")
                .insert_header("X-Rate-Limit-Ip", "8:10:60")
                .insert_header("X-Rate-Limit-Ip-State", "9:10:60")
                .set_body_json(json!({"id": "Q", "total": 0, "result": []})),
        )
        .expect(1)
        .mount(&e.server)
        .await;
    e.client.search("L", &json!({"a": 1})).await.unwrap();
    let err = e.client.search("L", &json!({"a": 2})).await.unwrap_err();
    assert!(matches!(err, AppError::RateLimited { .. }));
}

#[tokio::test]
async fn bad_request_propagates_ggg_message() {
    let e = env().await;
    Mock::given(method("POST"))
        .respond_with(
            ResponseTemplate::new(400)
                .set_body_json(json!({"error": {"code": 2, "message": "Invalid query"}})),
        )
        .mount(&e.server)
        .await;
    let err = e.client.search("L", &json!({})).await.unwrap_err();
    assert!(
        matches!(err, AppError::Upstream { status: 400, ref message } if message == "Invalid query")
    );
}

#[tokio::test]
async fn server_error_is_upstream_and_bad_json_is_parse() {
    let e = env().await;
    Mock::given(method("POST"))
        .and(path("/api/trade2/search/poe2/A"))
        .respond_with(ResponseTemplate::new(503))
        .mount(&e.server)
        .await;
    Mock::given(method("POST"))
        .and(path("/api/trade2/search/poe2/B"))
        .respond_with(ResponseTemplate::new(200).set_body_string("<html>"))
        .mount(&e.server)
        .await;
    assert!(matches!(
        e.client.search("A", &json!({})).await.unwrap_err(),
        AppError::Upstream { status: 503, .. }
    ));
    e.clock.advance(2_000); // default 1 req / 2 s window for "search"
    assert!(matches!(
        e.client.search("B", &json!({})).await.unwrap_err(),
        AppError::Parse { .. }
    ));
}

#[tokio::test]
async fn timeout_maps_to_network() {
    let e = env_with(Duration::from_millis(100), None).await;
    Mock::given(method("POST"))
        .respond_with(search_ok().set_delay(Duration::from_millis(1500)))
        .mount(&e.server)
        .await;
    let err = e.client.search("L", &json!({})).await.unwrap_err();
    assert!(matches!(err, AppError::Network { .. }));
}

#[tokio::test]
async fn missing_headers_use_default_one_per_two_seconds() {
    let e = env().await;
    Mock::given(method("GET"))
        .respond_with(fetch_ok())
        .mount(&e.server)
        .await;
    e.client.fetch("Q", &["a".into()]).await.unwrap();
    let w = &e.client.gate().limiter().snapshot()[0].windows[0];
    assert_eq!((w.hits, w.period_secs, w.max, w.used), (1, 2, 1, 1));
}

#[tokio::test]
async fn fetch_rejects_zero_or_more_than_ten_ids_without_request() {
    let e = env().await;
    Mock::given(method("GET"))
        .respond_with(fetch_ok())
        .expect(0)
        .mount(&e.server)
        .await;
    let eleven: Vec<String> = (0..11).map(|i| i.to_string()).collect();
    assert!(matches!(
        e.client.fetch("Q", &eleven).await.unwrap_err(),
        AppError::Parse { .. }
    ));
    assert!(e.client.fetch("Q", &[]).await.is_err());
}

#[tokio::test]
async fn leagues_filtered_to_poe2_and_cached_in_memory_and_disk() {
    let dir = tempfile::tempdir().unwrap();
    let e = env_with(Duration::from_secs(5), Some(dir.path().to_path_buf())).await;
    Mock::given(method("GET"))
        .and(path("/api/trade2/data/leagues"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"result": [
            {"id": "Standard", "realm": "poe2", "text": "Standard"},
            {"id": "Old", "realm": "pc", "text": "Old"},
            {"id": "Rise of the Abyssal", "realm": "poe2"}
        ]})))
        .mount(&e.server)
        .await;
    let l = e.client.leagues(false).await.unwrap();
    assert_eq!(
        l.iter().map(|x| x.id.as_str()).collect::<Vec<_>>(),
        ["Standard", "Rise of the Abyssal"]
    );
    assert_eq!(e.client.leagues(false).await.unwrap(), l); // memory hit
    assert!(dir.path().join("leagues.json").exists());

    // Fresh client sharing the dir: served from disk, server not hit again.
    let e2 = TradeClient::new(
        build_http_client(Duration::from_secs(5)).unwrap(),
        e.server.uri(),
        Arc::new(RequestGate::new(Arc::new(RateLimiter::new(
            e.clock.clone(),
            None,
        )))),
        e.clock.clone(),
        Some(dir.path().to_path_buf()),
    );
    assert_eq!(e2.leagues(false).await.unwrap(), l);
    assert_eq!(e.server.received_requests().await.unwrap().len(), 1);
    // After 24h the cache is stale -> exactly one more request.
    e.clock.advance(24 * 60 * 60 * 1000 + 1);
    e2.leagues(false).await.unwrap();
    assert_eq!(e.server.received_requests().await.unwrap().len(), 2);
}

#[test]
fn csp_and_capabilities_have_no_remote_hosts() {
    let root = env!("CARGO_MANIFEST_DIR");
    let conf = std::fs::read_to_string(format!("{root}/tauri.conf.json")).unwrap();
    assert!(
        !conf.contains("pathofexile"),
        "CSP must not allow GGG hosts"
    );
    let caps = std::fs::read_to_string(format!("{root}/capabilities/default.json")).unwrap();
    assert!(!caps.contains("http:") && !caps.contains("shell:"));
}

#[tokio::test]
async fn empty_league_rejected_without_touching_limiter_or_network() {
    let e = env().await;
    Mock::given(method("POST"))
        .respond_with(search_ok())
        .expect(0)
        .mount(&e.server)
        .await;
    assert!(matches!(
        e.client.search("  ", &json!({})).await.unwrap_err(),
        AppError::Parse { .. }
    ));
    assert!(e.client.gate().limiter().snapshot().is_empty());
}

#[tokio::test]
async fn forced_leagues_reload_hits_network_and_empty_is_not_cached() {
    let dir = tempfile::tempdir().unwrap();
    let e = env_with(Duration::from_secs(5), Some(dir.path().to_path_buf())).await;
    Mock::given(method("GET"))
        .and(path("/api/trade2/data/leagues"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"result": []})))
        .mount(&e.server)
        .await;
    assert!(e.client.leagues(false).await.unwrap().is_empty());
    assert!(!dir.path().join("leagues.json").exists());
    e.clock.advance(2_000);
    // Not cached -> second call hits the network again.
    assert!(e.client.leagues(false).await.unwrap().is_empty());
    assert_eq!(e.server.received_requests().await.unwrap().len(), 2);

    e.server.reset().await;
    Mock::given(method("GET"))
        .and(path("/api/trade2/data/leagues"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"result": [
            {"id": "Dawn", "realm": "poe2", "text": "Dawn"}]})))
        .mount(&e.server)
        .await;
    e.clock.advance(2_000);
    assert_eq!(e.client.leagues(false).await.unwrap().len(), 1);
    // Cached: plain call is free, forced call re-fetches (through the limiter).
    assert_eq!(e.client.leagues(false).await.unwrap().len(), 1);
    assert_eq!(e.server.received_requests().await.unwrap().len(), 1);
    e.clock.advance(2_000);
    e.client.leagues(true).await.unwrap();
    assert_eq!(e.server.received_requests().await.unwrap().len(), 2);
}

#[tokio::test]
async fn leagues_fetch_failure_falls_back_to_stale_list() {
    let dir = tempfile::tempdir().unwrap();
    let e = env_with(Duration::from_secs(5), Some(dir.path().to_path_buf())).await;
    Mock::given(method("GET"))
        .and(path("/api/trade2/data/leagues"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"result": [
            {"id": "Dawn", "realm": "poe2", "text": "Dawn"}]})))
        .up_to_n_times(1)
        .mount(&e.server)
        .await;
    let first = e.client.leagues(false).await.unwrap();
    e.server.reset().await;
    Mock::given(method("GET"))
        .respond_with(ResponseTemplate::new(503))
        .mount(&e.server)
        .await;
    e.clock.advance(2_000);
    assert_eq!(e.client.leagues(true).await.unwrap(), first);
}

#[tokio::test]
async fn bare_429_without_headers_is_rate_limited_not_network() {
    let e = env().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(429))
        .mount(&e.server)
        .await;
    assert!(matches!(
        e.client.search("L", &json!({})).await.unwrap_err(),
        AppError::RateLimited { .. }
    ));
}

#[tokio::test]
async fn retry_after_zero_reports_real_lock_remaining() {
    let e = env().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(429).insert_header("Retry-After", "0"))
        .mount(&e.server)
        .await;
    match e.client.search("L", &json!({})).await.unwrap_err() {
        AppError::RateLimited { retry_after_secs } => assert!(retry_after_secs > 0),
        other => panic!("expected RateLimited, got {other:?}"),
    }
}

#[tokio::test]
async fn rate_limited_leagues_return_stale_list_unless_forced() {
    let dir = tempfile::tempdir().unwrap();
    let e = env_with(Duration::from_secs(5), Some(dir.path().to_path_buf())).await;
    Mock::given(method("GET"))
        .and(path("/api/trade2/data/leagues"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"result": [
            {"id": "Dawn", "realm": "poe2", "text": "Dawn"}]})))
        .up_to_n_times(1)
        .mount(&e.server)
        .await;
    let first = e.client.leagues(false).await.unwrap();
    e.server.reset().await;
    Mock::given(method("GET"))
        .respond_with(ResponseTemplate::new(429).insert_header("Retry-After", "30"))
        .mount(&e.server)
        .await;
    e.clock.advance(24 * 60 * 60 * 1000 + 1);
    // Expired cache + 429 -> stale list still served, dropdown not emptied.
    assert_eq!(e.client.leagues(false).await.unwrap(), first);
    // Explicit Reload surfaces the lock.
    assert!(matches!(
        e.client.leagues(true).await.unwrap_err(),
        AppError::RateLimited { .. }
    ));
}
