//! App spine: builds the Tauri app — plugin registration, the full
//! `generate_handler!` command table, managed state, window/run-event
//! handlers, and `setup_desktop` (tray, shortcuts, boot reads, menu).
//!
//! Ordering and teardown rules that are easy to break from a distance:
//! - The single-instance plugin is registered FIRST, before anything else
//!   initializes in a second process.
//! - Every `#[tauri::command]` must appear in the `generate_handler!` table
//!   below under a `#[cfg]` matching its module's gate in `commands/mod.rs`.
//! - Close-requested on the main window is intercepted by a quit state
//!   machine over `QuitFlag` / `MinimizeToTrayFlag` / `SessionActiveFlag`
//!   (mid-session close emits `quit-requested` to JS for the confirm sheet).
//! - The llama-server sidecar is killed only in `RunEvent::ExitRequested |
//!   Exit` — keep that arm intact (see `commands/sidecar.rs` for why).
//! - Boot reads (`settings.json` via Tauri's `app_data_dir`) happen here
//!   before JS hydrates; the main window ships `visible: false` in
//!   `tauri.conf.json` and is only shown at the end of `setup_desktop`, after
//!   `apply_window_style`, to avoid a one-frame native-chrome flash.

#[cfg(desktop)]
mod app_navigation;
mod commands;
pub mod crypto;
pub mod db;
#[cfg(target_os = "linux")]
mod linux_autostart;
#[cfg(target_os = "linux")]
mod linux_diagnostics;
#[cfg(target_os = "linux")]
mod linux_media_permissions;
#[cfg(target_os = "linux")]
mod linux_pipewire_runtime;
#[cfg(target_os = "macos")]
mod macos_display_capture;
#[cfg(target_os = "macos")]
mod macos_floating_window;
#[cfg(desktop)]
pub mod mirror;
pub mod window_layout;

use tauri::Manager;

#[cfg(desktop)]
use commands::ai_dialog::{ai_dialog_toggle, toggle_ai_dialog};
#[cfg(desktop)]
use commands::applog::{app_log_append, app_log_tail};
#[cfg(desktop)]
use commands::diagnostics::diagnostics_export;
#[cfg(desktop)]
use commands::engine::{engine_info, engine_install, EngineState};
use commands::friends::{
    friends_add, friends_get_x_pubkey, friends_list, friends_remove, friends_update_last_studied,
};
#[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
use commands::friends::{friends_export, friends_import};
#[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
use commands::identity::{
    identity_box_decrypt, identity_box_encrypt, identity_exists, identity_keys_present,
    identity_keys_status, identity_load_record, identity_save_keys, identity_save_record,
    identity_sign,
};
#[cfg(desktop)]
use commands::mirror::{mirror_resumable, mirror_send, mirror_start, mirror_stop, MirrorState};
#[cfg(all(
    desktop,
    any(target_os = "macos", target_os = "windows", target_os = "linux")
))]
use commands::models::{hf_token_clear, hf_token_present, hf_token_save};
#[cfg(desktop)]
use commands::models::{
    model_download, model_download_cancel, model_head_check, model_install_state, model_paths,
    model_remove, DownloadState, ModelOperationState,
};
use commands::session_journal::{session_journal_append, session_journal_read};
#[cfg(desktop)]
use commands::session_overlay::{session_overlay_prepare, session_overlay_set_visible};
use commands::sessions::{
    audit_event_insert, audit_events_list_all, audit_events_list_for_session, session_timeline_get,
    session_timeline_save, sessions_clear_all, sessions_delete, sessions_get, sessions_insert,
    sessions_insert_if_absent, sessions_list,
};
#[cfg(desktop)]
use commands::sidecar::{
    diagnostics_info, diagnostics_reveal_log, sidecar_start, sidecar_status, sidecar_stop,
    SidecarState,
};
#[cfg(desktop)]
use commands::system::{
    app_quit, autostart_is_enabled, autostart_set_enabled, session_set_active,
    system_ai_features_set_enabled, system_battery, system_install_context,
    system_minimize_to_tray_set_enabled, system_open_camera_settings, system_open_data_folder,
    system_open_microphone_settings, system_open_notification_settings, system_open_releases,
    system_open_screen_capture_settings, system_open_turn_login, system_relaunch_app,
    system_save_image, system_set_global_shortcut, system_set_global_shortcuts,
    system_set_shortcut_capture_active, system_window_style_is_custom_applied,
    system_write_text_file, AiFeaturesFlag, MinimizeToTrayFlag, QuitFlag, SessionActiveFlag,
    ShortcutBindings, TrayAvailableFlag, WindowStyleAppliedFlag,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Before any webview exists: the web process inherits this environment and
    // is what loads GStreamer's PipeWire plugin.
    #[cfg(target_os = "linux")]
    linux_pipewire_runtime::install();

    let builder = tauri::Builder::default();

    // Registered first so a second launch is rejected before any other
    // plugin (global shortcuts, tray, presence) initializes in the new
    // process. The `deep-link` feature forwards a studyvis:// URL from the
    // second instance's argv into the deep-link plugin's onOpenUrl stream.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
        show_main_window(app);
    }));

    // Privileged Tauri IPC belongs only to the embedded application origin
    // (and the exact dev server in debug builds). External links are opened by
    // tauri-plugin-opener; never render an arbitrary top-level document inside
    // either app webview.
    #[cfg(desktop)]
    let builder = builder.plugin(app_navigation::init());

    let builder = builder
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_opener::init());

    // X6 — auto-update. Registering the plugin does NOT itself make a
    // request: every check is driven from JS (`features/updater`), which
    // stays silent while the `auto_update_enabled` setting is off. That's
    // what keeps PLAN §3's "zero unsolicited outbound" claim honest.
    //
    // Update integrity rides on the minisign keypair in
    // `plugins.updater.pubkey` (tauri.conf.json), which is independent of
    // Apple/Windows code signing — an ad-hoc-signed bundle still can't be
    // handed a tampered update, because the payload signature is checked
    // against the baked-in public key before anything is unpacked.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    // `tauri::generate_handler!` accepts outer attributes on individual
    // entries (each becomes a match arm in the generated dispatcher), so a
    // single invocation with `#[cfg(...)]` gates per-command replaces the
    // previous three near-duplicate handler blocks.
    let invoke_handler = commands::session_journal::with_append_receipts(tauri::generate_handler![
        friends_list,
        friends_add,
        friends_remove,
        friends_update_last_studied,
        friends_get_x_pubkey,
        #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
        friends_export,
        #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
        friends_import,
        sessions_insert,
        sessions_insert_if_absent,
        sessions_list,
        sessions_get,
        sessions_delete,
        sessions_clear_all,
        session_timeline_get,
        session_timeline_save,
        session_journal_append,
        session_journal_read,
        audit_event_insert,
        audit_events_list_for_session,
        audit_events_list_all,
        #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
        identity_save_keys,
        #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
        identity_exists,
        #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
        identity_keys_present,
        identity_keys_status,
        #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
        identity_save_record,
        #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
        identity_load_record,
        #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
        identity_sign,
        #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
        identity_box_decrypt,
        #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
        identity_box_encrypt,
        #[cfg(desktop)]
        autostart_set_enabled,
        #[cfg(desktop)]
        autostart_is_enabled,
        #[cfg(desktop)]
        system_minimize_to_tray_set_enabled,
        #[cfg(desktop)]
        system_ai_features_set_enabled,
        #[cfg(desktop)]
        system_open_data_folder,
        #[cfg(desktop)]
        system_write_text_file,
        #[cfg(desktop)]
        system_save_image,
        #[cfg(desktop)]
        system_open_releases,
        #[cfg(desktop)]
        system_open_turn_login,
        #[cfg(desktop)]
        system_open_screen_capture_settings,
        #[cfg(desktop)]
        system_open_camera_settings,
        #[cfg(desktop)]
        system_open_microphone_settings,
        #[cfg(desktop)]
        system_open_notification_settings,
        #[cfg(desktop)]
        system_set_global_shortcut,
        system_set_global_shortcuts,
        #[cfg(desktop)]
        system_set_shortcut_capture_active,
        #[cfg(desktop)]
        system_relaunch_app,
        #[cfg(desktop)]
        system_install_context,
        #[cfg(desktop)]
        system_window_style_is_custom_applied,
        #[cfg(desktop)]
        system_battery,
        #[cfg(desktop)]
        session_set_active,
        #[cfg(desktop)]
        app_quit,
        #[cfg(desktop)]
        sidecar_start,
        #[cfg(desktop)]
        sidecar_stop,
        #[cfg(desktop)]
        sidecar_status,
        #[cfg(desktop)]
        engine_info,
        #[cfg(desktop)]
        engine_install,
        #[cfg(desktop)]
        diagnostics_reveal_log,
        #[cfg(desktop)]
        diagnostics_info,
        #[cfg(desktop)]
        diagnostics_export,
        #[cfg(desktop)]
        app_log_append,
        #[cfg(desktop)]
        app_log_tail,
        #[cfg(desktop)]
        ai_dialog_toggle,
        #[cfg(desktop)]
        session_overlay_prepare,
        #[cfg(desktop)]
        session_overlay_set_visible,
        #[cfg(desktop)]
        mirror_start,
        #[cfg(desktop)]
        mirror_stop,
        #[cfg(desktop)]
        mirror_send,
        #[cfg(desktop)]
        mirror_resumable,
        #[cfg(desktop)]
        model_paths,
        #[cfg(desktop)]
        model_install_state,
        #[cfg(desktop)]
        model_remove,
        #[cfg(desktop)]
        model_head_check,
        #[cfg(desktop)]
        model_download,
        #[cfg(desktop)]
        model_download_cancel,
        #[cfg(all(
            desktop,
            any(target_os = "macos", target_os = "windows", target_os = "linux")
        ))]
        hf_token_save,
        #[cfg(all(
            desktop,
            any(target_os = "macos", target_os = "windows", target_os = "linux")
        ))]
        hf_token_present,
        #[cfg(all(
            desktop,
            any(target_os = "macos", target_os = "windows", target_os = "linux")
        ))]
        hf_token_clear,
    ]);
    let builder = builder.invoke_handler(invoke_handler);

    let builder = builder.on_window_event(|window, event| {
        if window.label() != "main" {
            return;
        }
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
            #[cfg(desktop)]
            {
                let app = window.app_handle();
                if QuitFlag::is_armed(app) {
                    return;
                }
                // #421 — a saved preference cannot make an absent Linux tray
                // reachable. Use the ordinary confirm/quit path after host loss.
                if !(MinimizeToTrayFlag::is_enabled(app)
                    && commands::system::tray_is_reachable(app))
                {
                    // User has opted out of close-to-tray; honor a real quit.
                    // On macOS this matches native Cmd+Q expectation; on
                    // Windows / Linux closing the window exits the process.
                    // Exception (N4): mid-session the frontend confirms first
                    // and calls `app_quit` (which arms QuitFlag) to finish.
                    if SessionActiveFlag::is_active(app) {
                        api.prevent_close();
                        request_quit_confirmation(app);
                        return;
                    }
                    // Destroy the floating AI dialog too. It's a separate
                    // WebviewWindow, so if it's open when main is destroyed the
                    // process stays alive with only the dialog — and the tray's
                    // "Open StudyVis" / left-click both no-op (show_main_window
                    // finds no "main" window to reveal), leaving the app running
                    // but unreachable. Closing it here lets the window set empty
                    // and the runtime exit cleanly.
                    if let Some(dialog) =
                        app.get_webview_window(commands::ai_dialog::AI_DIALOG_LABEL)
                    {
                        let _ = dialog.destroy();
                    }
                    return;
                }
                api.prevent_close();
                let _ = window.hide();
            }
            #[cfg(not(desktop))]
            {
                let _ = api;
            }
        }
    });

    let app = builder
        .setup(|app| {
            match db::init(app.handle()) {
                Ok(outcome) => {
                    if let Some(corrupt_file) = &outcome.recovered_from {
                        show_db_recovered_dialog(app.handle(), corrupt_file);
                    }
                    app.manage(outcome.pool);
                }
                Err(db::DbInitError::NewerVersion(detail)) => {
                    show_startup_error_and_exit(
                        app.handle(),
                        DB_NEWER_VERSION_TITLE,
                        DB_NEWER_VERSION_BODY,
                        &detail,
                    );
                }
                Err(db::DbInitError::Unrecoverable(detail)) => {
                    show_startup_error_and_exit(
                        app.handle(),
                        DB_UNRECOVERABLE_TITLE,
                        DB_UNRECOVERABLE_BODY,
                        &detail,
                    );
                }
            }

            #[cfg(desktop)]
            {
                app.manage(QuitFlag::new());
                app.manage(SessionActiveFlag::new());
                app.manage(WindowStyleAppliedFlag::new());
                let initial_minimize_to_tray = read_minimize_to_tray_from_settings(app.handle())
                    .unwrap_or_else(default_minimize_to_tray);
                app.manage(MinimizeToTrayFlag::new(initial_minimize_to_tray));
                // #263 — assumed absent until the tray actually builds below;
                // the flag gates close-to-tray enables at the command layer.
                app.manage(TrayAvailableFlag::new(false));
                let initial_ai_features =
                    read_ai_features_from_settings(app.handle()).unwrap_or(false);
                app.manage(AiFeaturesFlag::new(initial_ai_features));
                let (initial_ptt_friends, initial_ptt_ai, initial_mic_toggle) =
                    read_shortcut_accelerators_from_settings(app.handle());
                app.manage(ShortcutBindings::new(
                    &initial_ptt_friends,
                    &initial_ptt_ai,
                    &initial_mic_toggle,
                ));
                // #226 — resolve the native log path before anything PTT-shaped
                // can happen, so no lifecycle record is dropped pre-init.
                commands::native_log::init(app.handle(), env!("CARGO_PKG_VERSION"));
                // #263 — the white-window report needs the session/display
                // facts on record before the webview can die taking its own
                // diagnostics with it.
                #[cfg(target_os = "linux")]
                linux_diagnostics::capture_boot_environment();
                app.manage(SidecarState::new());
                app.manage(MirrorState::default());
                app.manage(EngineState::new());
                app.manage(DownloadState::new());
                app.manage(ModelOperationState::new());
                setup_desktop(app)?;
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    // Switching from `.run(generate_context!())` to `.build(...)?.run(|...|)`
    // gives us the RunEvent stream so we can stop the llama-server sidecar
    // before the Tauri runtime tears down. ExitRequested fires on requested
    // shutdowns (tray / menu quit via `app.exit(0)`, last-window-closed with
    // minimize-to-tray off); Exit fires once the runtime commits, including
    // macOS terminations that never emit ExitRequested. Killing in either
    // path is safe — the second hit no-ops because the child handle has
    // already been taken.
    //
    // N4 quit interception deliberately does NOT live here: every reachable
    // quit path is confirmed upstream (CloseRequested for window close,
    // on_menu_event for tray quit and the macOS Cmd+Q menu item). macOS
    // Cmd+Q in particular can't be intercepted at this level — the default
    // menu's predefined Quit maps to `NSApp.terminate:`, which AppKit
    // commits before any RunEvent is delivered, so setup_desktop swaps it
    // for a custom menu item instead.
    app.run(|app_handle, event| match event {
        #[cfg(desktop)]
        tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit => {
            SidecarState::kill_blocking(app_handle);
            MirrorState::stop_for_app(app_handle);
        }
        _ => {}
    });
}

// D2 / D6 — these dialogs fire before the webview exists, so the copy lives
// here rather than `src/strings.ts` (DESIGN-SYSTEM.md §14 voice still
// applies). All three paths replace the previous `.expect` panic on db init.
const DB_RECOVERED_TITLE: &str = "Local data was reset";
const DB_RECOVERED_BODY: &str = "StudyVis couldn't read its saved data, so it set the unreadable \
     file aside and started fresh. Your identity is safe, but your friends list and session \
     history couldn't be recovered. If you saved a friends backup, restore it from Settings → \
     Identity → Import friends; otherwise you'll need to pair with your friends again.";
const DB_NEWER_VERSION_TITLE: &str = "Update needed";
const DB_NEWER_VERSION_BODY: &str = "Your StudyVis data was saved by a newer version of the app. \
     To keep it safe, this older build won't open it. Install the latest release, then try again.";
const DB_UNRECOVERABLE_TITLE: &str = "Couldn't start StudyVis";
const DB_UNRECOVERABLE_BODY: &str = "StudyVis couldn't open its saved data, and starting fresh \
     didn't work either. Freeing up disk space or restarting your computer may help.";

fn show_db_recovered_dialog<R: tauri::Runtime>(app: &tauri::AppHandle<R>, corrupt_file: &str) {
    use tauri_plugin_dialog::{DialogExt, MessageDialogKind};

    eprintln!("[db] recovered from corrupt database; old file kept as {corrupt_file}");
    app.dialog()
        .message(format!(
            "{DB_RECOVERED_BODY}\n\nThe old file was kept as {corrupt_file} in the StudyVis data \
             folder."
        ))
        .title(DB_RECOVERED_TITLE)
        .kind(MessageDialogKind::Warning)
        .blocking_show();
}

// The dialog gets only a capped, single-clause detail: the full rusqlite
// error chain (path + every retry step) reads as a wall of raw SQLite text
// in a user-facing modal. The complete chain still goes to stderr above, so
// a debug log / terminal launch keeps the diagnostic fidelity.
const DETAIL_DIALOG_MAX_CHARS: usize = 160;

fn short_detail(detail: &str) -> String {
    let mut chars = detail.chars();
    let capped: String = chars.by_ref().take(DETAIL_DIALOG_MAX_CHARS).collect();
    if chars.next().is_some() {
        format!("{capped}…")
    } else {
        capped
    }
}

fn show_startup_error_and_exit<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    title: &str,
    body: &str,
    detail: &str,
) -> ! {
    use tauri_plugin_dialog::{DialogExt, MessageDialogKind};

    eprintln!("[db] fatal init error: {detail}");
    app.dialog()
        .message(format!("{body}\n\nDetails: {}", short_detail(detail)))
        .title(title)
        .kind(MessageDialogKind::Error)
        .blocking_show();
    std::process::exit(1);
}

#[cfg(desktop)]
fn request_quit_confirmation<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    use tauri::Emitter;

    show_main_window(app);
    let _ = app.emit_to("main", "quit-requested", ());
}

// Reads the persisted `minimize_to_tray_on_close` flag from
// `settings.json` (the LazyStore file written by `useSettingsStore`) so the
// boot value of `MinimizeToTrayFlag` reflects the user's saved preference
// before JS hydration. The settings file lives at
// `path::app_data_dir()/settings.json` because tauri-plugin-store resolves
// relative paths via `BaseDirectory::AppData` — this is a different
// directory from `db::data_dir()` (which is `path::data_dir()/studyvis`)
// where `identity.json` and `app.db` live.
//
// Returns `None` for any failure mode (file missing, unreadable, malformed
// JSON, key absent, key wrong type) and lets the caller substitute the
// default. `serde_json::Value` keeps parsing forgiving so future schema
// additions don't break boot.
#[cfg(desktop)]
fn read_minimize_to_tray_from_settings<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> Option<bool> {
    const SETTINGS_FILE: &str = "settings.json";
    const KEY_MINIMIZE_TO_TRAY: &str = "minimize_to_tray_on_close";
    let dir = app.path().app_data_dir().ok()?;
    let bytes = std::fs::read(dir.join(SETTINGS_FILE)).ok()?;
    let value: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
    value.get(KEY_MINIMIZE_TO_TRAY)?.as_bool()
}

// #263 — Close-to-tray ships ON for macOS/Windows and OFF for Linux. Linux's
// tray rides libappindicator; GNOME (CachyOS's session included) has no
// AppIndicator host by default, so a hidden window with no visible tray icon
// reads as "the app can't be closed". Closing now quits unless the user turns
// close-to-tray on in Settings. Must stay in lockstep with
// `defaultMinimizeToTray` in `src/stores/settingsStore.ts` — the JS store
// hydrates from the same file after boot.
#[cfg(desktop)]
fn default_minimize_to_tray() -> bool {
    !cfg!(target_os = "linux")
}

// Same one-shot read for the AI-features gate so the global Ctrl+] shortcut
// honors the saved preference before JS hydration. Defaults to `false` (AI
// off) so a fresh install or any read failure keeps every AI surface dormant
// — matching `DEFAULT_SETTINGS.aiFeaturesEnabled`.
#[cfg(desktop)]
fn read_ai_features_from_settings<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Option<bool> {
    const SETTINGS_FILE: &str = "settings.json";
    const KEY_AI_FEATURES: &str = "ai_features_enabled";
    let dir = app.path().app_data_dir().ok()?;
    let bytes = std::fs::read(dir.join(SETTINGS_FILE)).ok()?;
    let value: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
    value.get(KEY_AI_FEATURES)?.as_bool()
}

// V3-P6 — Opt-in custom window chrome.
//
// The JS settings store persists `window_style: "system" | "custom"` to
// `settings.json`. Rust reads it here at boot — *before* the main window
// paints — and applies decoration / title-bar-style via the platform-
// specific path:
//   * macOS: `TitleBarStyle::Overlay` so the system traffic lights stay
//     alive (double-click-zoom, fullscreen toggle, snap all keep working
//     natively) but the title-bar band is transparent and our painted
//     wordmark sits in the overlap. We also clear the window title with
//     `set_title("")` so the OS-rendered title text doesn't paint over
//     the wordmark.
//   * Windows/Linux: `set_decorations(false)` removes the native frame; the
//     `<TitleBar />` React component renders our own min/restore/close
//     cluster. `data-tauri-drag-region` provides the drag surface.
//
// Live swap is intentionally NOT implemented: tauri-apps/tauri#9673 and
// #12042 document unreliable `setDecorations` behavior on macOS and
// inconsistent visual results across OSes. Toggling the setting writes
// the file and the Appearance row prompts a relaunch via the new
// `system_relaunch_app` command — honest, simple, regression-proof.
//
// On every other state (default `'system'`, missing file, malformed
// JSON, unknown enum value) the function returns `false` and the main
// window stays at its conf-defined chrome — exactly the v1.0.3 shipped
// behavior.
#[cfg(desktop)]
fn read_window_style_is_custom_from_settings<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> bool {
    const SETTINGS_FILE: &str = "settings.json";
    const KEY_WINDOW_STYLE: &str = "window_style";
    let read = || -> Option<bool> {
        let dir = app.path().app_data_dir().ok()?;
        let bytes = std::fs::read(dir.join(SETTINGS_FILE)).ok()?;
        let value: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
        Some(value.get(KEY_WINDOW_STYLE)?.as_str()? == "custom")
    };
    read().unwrap_or(false)
}

#[cfg(desktop)]
fn apply_window_style<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    use tauri::Manager;

    WindowStyleAppliedFlag::set(app, false);
    if !read_window_style_is_custom_from_settings(app) {
        return;
    }
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    #[cfg(target_os = "macos")]
    {
        match window.set_title_bar_style(tauri::TitleBarStyle::Overlay) {
            Ok(()) => {
                WindowStyleAppliedFlag::set(app, true);
                // Clear the title so the OS doesn't paint title text on top of
                // our wordmark in the overlay band. The menubar's app entry
                // still shows "StudyVis" from the bundle Info.plist.
                let _ = window.set_title("");
            }
            Err(err) => eprintln!("[window-chrome] set_title_bar_style failed: {err}"),
        }
    }
    #[cfg(any(target_os = "windows", target_os = "linux"))]
    {
        match window.set_decorations(false) {
            Ok(()) => WindowStyleAppliedFlag::set(app, true),
            Err(err) => eprintln!("[window-chrome] set_decorations(false) failed: {err}"),
        }
    }
}

// One-shot read of the persisted accelerator strings (V3-P3). Any missing
// or malformed value falls back to the shipped defaults — same defaults
// `DEFAULT_SETTINGS` uses on the JS side, so the first registration always
// matches what the user sees in Settings → Shortcuts before they touch
// anything.
#[cfg(desktop)]
fn read_shortcut_accelerators_from_settings<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> (String, String, String) {
    const SETTINGS_FILE: &str = "settings.json";
    const KEY_PTT_FRIENDS: &str = "ptt_friends_accelerator";
    const KEY_PTT_AI: &str = "ptt_ai_accelerator";
    const KEY_MIC_TOGGLE: &str = "mic_toggle_accelerator";
    const DEFAULT_PTT_FRIENDS: &str = "CmdOrCtrl+[";
    const DEFAULT_PTT_AI: &str = "CmdOrCtrl+]";
    const DEFAULT_MIC_TOGGLE: &str = "CmdOrCtrl+Backslash";
    let read = || -> Option<serde_json::Value> {
        let dir = app.path().app_data_dir().ok()?;
        let bytes = std::fs::read(dir.join(SETTINGS_FILE)).ok()?;
        serde_json::from_slice(&bytes).ok()
    };
    let value = read();
    // `.filter(|s| !s.is_empty())` collapses a persisted empty string into
    // the same "missing" branch as a non-string value, so boot registration
    // never fails on a manually-edited `settings.json` with an empty
    // accelerator. The JS hydrator already treats `""` as missing; mirror
    // that here.
    let friends = value
        .as_ref()
        .and_then(|v| v.get(KEY_PTT_FRIENDS))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
        .unwrap_or_else(|| DEFAULT_PTT_FRIENDS.to_owned());
    let ai = value
        .as_ref()
        .and_then(|v| v.get(KEY_PTT_AI))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
        .unwrap_or_else(|| DEFAULT_PTT_AI.to_owned());
    let mic_toggle = value
        .as_ref()
        .and_then(|v| v.get(KEY_MIC_TOGGLE))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
        .unwrap_or_else(|| DEFAULT_MIC_TOGGLE.to_owned());
    (friends, ai, mic_toggle)
}

#[cfg(desktop)]
fn setup_desktop(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    use tauri::{
        include_image,
        menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem},
        tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
        Emitter,
    };
    use tauri_plugin_global_shortcut::ShortcutState;

    // V3-P6 — Apply the saved chrome preference before paint. Idempotent
    // on every other path (default `'system'`, missing file, etc.). The
    // window is configured `visible: false` in tauri.conf.json so that
    // the native decoration is never painted before `set_decorations(false)`
    // / `set_title_bar_style(Overlay)` lands — V3-P7 fixes the V3-P6
    // one-frame native-frame flash by deferring `window.show()` to the
    // end of this setup, after `apply_window_style` has had its say.
    apply_window_style(app.handle());

    // Remembered window geometry rides the same hidden-window slot: applied
    // after the chrome, before `window.show()`, so the restore never paints
    // an intermediate default-sized frame. No-op unless the user left
    // remember-window-layout on AND a tracked layout exists.
    window_layout::apply_saved_window_layout(app.handle());

    // I79 — wry's UI delegate answers WebKit's camera/mic capture request but
    // not its display-capture one, which makes WebKit deny every
    // getDisplayMedia() call on macOS. Add the missing method to the delegate
    // class before any surface can ask for a screen frame.
    #[cfg(target_os = "macos")]
    macos_display_capture::install(app.handle());

    // WebKitGTK denies camera, microphone, and display-capture requests when
    // its embedding client does not answer `permission-request`. The bundled
    // WebKit build and vendored wry patch establish the compile/runtime WebRTC
    // gates; this handler separately accepts user-media requests only while
    // the main webview's current top-level URI is StudyVis-owned.
    #[cfg(target_os = "linux")]
    linux_media_permissions::install(app.handle());

    // #263 — WebKitGTK gives no default surface for web-process death (the
    // white-window failure); log it and reload within a small budget.
    #[cfg(target_os = "linux")]
    linux_diagnostics::install_crash_recovery(app.handle());

    app.handle().plugin(tauri_plugin_autostart::init(
        tauri_plugin_autostart::MacosLauncher::LaunchAgent,
        None::<Vec<&str>>,
    ))?;

    // #419/#420 — repair known old entries and retain opt-in under XDG_CONFIG_HOME.
    // A migration failure is visible but must not prevent the app opening.
    #[cfg(target_os = "linux")]
    if let Err(error) = linux_autostart::migrate(app.handle()) {
        eprintln!("[autostart] Linux entry migration failed: {error}");
    }

    // macOS registers the studyvis:// scheme at bundle time (CFBundleURLTypes
    // generated from `plugins.deep-link` in tauri.conf.json); Windows release
    // builds register via the installer. Linux and Windows dev builds need the
    // runtime registration to point the scheme at the current executable.
    // Linux registration calls desktop integration utilities such as
    // `xdg-mime`; a minimal desktop may omit them, but pairing can still work
    // through the in-app code path, so their absence must not abort startup.
    #[cfg(target_os = "linux")]
    {
        use tauri_plugin_deep_link::DeepLinkExt;
        if let Err(err) = app.deep_link().register_all() {
            eprintln!("[deep-link] Linux runtime registration failed: {err}");
        }
    }
    #[cfg(all(debug_assertions, windows))]
    {
        use tauri_plugin_deep_link::DeepLinkExt;
        app.deep_link().register_all()?;
    }

    // Active shortcuts live in one `ShortcutBindings` mutex so the
    // V3-P3 / #394 commands can swap bindings atomically at runtime.
    // The handler locks the same Mutex on every press/release — Mutex
    // contention is per-keystroke and trivial.
    app.handle().plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(move |app, shortcut, event| {
                let bindings = app.state::<ShortcutBindings>();
                if bindings.capture_active() {
                    return;
                }
                let [ptt_friends, ptt_ai, mic_toggle] = bindings.all();
                if shortcut == &ptt_friends {
                    // #226 — this runs per keystroke, so it counts and does
                    // nothing else. The counters are flushed to the log at
                    // session end, where comparing them against the renderer's
                    // received counts proves whether an edge was delivered.
                    match event.state() {
                        ShortcutState::Pressed => {
                            if app.emit("ptt-friends-pressed", ()).is_ok() {
                                commands::system::count_ptt_pressed_emit(true);
                            } else {
                                commands::system::count_ptt_pressed_emit(false);
                            }
                        }
                        ShortcutState::Released => {
                            if app.emit("ptt-friends-released", ()).is_ok() {
                                commands::system::count_ptt_released_emit(true);
                            } else {
                                commands::system::count_ptt_released_emit(false);
                            }
                        }
                    }
                } else if shortcut == &mic_toggle && shortcut != &ptt_ai {
                    match event.state() {
                        ShortcutState::Pressed => {
                            if SessionActiveFlag::is_active(app) && bindings.mic_toggle_pressed() {
                                let _ = app.emit("mic-toggle", ());
                            }
                        }
                        ShortcutState::Released => bindings.reset_mic_toggle(),
                    }
                } else if shortcut == &ptt_ai {
                    // V2-P7 wires this shortcut to the floating Ctrl+] AI
                    // dialog window. Fire only on key-down so a press/release
                    // pair doesn't open then immediately close. V2-P9 gates it
                    // on the AI-features flag so "AI off → zero AI surface"
                    // holds even when the user hits the key.
                    //
                    // The window is built on the main thread, never here. On
                    // Linux this handler runs on the X11 hotkey thread with the
                    // plugin's lock held, and since Tauri 2.12 `build()` waits
                    // for the main thread — which may itself be waiting for that
                    // lock, or for this thread to (un)register a shortcut.
                    // Elsewhere we are already on the main thread and it runs
                    // inline.
                    if event.state() == ShortcutState::Pressed && AiFeaturesFlag::is_enabled(app) {
                        let handle = app.clone();
                        let queued = app.run_on_main_thread(move || {
                            if let Err(err) = toggle_ai_dialog(&handle) {
                                eprintln!("[ai-dialog] toggle failed: {err}");
                            }
                        });
                        if let Err(err) = queued {
                            eprintln!("[ai-dialog] toggle failed: {err}");
                        }
                    }
                }
            })
            .build(),
    )?;
    // #47 B5 — neither PTT combo is grabbed for the app's lifetime any more.
    // The friends combo registers on session start and unregisters on session
    // end (`apply_ptt_friends_registration`, driven by `session_set_active`),
    // so a tray-idle StudyVis no longer swallows Cmd+[ system-wide (Back in
    // Safari/Finder, outdent in editors).
    //
    // I112 — the AI combo now follows the same rule against the AI-features
    // flag, applied here at boot and again from
    // `system_ai_features_set_enabled`. It used to be registered
    // unconditionally and never released, on the grounds that the handler
    // already checks the flag — but a handler gate cannot un-grab an OS-level
    // hotkey, so a fresh install that never turned AI on (the default) still
    // took Cmd+] / Ctrl+] away from every other app. When a hand-edited
    // settings.json collides the two accelerators they share one registration,
    // and each side declines to release it while the other still wants it.
    //
    // Register best-effort. An OS-level conflict — another app already holds
    // the combo globally (Windows returns ERROR_HOTKEY_ALREADY_REGISTERED),
    // or a hand-edited settings.json accelerator the OS rejects — must NOT
    // propagate out of setup(): that `?` would bubble to `.build().expect(...)`
    // and panic the whole app before the window ever paints, with no recourse.
    // A failed binding just means that shortcut is inert until the user rebinds
    // it in Settings → Shortcuts; the app still boots.
    commands::system::apply_ptt_ai_registration(
        app.handle(),
        AiFeaturesFlag::is_enabled(app.handle()),
    );

    let tray_icon = include_image!("icons/tray/22x22.png");
    let open_item = MenuItemBuilder::with_id("tray-open", "Open StudyVis").build(app)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItemBuilder::with_id("tray-quit", "Quit").build(app)?;
    let menu = MenuBuilder::new(app)
        .items(&[&open_item, &separator, &quit_item])
        .build()?;

    // #263 — Tray creation can genuinely fail on Linux (no StatusNotifier
    // host: stock GNOME has no AppIndicator extension). Propagating that
    // error out of setup() would panic before the window ever paints, and
    // succeeding-into-invisible is just as bad combined with close-to-tray:
    // the window hides and nothing can bring it back. So: log loudly and
    // keep closing on the ordinary quit path while the tray is unreachable.
    // While no tray exists, `system_minimize_to_tray_set_enabled` refuses
    // enables at the command layer and the JS toggle reverts, so the UI
    // never claims a behavior this desktop can't deliver.
    match TrayIconBuilder::with_id("studyvis-main")
        .icon(tray_icon)
        .icon_as_template(true)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "tray-open" => show_main_window(app),
            "tray-quit" => {
                if SessionActiveFlag::is_active(app) {
                    request_quit_confirmation(app);
                } else {
                    QuitFlag::arm(app);
                    app.exit(0);
                }
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(window) = app.get_webview_window("main") {
                    let visible = window.is_visible().unwrap_or(false);
                    let focused = window.is_focused().unwrap_or(false);
                    if visible && focused {
                        let _ = window.hide();
                    } else {
                        let _ = window.unminimize();
                        let _ = window.show();
                        let _ = window.set_focus();
                    }
                }
            }
        })
        .build(app)
    {
        Ok(_tray) => {
            // Construction returning Ok does not mean an icon can render:
            // tray-icon's Linux backend registers an AppIndicator over DBus
            // and succeeds even with no StatusNotifier host on the session
            // bus — stock GNOME's outcome (#263). Only mark the tray usable
            // when a watcher with a registered host can actually show it.
            #[cfg(target_os = "linux")]
            {
                let host_ready = linux_diagnostics::status_notifier_host_ready();
                linux_diagnostics::record_tray_probe(true, host_ready);
                if !host_ready {
                    eprintln!(
                        "[tray] no StatusNotifier host on the session bus; close-to-tray disabled"
                    );
                    commands::native_log::record(
                        commands::native_log::NativeLevel::Info,
                        "native",
                        "tray.host_absent",
                        &[(
                            "os",
                            commands::native_log::NativeValue::Word(std::env::consts::OS),
                        )],
                    );
                }
                TrayAvailableFlag::set(app.app_handle(), host_ready);
                // #421 — keep the preference intact. CloseRequested checks
                // current reachability, so absence quits safely and late host
                // arrival can honor the user's choice without a relaunch.
            }
            #[cfg(not(target_os = "linux"))]
            TrayAvailableFlag::set(app.app_handle(), true);
        }
        Err(err) => {
            eprintln!("[tray] creation failed; close-to-tray disabled: {err}");
            commands::native_log::record(
                commands::native_log::NativeLevel::Error,
                "native",
                "tray.creation_failed",
                &[(
                    "os",
                    commands::native_log::NativeValue::Word(std::env::consts::OS),
                )],
            );
            // No tray → nothing can un-hide the window, so close must quit
            // even if a stale settings.json says close-to-tray.
            MinimizeToTrayFlag::set(app.app_handle(), false);
            // Same boot record the Ok path emits, so a diagnostics archive
            // always carries a tray outcome whichever way setup went.
            #[cfg(target_os = "linux")]
            linux_diagnostics::record_tray_probe(false, false);
        }
    }

    // N4 — macOS Cmd+Q. The default app menu's Quit is a muda predefined
    // item wired to native `NSApp.terminate:`; AppKit commits termination
    // before any Rust code runs (tao implements only
    // `applicationWillTerminate`), so neither CloseRequested nor
    // ExitRequested can intercept it mid-session. Swap it for a custom item
    // with the same accelerator so Cmd+Q routes through `on_menu_event` and
    // gets the same confirmation gate as tray-quit. If the default menu's
    // shape ever changes, the guards below leave it untouched and Cmd+Q
    // falls back to the shipped v1.x instant quit.
    #[cfg(target_os = "macos")]
    {
        const MENU_QUIT_ID: &str = "menu-quit";

        if let Some(menu) = app.menu() {
            let app_submenu = menu
                .items()?
                .into_iter()
                .next()
                .and_then(|item| item.as_submenu().cloned());
            if let Some(app_submenu) = app_submenu {
                let items = app_submenu.items()?;
                if let Some(predefined_quit) =
                    items.last().and_then(|item| item.as_predefined_menuitem())
                {
                    let text = predefined_quit.text().unwrap_or_else(|_| "Quit".to_owned());
                    app_submenu.remove_at(items.len() - 1)?;
                    let quit_item = MenuItemBuilder::with_id(MENU_QUIT_ID, text)
                        .accelerator("CmdOrCtrl+Q")
                        .build(app)?;
                    app_submenu.append(&quit_item)?;
                }
            }
        }
        app.on_menu_event(|app, event| {
            if event.id().as_ref() == MENU_QUIT_ID {
                if SessionActiveFlag::is_active(app) {
                    request_quit_confirmation(app);
                } else {
                    QuitFlag::arm(app);
                    app.exit(0);
                }
            }
        });
    }

    // V3-P7 (V3-P6 carryover) — Reveal the main window now that chrome has
    // been applied. Configured `visible: false` so the prior code path
    // doesn't paint a one-frame native frame on Windows before
    // `set_decorations(false)` strips it. `show()` is instant: no animation
    // happens regardless of reduced-motion preference.
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
    }

    Ok(())
}

#[cfg(desktop)]
fn show_main_window<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg(all(test, target_os = "linux"))]
mod default_minimize_to_tray_tests {
    // #263 — the Rust boot default must agree with its JS twin
    // (`defaultMinimizeToTray` in src/stores/settingsStore.ts), whose tests
    // pin `false` for Linux directly. A literal-true revert here would
    // re-strand trayless desktops while every JS test stayed green.
    #[test]
    fn close_to_tray_defaults_off_on_linux() {
        assert!(!super::default_minimize_to_tray());
    }
}
