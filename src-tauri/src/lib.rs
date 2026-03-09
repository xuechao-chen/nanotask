mod commands;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            commands::load_tasks,
            commands::save_tasks,
            commands::load_config,
            commands::save_config,
        ])
        .setup(|app| {
            let window = app.get_webview_window("main").unwrap();
            if let Some(monitor) = window.current_monitor().unwrap() {
                let screen_height = monitor.size().height;
                let scale = monitor.scale_factor();
                let logical_height = (screen_height as f64 / scale) as u32;
                window
                    .set_size(tauri::LogicalSize::new(4, logical_height))
                    .unwrap();
                window
                    .set_position(tauri::LogicalPosition::new(0, 0))
                    .unwrap();
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
