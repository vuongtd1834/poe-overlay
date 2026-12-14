//! Win32 side of `mouse_copy`: WH_MOUSE_LL hook thread and PoE2 foreground check.
//!
//! The hook callback must return fast (Windows drops slow LL hooks), so it only flags a press
//! and wakes the sender thread (`copy_chord_sender`), which calls `SendInput`. Hook state lives
//! in statics because the callback is a plain `extern "system" fn` with no user data.
use super::copy_chord_sender::{ensure_sender_thread, request_copy};
use crate::settings::settings_model::MouseCopyButton;
use std::sync::atomic::{AtomicU16, Ordering};
use std::thread::JoinHandle;
use windows_sys::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::System::Threading::{GetCurrentProcessId, GetCurrentThreadId};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, VK_CONTROL, VK_MENU, VK_SHIFT,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, GetForegroundWindow, GetMessageW, GetWindowTextW, GetWindowThreadProcessId,
    PostThreadMessageW, SetWindowsHookExW, UnhookWindowsHookEx, HC_ACTION, LLMHF_INJECTED, MSG,
    MSLLHOOKSTRUCT, WH_MOUSE_LL, WM_QUIT, WM_XBUTTONDOWN, WM_XBUTTONUP,
};

/// Title of the PoE2 game window; presses elsewhere pass through untouched.
const POE2_WINDOW_TITLE: &str = "Path of Exile 2";
const XBUTTON1: u16 = 1;
const XBUTTON2: u16 = 2;

/// XBUTTON id to watch (0 = none).
static TARGET: AtomicU16 = AtomicU16::new(0);
/// XBUTTON whose press was swallowed (0 = none); its release is swallowed too so the game
/// never sees half a click.
static SWALLOWED_BUTTON: AtomicU16 = AtomicU16::new(0);

pub fn xbutton_for(button: MouseCopyButton) -> Option<u16> {
    match button {
        MouseCopyButton::Mouse4 => Some(XBUTTON1),
        MouseCopyButton::Mouse5 => Some(XBUTTON2),
        MouseCopyButton::Off => None,
    }
}

pub fn set_target_button(xbutton: u16) {
    TARGET.store(xbutton, Ordering::Relaxed);
}

/// Running hook thread; `stop` unhooks and joins it.
pub struct HookThread {
    thread_id: u32,
    join: JoinHandle<()>,
}

impl HookThread {
    pub fn start() -> Result<Self, String> {
        ensure_sender_thread()?;
        let (tx, rx) = std::sync::mpsc::channel::<Result<u32, String>>();
        let join = std::thread::Builder::new()
            .name("mouse-copy-hook".into())
            .spawn(move || run_hook_loop(tx))
            .map_err(|e| e.to_string())?;
        match rx.recv() {
            Ok(Ok(thread_id)) => Ok(Self { thread_id, join }),
            Ok(Err(e)) => {
                let _ = join.join();
                Err(e)
            }
            Err(_) => Err("hook thread exited early".into()),
        }
    }

    pub fn stop(self) {
        TARGET.store(0, Ordering::Relaxed);
        // SAFETY: plain Win32 call; the id belongs to our own live hook thread.
        unsafe { PostThreadMessageW(self.thread_id, WM_QUIT, 0, 0) };
        let _ = self.join.join();
        SWALLOWED_BUTTON.store(0, Ordering::Relaxed);
    }
}

/// Installs the hook, reports the thread id, then pumps messages until WM_QUIT.
fn run_hook_loop(ready: std::sync::mpsc::Sender<Result<u32, String>>) {
    // SAFETY: LL hooks run on this thread's message loop; the callback is a valid fn pointer
    // for the whole program lifetime and the hook is removed before the thread exits.
    unsafe {
        let module = GetModuleHandleW(std::ptr::null());
        let hook = SetWindowsHookExW(WH_MOUSE_LL, Some(hook_proc), module, 0);
        if hook.is_null() {
            let _ = ready.send(Err(std::io::Error::last_os_error().to_string()));
            return;
        }
        let _ = ready.send(Ok(GetCurrentThreadId()));
        let mut msg: MSG = std::mem::zeroed();
        // GetMessageW returns 0 on WM_QUIT and -1 on error: both end the loop.
        while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {}
        UnhookWindowsHookEx(hook);
    }
}

unsafe extern "system" fn hook_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 {
        let msg = wparam as u32;
        if msg == WM_XBUTTONDOWN || msg == WM_XBUTTONUP {
            // SAFETY: for WH_MOUSE_LL, lparam always points to a valid MSLLHOOKSTRUCT.
            let info = &*(lparam as *const MSLLHOOKSTRUCT);
            let xbutton = (info.mouseData >> 16) as u16;
            let target = TARGET.load(Ordering::Relaxed);
            let injected = info.flags & LLMHF_INJECTED != 0;
            if !injected && xbutton != 0 {
                if msg == WM_XBUTTONDOWN
                    && xbutton == target
                    && !modifier_held()
                    && is_poe2_foreground()
                {
                    SWALLOWED_BUTTON.store(xbutton, Ordering::Relaxed);
                    request_copy();
                    return 1;
                }
                if msg == WM_XBUTTONUP
                    && SWALLOWED_BUTTON
                        .compare_exchange(xbutton, 0, Ordering::Relaxed, Ordering::Relaxed)
                        .is_ok()
                {
                    return 1;
                }
            }
        }
    }
    CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam)
}

/// User is holding Shift/Ctrl/Alt: injecting the chord would merge with or desync those keys,
/// so the button keeps its normal action instead.
fn modifier_held() -> bool {
    // SAFETY: plain Win32 query, no pointers.
    [VK_SHIFT, VK_CONTROL, VK_MENU]
        .iter()
        .any(|&vk| unsafe { GetAsyncKeyState(vk as i32) } as u16 & 0x8000 != 0)
}

fn is_poe2_foreground() -> bool {
    // SAFETY: plain Win32 calls; pointers reference live locals.
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() {
            return false;
        }
        // Our own window: GetWindowTextW would SEND WM_GETTEXT to our UI thread from inside the
        // hook (input stall, or deadlock while `stop` joins). Never PoE2 anyway.
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == GetCurrentProcessId() {
            return false;
        }
        // Other-process windows: reads the cached title, no message is sent.
        let mut buf = [0u16; 64];
        let len = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        len > 0
            && buf[..len as usize]
                .iter()
                .copied()
                .eq(POE2_WINDOW_TITLE.encode_utf16())
    }
}
