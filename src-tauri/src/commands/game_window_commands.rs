//! Return focus to the game after the user interacts with our window (see `focus_game_window`).
use crate::window::focus_game_window::focus_poe2_window;

/// Best effort: a missing/minimised game window is not an error.
#[tauri::command]
pub fn focus_game_window() {
    if !focus_poe2_window() {
        log::debug!("focus_game_window: game window not focused");
    }
}
