//! Tauri glue: place main window at startup, persist position on move (debounced 1s).
use super::pick_monitor::{pick_monitor, MonitorRect};
use crate::settings::{settings_model::WindowPos, settings_store::SettingsStore};
use std::sync::{mpsc, Arc, Mutex};
use std::time::Duration;
use tauri::{PhysicalPosition, WebviewWindow, WindowEvent};

const MOVE_DEBOUNCE: Duration = Duration::from_secs(1);

fn to_rects(window: &WebviewWindow) -> Vec<MonitorRect> {
    let primary = window.primary_monitor().ok().flatten();
    window
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .map(|m| MonitorRect {
            x: m.position().x,
            y: m.position().y,
            w: m.size().width,
            h: m.size().height,
            primary: primary
                .as_ref()
                .is_some_and(|p| p.position() == m.position()),
        })
        .collect()
}

/// Position the window (startup only), show it, then watch `Moved` to persist position.
pub fn place_and_show(window: &WebviewWindow, store: Arc<SettingsStore>, saved: Option<WindowPos>) {
    let size = window.outer_size().unwrap_or_default();
    let rects = to_rects(window);
    if let Some((_, (x, y))) =
        pick_monitor(&rects, saved.map(|p| (p.x, p.y)), size.width, size.height)
    {
        let _ = window.set_position(PhysicalPosition::new(x, y));
    }
    let _ = window.show();

    // One long-lived worker debounces moves; the event handler only sends on a channel.
    let (tx, rx) = mpsc::channel::<WindowPos>();
    let worker_store = store.clone();
    std::thread::spawn(move || {
        debounce_latest(&rx, MOVE_DEBOUNCE, |pos| save_position(&worker_store, pos));
    });
    // Latest unsaved position, flushed synchronously on close (process may exit before debounce).
    let pending: Mutex<Option<WindowPos>> = Mutex::new(None);
    let win = window.clone();
    window.on_window_event(move |ev| match ev {
        WindowEvent::Moved(pos) => {
            if win.is_minimized().unwrap_or(false) || !is_savable_position(pos.x, pos.y) {
                return;
            }
            let p = WindowPos { x: pos.x, y: pos.y };
            *pending.lock().unwrap_or_else(|e| e.into_inner()) = Some(p.clone());
            let _ = tx.send(p);
        }
        WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed => {
            let last = pending.lock().unwrap_or_else(|e| e.into_inner()).take();
            if let Some(p) = last {
                save_position(&store, p);
            }
        }
        _ => {}
    });
}

fn save_position(store: &SettingsStore, pos: WindowPos) {
    if let Err(e) = store.update(|s| s.window_pos = Some(pos)) {
        log::warn!("window position save failed: {e}");
    }
}

/// Windows reports (-32000,-32000) for a minimised window; never persist that sentinel.
fn is_savable_position(x: i32, y: i32) -> bool {
    !(x <= -32000 && y <= -32000)
}

/// Collect values from `rx`; once none arrives for `delay`, hand only the latest to `save`.
/// Exits (after flushing a pending value) when all senders are dropped.
fn debounce_latest<T>(rx: &mpsc::Receiver<T>, delay: Duration, mut save: impl FnMut(T)) {
    while let Ok(mut latest) = rx.recv() {
        loop {
            match rx.recv_timeout(delay) {
                Ok(newer) => latest = newer,
                Err(mpsc::RecvTimeoutError::Timeout) => {
                    save(latest);
                    break;
                }
                Err(mpsc::RecvTimeoutError::Disconnected) => {
                    save(latest);
                    return;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn minimised_sentinel_position_is_not_savable() {
        assert!(!is_savable_position(-32000, -32000));
        assert!(is_savable_position(-1920, 40));
        assert!(is_savable_position(100, 100));
    }

    #[test]
    fn burst_collapses_to_latest_single_save() {
        let (tx, rx) = mpsc::channel();
        let h = std::thread::spawn(move || {
            let mut saved = vec![];
            debounce_latest(&rx, Duration::from_millis(50), |v: i32| saved.push(v));
            saved
        });
        for i in 0..50 {
            tx.send(i).unwrap();
        }
        std::thread::sleep(Duration::from_millis(200));
        tx.send(99).unwrap();
        drop(tx);
        assert_eq!(h.join().unwrap(), vec![49, 99]);
    }
}
