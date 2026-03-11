mod commands;

use tauri::{Emitter, Manager};
use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let shortcut_f2 = Shortcut::new(Some(Modifiers::empty()), Code::F2);

    tauri::Builder::default()
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if shortcut == &shortcut_f2
                        && matches!(event.state, tauri_plugin_global_shortcut::ShortcutState::Pressed)
                    {
                        let _ = app.emit("global-toggle", ());
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            commands::load_tasks,
            commands::save_tasks,
            commands::load_config,
            commands::save_config,
            commands::load_global_tasks,
            commands::save_global_tasks,
            commands::close_app,
            commands::set_window_rect,
            commands::get_work_area,
        ])
        .setup(move |app| {
            let window = app.get_webview_window("main").unwrap();

            // Use work area height (excludes taskbar) instead of full screen
            let logical_height: u32;
            #[cfg(windows)]
            {
                use windows_sys::Win32::UI::WindowsAndMessaging::{SystemParametersInfoW, SPI_GETWORKAREA};
                use windows_sys::Win32::Foundation::RECT;
                let mut rect: RECT = unsafe { std::mem::zeroed() };
                unsafe {
                    SystemParametersInfoW(
                        SPI_GETWORKAREA,
                        0,
                        &mut rect as *mut _ as *mut _,
                        0,
                    );
                }
                let scale = window.scale_factor().unwrap_or(1.0);
                logical_height = ((rect.bottom - rect.top) as f64 / scale) as u32;
            }
            #[cfg(not(windows))]
            {
                if let Some(monitor) = window.current_monitor().unwrap() {
                    let scale = monitor.scale_factor();
                    logical_height = (monitor.size().height as f64 / scale) as u32;
                } else {
                    logical_height = 1080;
                }
            }

            window.set_size(tauri::LogicalSize::new(4, logical_height)).unwrap();
            window.set_position(tauri::LogicalPosition::new(-7, -1)).unwrap();

            #[cfg(windows)]
            {
                let hwnd = window.hwnd().unwrap().0 as windows_sys::Win32::Foundation::HWND;
                unsafe {
                    use windows_sys::Win32::Graphics::Dwm::{
                        DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE,
                    };
                    // Disable Windows 11 rounded corners
                    let preference: u32 = 1; // DWMWCP_DONOTROUND
                    DwmSetWindowAttribute(
                        hwnd,
                        DWMWA_WINDOW_CORNER_PREFERENCE as u32,
                        &preference as *const _ as *const _,
                        std::mem::size_of::<u32>() as u32,
                    );
                }
            }

            // Register global F2 shortcut
            use tauri_plugin_global_shortcut::GlobalShortcutExt;
            let sc = Shortcut::new(Some(Modifiers::empty()), Code::F2);
            app.global_shortcut().register(sc).ok();

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
