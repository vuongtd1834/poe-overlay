//! Sender thread for `mouse_copy`: turns a pending copy request into ONE Ctrl+Alt+C via
//! `SendInput`, outside the LL hook callback (which must return fast).
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use std::thread::Thread;
use std::time::Duration;
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    MapVirtualKeyW, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP,
    MAPVK_VK_TO_VSC, VK_C, VK_CONTROL, VK_MENU,
};

/// Hold time for the key chord so the game reliably sees all three keys down.
const KEY_HOLD: Duration = Duration::from_millis(20);

/// Set by the hook, consumed by the sender thread (repeated presses coalesce).
static COPY_PENDING: AtomicBool = AtomicBool::new(false);
static SENDER: OnceLock<Thread> = OnceLock::new();

pub fn request_copy() {
    COPY_PENDING.store(true, Ordering::Release);
    if let Some(t) = SENDER.get() {
        t.unpark();
    }
}

/// Lazily spawned, long-lived thread that turns a pending request into one Ctrl+Alt+C.
/// Only called from `start`, which `MouseCopyController::apply` serialises behind a mutex.
pub fn ensure_sender_thread() -> Result<(), String> {
    if SENDER.get().is_some() {
        return Ok(());
    }
    let handle = std::thread::Builder::new()
        .name("mouse-copy-send".into())
        .spawn(|| loop {
            std::thread::park();
            if COPY_PENDING.swap(false, Ordering::Acquire) {
                send_copy_chord();
            }
        })
        .map_err(|e| format!("spawn sender: {e}"))?;
    let _ = SENDER.set(handle.thread().clone());
    Ok(())
}

fn key(vk: u16, up: bool) -> INPUT {
    // Scan code too: games reading raw input ignore VK-only events (MakeCode 0).
    // SAFETY: pure lookup, no pointers.
    let scan = unsafe { MapVirtualKeyW(vk as u32, MAPVK_VK_TO_VSC) } as u16;
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                wScan: scan,
                dwFlags: if up { KEYEVENTF_KEYUP } else { 0 },
                time: 0,
                dwExtraInfo: 0,
            },
        },
    }
}

/// Inject a batch; returns false (and logs) when Windows accepted fewer events, e.g. UIPI
/// blocks input to an elevated game or the desktop is locked.
fn send(inputs: &[INPUT]) -> bool {
    let size = std::mem::size_of::<INPUT>() as i32;
    // SAFETY: `inputs` is a valid INPUT slice for the duration of the call.
    let sent = unsafe { SendInput(inputs.len() as u32, inputs.as_ptr(), size) };
    if sent as usize != inputs.len() {
        log::warn!(
            "mouse copy: SendInput sent {sent}/{} events: {}",
            inputs.len(),
            std::io::Error::last_os_error()
        );
        return false;
    }
    true
}

/// Ctrl+Alt+C = PoE2 "copy item with advanced mod descriptions".
fn send_copy_chord() {
    let down = [
        key(VK_CONTROL, false),
        key(VK_MENU, false),
        key(VK_C, false),
    ];
    let up = [key(VK_C, true), key(VK_MENU, true), key(VK_CONTROL, true)];
    send(&down);
    std::thread::sleep(KEY_HOLD);
    // Always release (even after a partial press) and retry once so Ctrl/Alt never stay stuck.
    if !send(&up) {
        std::thread::sleep(KEY_HOLD);
        send(&up);
    }
}
