//! Pause/resume the clipboard watcher; persisted to settings.
use crate::clipboard::clipboard_watcher::WatcherHandle;
use crate::settings::settings_store::SettingsStore;
use crate::AppError;
use std::sync::Arc;
use tauri::{AppHandle, State};

#[tauri::command]
pub fn set_paused(
    app: AppHandle,
    watcher: State<'_, WatcherHandle>,
    store: State<'_, Arc<SettingsStore>>,
    paused: bool,
) -> Result<(), AppError> {
    watcher.set_paused(&app, paused);
    store
        .update(|s| s.paused = paused)
        .map(|_| ())
        .map_err(|e| AppError::Io {
            message: format!("save settings: {e}"),
        })
}

#[tauri::command]
pub fn get_paused(watcher: State<'_, WatcherHandle>) -> bool {
    watcher.is_paused()
}
