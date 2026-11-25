//! Serde mirrors of GGG trade2 JSON (lenient: optional fields default) + our outward types.
use serde::{Deserialize, Serialize};

// ---- GGG wire shapes ----
#[derive(Debug, Deserialize)]
pub struct SearchWire {
    pub id: String,
    #[serde(default)]
    pub total: u64,
    #[serde(default)]
    pub result: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct FetchWire {
    /// Entries can be `null` for expired listings.
    #[serde(default)]
    pub result: Vec<Option<FetchEntryWire>>,
}

#[derive(Debug, Deserialize)]
pub struct FetchEntryWire {
    pub id: String,
    #[serde(default)]
    pub listing: ListingWire,
}

#[derive(Debug, Default, Deserialize)]
pub struct ListingWire {
    pub indexed: Option<String>,
    pub price: Option<PriceWire>,
}

#[derive(Debug, Deserialize)]
pub struct PriceWire {
    pub amount: Option<f64>,
    pub currency: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct LeaguesWire {
    #[serde(default)]
    pub result: Vec<LeagueWire>,
}

#[derive(Debug, Deserialize)]
pub struct LeagueWire {
    pub id: String,
    pub realm: Option<String>,
    pub text: Option<String>,
}

// ---- outward (Tauri/IPC) types ----
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResult {
    pub query_id: String,
    pub total: u64,
    /// All result ids (client fetches in chunks of 10).
    pub ids: Vec<String>,
}

/// Account name deliberately omitted: UI shows price + listed time only.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Listing {
    pub id: String,
    pub price_amount: Option<f64>,
    pub price_currency: Option<String>,
    pub indexed: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct League {
    pub id: String,
    pub text: String,
}

impl From<FetchEntryWire> for Listing {
    fn from(e: FetchEntryWire) -> Self {
        let (amount, currency) = e
            .listing
            .price
            .map(|p| (p.amount, p.currency))
            .unwrap_or((None, None));
        Listing {
            id: e.id,
            price_amount: amount,
            price_currency: currency,
            indexed: e.listing.indexed,
        }
    }
}

impl From<LeagueWire> for League {
    fn from(l: LeagueWire) -> Self {
        let text = l.text.unwrap_or_else(|| l.id.clone());
        League { id: l.id, text }
    }
}
