//! Native preparation for the transient in-session overlay window.
//!
//! The overlay is a second WebviewWindow that `sessionOverlayRuntime.ts`
//! creates from the main webview with `alwaysOnTop` and
//! `visibleOnAllWorkspaces`, which tao maps to the floating level plus
//! `canJoinAllSpaces`. macOS additionally requires `fullScreenAuxiliary`
//! before a window may join another app's full-screen Space, and Tauri's
//! window config cannot express that bit — so the overlay never appeared
//! while a macOS user was in a full-screen app (#317, I118). The runtime calls
//! this command once, between creation and the first reveal. It targets the
//! overlay label only, so the main window cannot retarget it.

use tauri::{AppHandle, Manager, Runtime};

/// Label of the overlay webview. Scoped by `capabilities/session-overlay.json`
/// and mirrored by `SESSION_OVERLAY_WINDOW_LABEL` in `sessionOverlay.ts` —
/// renaming it breaks all three.
pub const SESSION_OVERLAY_LABEL: &str = "session-overlay";

/// Applies the platform behavior the overlay cannot request through its
/// window options. A no-op that still verifies the window exists on Windows
/// and Linux, so the JS contract is identical on every desktop.
#[tauri::command]
pub fn session_overlay_prepare<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    let Some(window) = app.get_webview_window(SESSION_OVERLAY_LABEL) else {
        return Err("session overlay window is not open".to_owned());
    };
    #[cfg(target_os = "macos")]
    {
        crate::macos_floating_window::apply_collection_behavior(&window)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = window;
        Ok(())
    }
}

/// Shows or hides the overlay without ever activating it.
///
/// The overlay only appears while the user is working in another app, so it
/// must not take keyboard focus. Since tao 0.37.1, a window built with
/// `focus: false` activates on every later `show()` on Windows (tao #1342), so
/// Windows drives the HWND directly. Both directions have to: tao does not see
/// a raw show, and its own `hide()` would then be a no-op. Drop the Windows
/// branch when tao can show a window without activating it (tao PR #1358).
#[tauri::command]
pub fn session_overlay_set_visible<R: Runtime>(
    app: AppHandle<R>,
    visible: bool,
) -> Result<(), String> {
    let Some(window) = app.get_webview_window(SESSION_OVERLAY_LABEL) else {
        return Err("session overlay window is not open".to_owned());
    };
    #[cfg(target_os = "windows")]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_HIDE, SW_SHOWNOACTIVATE};

        let hwnd = window
            .hwnd()
            .map_err(|error| format!("session overlay handle: {error}"))?;
        // SAFETY: `hwnd` belongs to the live overlay window resolved above. The
        // return value is the previous visibility, not a success flag.
        unsafe { ShowWindow(hwnd.0, if visible { SW_SHOWNOACTIVATE } else { SW_HIDE }) };
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let result = if visible {
            window.show()
        } else {
            window.hide()
        };
        result.map_err(|error| format!("session overlay visibility: {error}"))
    }
}

#[cfg(test)]
mod tests {
    use super::SESSION_OVERLAY_LABEL;

    #[test]
    fn label_matches_the_capability_scope() {
        let capability = include_str!("../../capabilities/session-overlay.json");
        assert!(
            capability.contains(&format!("\"windows\": [\"{SESSION_OVERLAY_LABEL}\"]")),
            "capabilities/session-overlay.json must scope exactly the overlay label"
        );
    }
}
