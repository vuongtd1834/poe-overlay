//! Polling clipboard watcher (read-only, no OS hooks). Emits `item-copied {text, ts}`.
//! Non-item clipboard text is dropped immediately: never logged, never stored.
use super::should_emit::{is_item_text, should_emit};
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

const POLL_INTERVAL: Duration = Duration::from_millis(250);

#[derive(Clone, Serialize)]
struct ItemCopied {
    text: String,
    ts: u64,
}

#[derive(Clone, Serialize)]
struct WatcherState {
    paused: bool,
}

/// Shared pause flag, managed as Tauri state.
#[derive(Clone)]
pub struct WatcherHandle {
    paused: Arc<AtomicBool>,
}

impl WatcherHandle {
    pub fn new(paused: bool) -> Self {
        Self {
            paused: Arc::new(AtomicBool::new(paused)),
        }
    }

    pub fn is_paused(&self) -> bool {
        self.paused.load(Ordering::Relaxed)
    }

    /// Set the flag and notify the UI.
    pub fn set_paused(&self, app: &AppHandle, paused: bool) {
        self.paused.store(paused, Ordering::Relaxed);
        let _ = app.emit("watcher-state", WatcherState { paused });
    }
}

/// Spawn the polling thread. Clipboard read errors (locked, empty, non-text) skip the tick.
pub fn spawn(app: AppHandle, handle: WatcherHandle) {
    std::thread::spawn(move || {
        let mut clipboard = None;
        let mut last: Option<u64> = None;
        loop {
            std::thread::sleep(POLL_INTERVAL);
            if handle.is_paused() {
                continue;
            }
            if clipboard.is_none() {
                clipboard = arboard::Clipboard::new().ok();
            }
            let Some(cb) = clipboard.as_mut() else {
                continue;
            };
            let text = match cb.get_text() {
                Ok(t) => t,
                // Clipboard now holds non-text (image/files): forget the last item so
                // re-copying it later is detected as a change.
                Err(arboard::Error::ContentNotAvailable) => {
                    last = None;
                    continue;
                }
                // Occupied/transient: keep `last`, retry next tick.
                Err(_) => continue,
            };
            if !is_item_text(&text) {
                // Non-item text is dropped, never stored; only the "changed" fact is kept.
                last = None;
                continue;
            }
            if let Some(hash) = should_emit(&text, last) {
                last = Some(hash);
                let ts = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_millis() as u64)
                    .unwrap_or(0);
                let _ = app.emit("item-copied", ItemCopied { text, ts });
            }
        }
    });
}
