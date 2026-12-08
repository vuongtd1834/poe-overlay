//! Open the official trade2 search page for a query in the OS default browser.
//! The URL is built here from validated parts, so the webview can never open an arbitrary URL.
use crate::trade::PROD_BASE_URL;
use crate::AppError;

/// Longest query id accepted. trade2 ids are base64url gzip of the query (~150-1000 chars
/// observed), so they grow with filter count; this is only a sanity cap.
const MAX_QUERY_ID_LEN: usize = 4096;

/// trade2 query ids are base64url tokens (`[A-Za-z0-9_-]`, optional `=` padding). Anything
/// else is rejected, so the id can never add a path segment, query string or fragment.
fn is_valid_query_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= MAX_QUERY_ID_LEN
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '='))
}

/// `https://www.pathofexile.com/trade2/search/poe2/{league}/{query_id}` (league url-encoded).
pub fn trade_search_web_url(league: &str, query_id: &str) -> Result<String, AppError> {
    let league = league.trim();
    if league.is_empty() || league.len() > 128 {
        return Err(AppError::Parse {
            message: "invalid league".into(),
        });
    }
    if !is_valid_query_id(query_id) {
        return Err(AppError::Parse {
            message: "invalid query id".into(),
        });
    }
    Ok(format!(
        "{PROD_BASE_URL}/trade2/search/poe2/{}/{query_id}",
        urlencoding::encode(league)
    ))
}

#[tauri::command]
pub async fn open_trade_search(league: String, query_id: String) -> Result<(), AppError> {
    let url = trade_search_web_url(&league, &query_id)
        .inspect_err(|e| log::warn!("open_trade_search: {e} (query id len {})", query_id.len()))?;
    // Detached: never block the command thread on the browser process.
    open::that_detached(&url).map_err(|e| {
        log::warn!("open_trade_search: open browser: {e}");
        AppError::Io {
            message: format!("open browser: {e}"),
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_encoded_url() {
        assert_eq!(
            trade_search_web_url("Rise of the Abyssal", "Ab3dE5fG").unwrap(),
            "https://www.pathofexile.com/trade2/search/poe2/Rise%20of%20the%20Abyssal/Ab3dE5fG"
        );
    }

    /// Real id shape returned by `POST /api/trade2/search` (base64url gzip, has `-`).
    const LIVE_ID: &str = "H4sIAAAAAAAAA6tWKi5JLCktVrKqVsovKMnMz1OyUipOTS4tSkzKSVWq1VEqqSxIBYoFJxYUZGQWpSoEZealK-mAtQF1RVfDFCTmpQCF0zJzSlKLQBKxtbG1AMzZPZxeAAAA";

    #[test]
    fn accepts_live_base64url_query_id() {
        let url = trade_search_web_url("Standard", LIVE_ID).unwrap();
        assert_eq!(
            url,
            format!("https://www.pathofexile.com/trade2/search/poe2/Standard/{LIVE_ID}")
        );
        assert!(trade_search_web_url("Standard", "a_b-c==").is_ok());
        assert!(trade_search_web_url("Standard", &"a".repeat(MAX_QUERY_ID_LEN)).is_ok());
    }

    #[test]
    fn rejects_bad_query_id() {
        let too_long = "a".repeat(MAX_QUERY_ID_LEN + 1);
        for id in [
            "",
            "a/b",
            "x?y=1",
            "a#b",
            "a%2Fb",
            "../../evil",
            "a b",
            "a.b",
            &too_long,
        ] {
            assert!(trade_search_web_url("Standard", id).is_err(), "{id}");
        }
    }

    #[test]
    fn league_special_chars_encoded_and_trimmed() {
        let url = trade_search_web_url("  a?b#c%d&e  ", "abc").unwrap();
        assert!(url.ends_with("/poe2/a%3Fb%23c%25d%26e/abc"), "{url}");
    }

    #[test]
    fn rejects_blank_league() {
        assert!(trade_search_web_url("  ", "abc").is_err());
    }

    #[test]
    fn league_cannot_escape_path() {
        let url = trade_search_web_url("../../account", "abc").unwrap();
        assert!(url.ends_with("/poe2/..%2F..%2Faccount/abc"), "{url}");
    }
}
