//! Opt-in "mouse side button copies the item" helper.
//!
//! When enabled (Settings > mouse copy button), a Windows low-level mouse hook watches ONE side
//! button. If Path of Exile 2 is the foreground window, the press is swallowed and a single
//! Ctrl+Alt+C is sent, so the game copies the hovered item and the clipboard watcher picks it up.
//! One physical press -> one game action; nothing runs while the option is Off (no hook installed).
//!
//! This is the only module allowed to use input hooks/injection (see
//! `scripts/check-anti-ban-rules.sh` allow-list). Non-Windows builds compile a no-op.
use crate::settings::settings_model::MouseCopyButton;

#[cfg(windows)]
mod copy_chord_sender;
#[cfg(windows)]
mod windows_mouse_hook;

/// Managed state: applies the setting at startup and after every settings save.
#[derive(Default)]
pub struct MouseCopyController {
    #[cfg(windows)]
    hook: std::sync::Mutex<Option<windows_mouse_hook::HookThread>>,
}

impl MouseCopyController {
    /// Install, retarget or remove the hook to match `button`. Errors are logged, never fatal.
    pub fn apply(&self, button: MouseCopyButton) {
        #[cfg(windows)]
        {
            let mut hook = self.hook.lock().unwrap_or_else(|e| e.into_inner());
            match windows_mouse_hook::xbutton_for(button) {
                None => {
                    if let Some(h) = hook.take() {
                        h.stop();
                        log::info!("mouse copy: disabled");
                    }
                }
                Some(xbutton) => {
                    windows_mouse_hook::set_target_button(xbutton);
                    if hook.is_none() {
                        match windows_mouse_hook::HookThread::start() {
                            Ok(h) => {
                                *hook = Some(h);
                                log::info!("mouse copy: enabled ({button:?})");
                            }
                            Err(e) => log::warn!("mouse copy: hook install failed: {e}"),
                        }
                    }
                }
            }
        }
        #[cfg(not(windows))]
        if button != MouseCopyButton::Off {
            log::info!("mouse copy: {button:?} ignored (Windows only)");
        }
    }
}
