//! Settings commands. `get_settings` returns the load result once (with `recovered` flag).
//! `save_settings` merges UI edits onto the stored file (Rust-owned fields kept) and applies
//! TTL/debug/mouse-copy changes live.
use crate::logging_setup;
use crate::mouse_copy::MouseCopyController;
use crate::price::poe_ninja_provider::PoeNinjaProvider;
use crate::settings::{settings_model::*, settings_store::SettingsStore};
use crate::AppError;
use std::sync::Arc;
use tauri::State;

#[tauri::command]
pub fn get_settings(store: State<'_, Arc<SettingsStore>>) -> LoadedSettings {
    store.load_for_ui()
}

/// Returns the persisted (sanitized, merged) settings so the UI shows what was really stored.
#[tauri::command]
pub fn save_settings(
    store: State<'_, Arc<SettingsStore>>,
    provider: State<'_, PoeNinjaProvider>,
    mouse_copy: State<'_, MouseCopyController>,
    settings: Settings,
) -> Result<Settings, AppError> {
    let saved = store
        .update(|s| s.merge_user_edits(&settings))
        .map_err(|e| AppError::Io {
            message: format!("save settings: {e}"),
        })?;
    provider.set_ttl_min(saved.ninja_ttl_min);
    logging_setup::apply_debug(saved.debug);
    mouse_copy.apply(saved.mouse_copy_button);
    Ok(saved)
}
