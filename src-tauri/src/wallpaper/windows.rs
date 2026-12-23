use crate::wallpaper::WallpaperHookStatus;
use tauri::WebviewWindow;
use windows::core::{w, BOOL, PCWSTR};
use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, FindWindowExW, FindWindowW, SendMessageTimeoutW, SetParent, SetWindowPos,
    HWND_BOTTOM, HWND_TOP, SMTO_NORMAL, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
};

const WM_SPAWN_WORKER: u32 = 0x052C;
const SPAWN_WORKER_TIMEOUT_MS: u32 = 1000;

pub fn status(active: bool) -> WallpaperHookStatus {
    let note = if active {
        "Attached to Windows desktop layer. Use the System Tray to return to window mode."
            .to_string()
    } else {
        "Running as a frameless fullscreen window. Enable Desktop Layer to sit behind desktop icons."
            .to_string()
    };

    WallpaperHookStatus {
        supported: true,
        active,
        platform: std::env::consts::OS.to_string(),
        note,
    }
}

fn to_win32_hwnd(window: &WebviewWindow) -> Result<HWND, String> {
    let raw = window
        .hwnd()
        .map_err(|e| format!("Failed to resolve Windows HWND: {e}"))?;
    let hwnd = HWND(raw.0);
    if hwnd.is_invalid() {
        return Err("Main window handle is invalid.".to_string());
    }
    Ok(hwnd)
}

unsafe extern "system" fn find_workerw_proc(top_handle: HWND, lparam: LPARAM) -> BOOL {
    if lparam.0 == 0 {
        return BOOL(0);
    }

    let def_view = FindWindowExW(
        Some(top_handle),
        None,
        w!("SHELLDLL_DefView"),
        PCWSTR::null(),
    );

    if let Ok(def_view_hwnd) = def_view {
        if !def_view_hwnd.is_invalid() {
            if let Ok(workerw) =
                FindWindowExW(None, Some(top_handle), w!("WorkerW"), PCWSTR::null())
            {
                if !workerw.is_invalid() {
                    let out_ptr = lparam.0 as *mut HWND;
                    *out_ptr = workerw;
                    return BOOL(0);
                }
            }
        }
    }

    BOOL(1)
}

fn locate_workerw() -> Option<HWND> {
    // SAFETY: Standard Win32 calls querying Explorer's Progman and sibling WorkerW windows.
    unsafe {
        let progman = FindWindowW(w!("Progman"), PCWSTR::null()).ok()?;
        if progman.is_invalid() {
            return None;
        }

        let mut _result: usize = 0;
        let _ = SendMessageTimeoutW(
            progman,
            WM_SPAWN_WORKER,
            WPARAM(0),
            LPARAM(0),
            SMTO_NORMAL,
            SPAWN_WORKER_TIMEOUT_MS,
            Some(&mut _result),
        );

        let mut workerw = HWND::default();
        let target_ptr = (&mut workerw as *mut HWND) as isize;
        let _ = EnumWindows(Some(find_workerw_proc), LPARAM(target_ptr));

        if workerw.is_invalid() {
            None
        } else {
            Some(workerw)
        }
    }
}

pub fn attach_to_workerw(window: &WebviewWindow) -> Result<String, String> {
    let hwnd = to_win32_hwnd(window)?;

    let attached_via_workerw = if let Some(workerw) = locate_workerw() {
        // SAFETY: Parenting our own Tauri WebviewWindow to Explorer's WorkerW surface.
        unsafe { SetParent(hwnd, Some(workerw)).is_ok() }
    } else {
        false
    };

    if !attached_via_workerw {
        // SAFETY: Fallback z-order placement at the bottom of the desktop stack (Windows 11 24H2 safe).
        unsafe {
            SetWindowPos(
                hwnd,
                Some(HWND_BOTTOM),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            )
            .map_err(|e| format!("Failed to lower window to desktop layer: {e}"))?;
        }
    }

    let _ = window.set_skip_taskbar(true);
    let _ = window.maximize();

    if attached_via_workerw {
        Ok(
            "Attached to Windows WorkerW desktop layer. Use the System Tray to return to window mode."
                .to_string(),
        )
    } else {
        Ok(
            "Pinned behind active windows using desktop bottom-layer fallback. Use the System Tray to return to window mode."
                .to_string(),
        )
    }
}

pub fn detach_from_workerw(window: &WebviewWindow) -> Result<(), String> {
    let hwnd = to_win32_hwnd(window)?;

    // SAFETY: Restores the window back to a normal top-level parent, recalculates frame, and re-maximizes.
    unsafe {
        let _ = SetParent(hwnd, None);
        let _ = SetWindowPos(
            hwnd,
            Some(HWND_TOP),
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_FRAMECHANGED,
        );
    }

    let _ = window.set_skip_taskbar(false);
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.unmaximize();
    let _ = window.maximize();
    let _ = window.set_focus();
    Ok(())
}
