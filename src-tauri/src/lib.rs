//! Crate root: module registry and Tauri app bootstrap (`run`).
mod app_error;
mod app_paths;
mod clipboard;
mod commands;
pub mod fs_atomic;
pub mod http_client;
mod logging_setup;
mod mouse_copy;
pub mod price;
pub mod rate_limit;
mod settings;
pub mod trade;
mod window;

pub use app_error::AppError;

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // Order: data dir -> settings store -> logging -> trade/price state -> window -> watcher.
            use tauri::Manager;
            let data_dir = app_paths::app_data_dir(app.handle())?;
            let store = std::sync::Arc::new(settings::settings_store::SettingsStore::new(
                data_dir.clone(),
            ));
            let loaded = store.load();
            logging_setup::init(&data_dir, loaded.settings.debug);
            app.manage(store.clone());
            app.manage(commands::trade_commands::build_trade_state(&data_dir)?);
            app.manage(price::poe_ninja_provider::PoeNinjaProvider::new(
                http_client::build_http_client(http_client::DEFAULT_TIMEOUT)?,
                price::poe_ninja_provider::NINJA_BASE_URL,
                data_dir.join("cache").join("ninja"),
                std::sync::Arc::new(rate_limit::clock::SystemClock::new()),
                loaded.settings.ninja_ttl_min,
            ));
            let watcher = clipboard::clipboard_watcher::WatcherHandle::new(loaded.settings.paused);
            app.manage(watcher.clone());
            if let Some(w) = app.get_webview_window("main") {
                window::window_placement::place_and_show(&w, store, loaded.settings.window_pos);
            }
            clipboard::clipboard_watcher::spawn(app.handle().clone(), watcher);
            let mouse_copy = mouse_copy::MouseCopyController::default();
            mouse_copy.apply(loaded.settings.mouse_copy_button);
            app.manage(mouse_copy);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::trade_commands::trade_search,
            commands::trade_commands::trade_fetch,
            commands::trade_commands::leagues_list,
            commands::price_commands::price_lookup,
            commands::settings_commands::get_settings,
            commands::settings_commands::save_settings,
            commands::watcher_commands::set_paused,
            commands::watcher_commands::get_paused,
            commands::browser_commands::open_trade_search,
            commands::game_window_commands::focus_game_window,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
