//! Give keyboard focus back to the Path of Exile 2 window.
//!
//! Clicking Search in our window makes it the foreground window, so the next in-game
//! Ctrl+Alt+C (or the mouse copy button) would go to us instead of the game. Right after that
//! click our process owns the foreground, which is when Windows allows handing it over with
//! `SetForegroundWindow`. No input is injected.

/// Title of the PoE2 game window (also used by `mouse_copy` to detect the game).
#[cfg(windows)]
pub const POE2_WINDOW_TITLE: &str = "Path of Exile 2";

/// Returns true when the game window was found and brought to the foreground.
/// Minimised game windows are left alone (the user switched away on purpose).
#[cfg(windows)]
pub fn focus_poe2_window() -> bool {
    use windows_sys::Win32::UI::WindowsAndMessaging::{FindWindowW, IsIconic, SetForegroundWindow};
    let title: Vec<u16> = POE2_WINDOW_TITLE.encode_utf16().chain(Some(0)).collect();
    // SAFETY: `title` is a NUL-terminated UTF-16 string alive for the call; the HWND comes
    // straight from FindWindowW and is only passed back to Win32.
    unsafe {
        let hwnd = FindWindowW(std::ptr::null(), title.as_ptr());
        if hwnd.is_null() || IsIconic(hwnd) != 0 {
            return false;
        }
        SetForegroundWindow(hwnd) != 0
    }
}

/// The game only runs on Windows here; nothing to focus elsewhere.
#[cfg(not(windows))]
pub fn focus_poe2_window() -> bool {
    false
}
