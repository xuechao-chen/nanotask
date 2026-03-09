use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Task {
    pub id: String,
    pub slot: String,
    pub title: String,
    pub completed: bool,
    #[serde(rename = "createdAt")]
    pub created_at: String,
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
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            start_hour: 8,
            end_hour: 22,
            collapse_delay: 300,
            expand_width: 280,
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
