//! Plugins that ship inside the exe and are put into the plugins folder by default. Removing one is remembered:
//! it is not put back on the next start, only by the button in the settings.
use std::path::Path;
use tauri::AppHandle;

/// (id, file name in the plugins folder, source). The source is built by scripts/plugins-build.mjs.
const BUNDLED: &[(&str, &str, &str)] = &[("providers", "providers.plugin.js", include_str!("../../plugins/tools/providers.plugin.js"))];
const STATE: &str = "bundled-plugins.json";

#[derive(serde::Serialize)]
pub struct Bundled {
    id: &'static str,
    installed: bool,
}

/// Ids that were put into the folder at least once: a missing file of such a plugin means the user removed it.
fn seen(state: &Path) -> Vec<String> {
    std::fs::read_to_string(state).ok()
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| serde_json::from_value(v["seen"].clone()).ok())
        .unwrap_or_default()
}

fn remember(state: &Path, id: &str) -> std::io::Result<()> {
    let mut ids = seen(state);
    if ids.iter().any(|x| x == id) { return Ok(()); }
    ids.push(id.to_string());
    std::fs::write(state, serde_json::json!({ "seen": ids }).to_string())
}

/// Puts new bundled plugins into `dir` and brings installed ones up to the version of this exe.
fn sync(dir: &Path, state: &Path) {
    let known = seen(state);
    let _ = std::fs::create_dir_all(dir);
    for (id, file, src) in BUNDLED {
        let path = dir.join(file);
        let have = std::fs::read_to_string(&path).ok();
        if have.is_none() && (path.exists() || known.iter().any(|x| x == id)) { continue; }
        if have.as_deref() != Some(*src) && std::fs::write(&path, src).is_err() { continue; }
        let _ = remember(state, id);
    }
}

fn set(dir: &Path, state: &Path, id: &str, install: bool) -> Result<(), String> {
    let (id, file, src) = BUNDLED.iter().find(|b| b.0 == id).ok_or("такого плагина нет в каталоге")?;
    // remembered first: if the write of the state fails, the plugin is not removed only to come back later
    remember(state, id).map_err(|e| e.to_string())?;
    if install {
        std::fs::create_dir_all(dir).and_then(|_| std::fs::write(dir.join(file), src)).map_err(|e| e.to_string())
    } else {
        match std::fs::remove_file(dir.join(file)) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
            _ => Ok(()),
        }
    }
}

pub fn sync_app(app: &AppHandle) {
    if let (Ok(dir), Ok(state)) = (crate::store_path(app, "plugins"), crate::store_path(app, STATE)) { sync(&dir, &state); }
}

#[tauri::command]
pub fn bundled_plugins(app: AppHandle) -> Result<Vec<Bundled>, String> {
    let dir = crate::store_path(&app, "plugins")?;
    Ok(BUNDLED.iter().map(|(id, file, _)| Bundled { id, installed: dir.join(file).is_file() }).collect())
}

#[tauri::command]
pub fn bundled_plugin_set(app: AppHandle, id: String, install: bool) -> Result<(), String> {
    set(&crate::store_path(&app, "plugins")?, &crate::store_path(&app, STATE)?, &id, install)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn installed_by_default_updated_and_not_brought_back_after_removal() {
        let base = std::env::temp_dir().join(format!("miniterm-bundled-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&base).unwrap();
        let (dir, state) = (base.join("plugins"), base.join(STATE));
        let file = dir.join("providers.plugin.js");
        sync(&dir, &state);
        assert!(std::fs::read_to_string(&file).unwrap().contains("providers"));
        std::fs::write(&file, "old version").unwrap();
        sync(&dir, &state);
        assert_ne!(std::fs::read_to_string(&file).unwrap(), "old version");
        set(&dir, &state, "providers", false).unwrap();
        sync(&dir, &state);
        assert!(!file.exists());
        set(&dir, &state, "providers", true).unwrap();
        assert!(file.exists());
        std::fs::remove_file(&file).unwrap(); // deleted by hand: stays deleted too
        sync(&dir, &state);
        assert!(!file.exists());
        assert!(set(&dir, &state, "other", true).is_err());
        std::fs::remove_dir_all(&base).ok();
    }
}
