//! `price_lookup` command: poe.ninja price for a parsed item (null when unknown / unmapped category).
use crate::price::poe_ninja_provider::PoeNinjaProvider;
use crate::price::price_entry::PriceEntry;
use crate::price::price_provider_trait::PriceProvider;
use crate::AppError;
use tauri::State;

#[tauri::command]
pub async fn price_lookup(
    provider: State<'_, PoeNinjaProvider>,
    league: String,
    category: String,
    name: String,
) -> Result<Option<PriceEntry>, AppError> {
    provider
        .lookup(&league, &category, &name)
        .await
        .inspect_err(|e| log::warn!("price_lookup ({category}, league {league:?}): {e}"))
}
