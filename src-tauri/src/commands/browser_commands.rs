//! Open the official trade2 search page for a query in the OS default browser.
//! The URL is built here from validated parts, so the webview can never open an arbitrary URL.
use crate::trade::PROD_BASE_URL;
use crate::AppError;

/// GGG query ids are short alphanumeric tokens; anything else is rejected.
fn is_valid_query_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric())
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
    let url = trade_search_web_url(&league, &query_id)?;
    // Detached: never block the command thread on the browser process.
    open::that_detached(&url).map_err(|e| AppError::Io {
        message: format!("open browser: {e}"),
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

    #[test]
    fn rejects_bad_query_id() {
        for id in ["", "a/b", "x?y=1", "../../evil", "a b", &"a".repeat(65)] {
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
