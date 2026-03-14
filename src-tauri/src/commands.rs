use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Task {
    pub id: String,
    pub slot: String,
    #[serde(rename = "endSlot", default, skip_serializing_if = "Option::is_none")]
    pub end_slot: Option<String>,
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub details: Option<String>,
    pub completed: bool,
    #[serde(rename = "createdAt")]
    pub created_at: String,
    #[serde(rename = "completedAt", default, skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deps: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DayData {
    pub date: String,
    pub tasks: Vec<Task>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AppConfig {
    #[serde(rename = "startHour")]
    pub start_hour: u32,
    #[serde(rename = "endHour")]
    pub end_hour: u32,
    #[serde(rename = "collapseDelay")]
    pub collapse_delay: u32,
    #[serde(rename = "expandWidth")]
    pub expand_width: u32,
    #[serde(rename = "stripColor", default = "default_strip_color")]
    pub strip_color: String,
    #[serde(rename = "stripOpacity", default = "default_strip_opacity")]
    pub strip_opacity: f64,
}

fn default_strip_color() -> String {
    "#3c3c5a".to_string()
}

fn default_strip_opacity() -> f64 {
    0.3
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            start_hour: 8,
            end_hour: 22,
            collapse_delay: 300,
            expand_width: 280,
            strip_color: default_strip_color(),
            strip_opacity: default_strip_opacity(),
        }
    }
}

fn data_dir() -> PathBuf {
    let mut dir = dirs::config_dir().unwrap_or_else(|| PathBuf::from("."));
    dir.push("nanotask");
    dir.push("data");
    fs::create_dir_all(&dir).ok();
    dir
}

fn config_path() -> PathBuf {
    let mut dir = dirs::config_dir().unwrap_or_else(|| PathBuf::from("."));
    dir.push("nanotask");
    fs::create_dir_all(&dir).ok();
    dir.push("config.json");
    dir
}

#[tauri::command]
pub fn load_tasks(date: String) -> Result<DayData, String> {
    let mut path = data_dir();
    path.push(format!("tasks-{}.json", date));

    if path.exists() {
        let content = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        serde_json::from_str(&content).map_err(|e| e.to_string())
    } else {
        Ok(DayData {
            date,
            tasks: Vec::new(),
        })
    }
}

#[tauri::command]
pub fn save_tasks(data: DayData) -> Result<(), String> {
    let mut path = data_dir();
    path.push(format!("tasks-{}.json", data.date));
    let content = serde_json::to_string_pretty(&data).map_err(|e| e.to_string())?;
    fs::write(&path, content).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn load_config() -> Result<AppConfig, String> {
    let path = config_path();
    if path.exists() {
        let content = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        serde_json::from_str(&content).map_err(|e| e.to_string())
    } else {
        let config = AppConfig::default();
        let content = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
        fs::write(&path, content).ok();
        Ok(config)
    }
}

#[tauri::command]
pub fn save_config(config: AppConfig) -> Result<(), String> {
    let path = config_path();
    let content = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    fs::write(&path, content).map_err(|e| e.to_string())
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct GlobalTask {
    pub id: String,
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub details: Option<String>,
    pub completed: bool,
    #[serde(rename = "createdAt")]
    pub created_at: String,
    #[serde(rename = "completedAt", default, skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GlobalTasksData {
    pub tasks: Vec<GlobalTask>,
}

fn global_tasks_path() -> PathBuf {
    let mut dir = data_dir();
    dir.push("global-tasks.json");
    dir
}

#[tauri::command]
pub fn load_global_tasks() -> Result<GlobalTasksData, String> {
    let path = global_tasks_path();
    if path.exists() {
        let content = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        serde_json::from_str(&content).map_err(|e| e.to_string())
    } else {
        Ok(GlobalTasksData { tasks: Vec::new() })
    }
}

#[tauri::command]
pub fn save_global_tasks(data: GlobalTasksData) -> Result<(), String> {
    let path = global_tasks_path();
    let content = serde_json::to_string_pretty(&data).map_err(|e| e.to_string())?;
    fs::write(&path, content).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn close_app(app: tauri::AppHandle) {
    app.exit(0);
}

#[tauri::command]
pub fn set_window_rect(app: tauri::AppHandle, width: f64, height: f64) -> Result<(), String> {
    use tauri::Manager;
    let window = app.get_webview_window("main").ok_or("no main window")?;
    window.set_size(tauri::LogicalSize::new(width, height)).map_err(|e| e.to_string())?;
    // Use negative x to compensate for the invisible DWM border on Windows
    // so the visible content is flush with the left screen edge.
    window.set_position(tauri::LogicalPosition::new(-7.0, -1.0)).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_work_area(app: tauri::AppHandle) -> Result<(u32, u32), String> {
    use tauri::Manager;
    let window = app.get_webview_window("main").ok_or("no main window")?;
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::{SystemParametersInfoW, SPI_GETWORKAREA};
        use windows_sys::Win32::Foundation::RECT;
        let mut rect: RECT = unsafe { std::mem::zeroed() };
        let ok = unsafe {
            SystemParametersInfoW(
                SPI_GETWORKAREA,
                0,
                &mut rect as *mut _ as *mut _,
                0,
            )
        };
        if ok == 0 {
            return Err("SystemParametersInfoW failed".to_string());
        }
        let w = ((rect.right - rect.left) as f64 / scale) as u32;
        let h = ((rect.bottom - rect.top) as f64 / scale) as u32;
        Ok((w, h))
    }
    #[cfg(not(windows))]
    {
        let _ = scale;
        Err("not supported".to_string())
    }
}
