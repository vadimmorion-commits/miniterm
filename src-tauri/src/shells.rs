//! Shells a tab can run besides PowerShell (which stays the default and is started in main.rs): cmd, Git Bash, WSL.
//! The page sends only an id from `shells_list`; the program and its arguments are built here.
use std::path::{Path, PathBuf};

use portable_pty::CommandBuilder;
use windows_sys::Win32::System::Registry::{RegCloseKey, RegEnumKeyExW, RegGetValueW, RegOpenKeyExW, HKEY, HKEY_CURRENT_USER, KEY_READ, RRF_RT_REG_SZ};

#[derive(serde::Serialize, Debug, PartialEq)]
pub struct Shell {
    pub id: String,
    pub name: String,
}

fn wide(s: &str) -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() }

fn reg_string(key: HKEY, sub: &[u16], name: &str) -> Option<String> {
    let name = wide(name);
    let mut buf = [0u16; 512];
    let mut size = std::mem::size_of_val(&buf) as u32;
    let r = unsafe { RegGetValueW(key, sub.as_ptr(), name.as_ptr(), RRF_RT_REG_SZ, std::ptr::null_mut(), buf.as_mut_ptr() as *mut _, &mut size) };
    if r != 0 { return None; }
    let n = (size as usize / 2).min(buf.len());
    let end = buf[..n].iter().position(|&c| c == 0).unwrap_or(n);
    Some(String::from_utf16_lossy(&buf[..end]))
}

/// Installed WSL distributions, read from the registry: running `wsl.exe` on a machine without WSL may ask to install it.
fn wsl_distros() -> Vec<String> {
    let path = wide("SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Lxss");
    let mut key: HKEY = std::ptr::null_mut();
    if unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, path.as_ptr(), 0, KEY_READ, &mut key) } != 0 { return Vec::new(); }
    let mut out = Vec::new();
    for i in 0.. {
        let mut sub = [0u16; 256];
        let mut len = sub.len() as u32;
        let r = unsafe { RegEnumKeyExW(key, i, sub.as_mut_ptr(), &mut len, std::ptr::null(), std::ptr::null_mut(), std::ptr::null_mut(), std::ptr::null_mut()) };
        if r != 0 { break; }
        if let Some(name) = reg_string(key, &sub, "DistributionName") {
            if usable_distro(&name) { out.push(name); }
        }
    }
    unsafe { RegCloseKey(key) };
    out.sort();
    out
}

/// Docker's service distributions are not shells; a name that could read as an option is not passed on.
fn usable_distro(name: &str) -> bool {
    !name.is_empty() && !name.starts_with('-') && !name.to_ascii_lowercase().starts_with("docker-desktop")
        && name.chars().all(|c| c.is_alphanumeric() || "-_. ".contains(c))
}

fn system32(exe: &str) -> PathBuf {
    let root = std::env::var_os("SystemRoot").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("C:\\Windows"));
    root.join("System32").join(exe)
}

fn git_bash() -> Option<PathBuf> {
    [("ProgramFiles", "Git"), ("LOCALAPPDATA", "Programs\\Git"), ("ProgramFiles(x86)", "Git")]
        .iter()
        .filter_map(|(var, dir)| std::env::var_os(var).map(|v| Path::new(&v).join(dir).join("bin").join("bash.exe")))
        .find(|p| p.is_file())
}

fn available() -> Vec<Shell> {
    let mut out = vec![Shell { id: "cmd".into(), name: "cmd".into() }];
    if git_bash().is_some() { out.push(Shell { id: "gitbash".into(), name: "Git Bash".into() }); }
    out.extend(wsl_distros().into_iter().map(|d| Shell { id: format!("wsl:{d}"), name: format!("WSL: {d}") }));
    out
}

#[tauri::command]
pub async fn shells_list() -> Vec<Shell> {
    tauri::async_runtime::spawn_blocking(available).await.unwrap_or_default()
}

/// The command for a shell id, started in `cwd` when that folder exists.
pub fn command(id: &str, cwd: Option<&str>) -> Result<CommandBuilder, String> {
    let dir = cwd.filter(|c| Path::new(c).is_dir());
    let mut cmd = match id {
        "cmd" => CommandBuilder::new(system32("cmd.exe")),
        "gitbash" => {
            let mut c = CommandBuilder::new(git_bash().ok_or("Git Bash не найден")?);
            c.arg("--login");
            c.arg("-i");
            c.env("CHERE_INVOKING", "1"); // a login shell would otherwise jump to the home folder
            c
        }
        _ => {
            let distro = id.strip_prefix("wsl:").filter(|d| wsl_distros().iter().any(|x| x == d)).ok_or("Такой оболочки нет на этом компьютере")?;
            let mut c = CommandBuilder::new(system32("wsl.exe"));
            c.arg("-d");
            c.arg(distro);
            if let Some(d) = dir {
                c.arg("--cd");
                c.arg(d);
            }
            c
        }
    };
    if let Some(d) = dir { cmd.cwd(d); }
    Ok(cmd)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn distro_names_are_filtered() {
        assert!(usable_distro("Ubuntu-22.04"));
        assert!(!usable_distro("docker-desktop-data"));
        assert!(!usable_distro("--exec"));
        assert!(!usable_distro("a\"b"));
    }

    #[test]
    fn unknown_ids_start_nothing() {
        assert!(command("powershell -c calc", None).is_err());
        assert!(command("wsl:no-such-distro", None).is_err());
        assert!(command("cmd", Some("Z:\\no\\such\\folder")).is_ok());
    }
}
