//! Generic commands for plugins that look after programs they installed: what is running (and on which port), ending a
//! process, what build an exe is, and the last successful CI build on GitHub. The GitHub token never leaves Rust.

use std::path::Path;

#[derive(serde::Serialize)]
pub struct Proc {
    pid: u32,
    name: String,
    path: String,
    ports: Vec<u16>,
}

#[derive(serde::Serialize, Default)]
pub struct ExeInfo {
    build_number: Option<String>,
    build_branch: Option<String>,
    revision: Option<String>,
    modified: bool,
}

#[derive(serde::Serialize)]
pub struct CiStatus {
    run_number: u64,
    head_sha: String,
    created_at: String,
    branch_head: String,
}

#[cfg(windows)]
mod win {
    use super::Proc;
    use std::collections::HashMap;
    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::Storage::FileSystem::{GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
    use windows_sys::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, TerminateProcess, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_TERMINATE};

    #[link(name = "iphlpapi")]
    extern "system" {
        fn GetExtendedTcpTable(table: *mut u8, size: *mut u32, order: i32, family: u32, class: i32, reserved: u32) -> u32;
    }

    fn wide(s: &str) -> Vec<u16> { s.encode_utf16().chain(Some(0)).collect() }
    fn from_wide(w: &[u16]) -> String { String::from_utf16_lossy(&w[..w.iter().position(|&c| c == 0).unwrap_or(w.len())]) }

    fn image_path(h: HANDLE) -> Option<String> {
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        (unsafe { QueryFullProcessImageNameW(h, 0, buf.as_mut_ptr(), &mut len) } != 0).then(|| String::from_utf16_lossy(&buf[..len as usize]))
    }

    /// pid -> listening TCP ports (IPv4 and IPv6)
    fn listening() -> HashMap<u32, Vec<u16>> {
        let mut out: HashMap<u32, Vec<u16>> = HashMap::new();
        // (address family, row size, offset of the local port, offset of the owning pid)
        for (family, row, port_at, pid_at) in [(2u32, 24usize, 8usize, 20usize), (23, 56, 20, 52)] {
            let mut size = 0u32;
            unsafe { GetExtendedTcpTable(std::ptr::null_mut(), &mut size, 0, family, 3 /* owner pid, listeners */, 0) };
            let mut buf = vec![0u8; size as usize + 4096];
            size = buf.len() as u32;
            if unsafe { GetExtendedTcpTable(buf.as_mut_ptr(), &mut size, 0, family, 3, 0) } != 0 { continue; }
            let n = u32::from_le_bytes([buf[0], buf[1], buf[2], buf[3]]) as usize;
            for r in buf[4..].chunks_exact(row).take(n) {
                let port = u16::from_be_bytes([r[port_at], r[port_at + 1]]);
                let pid = u32::from_le_bytes([r[pid_at], r[pid_at + 1], r[pid_at + 2], r[pid_at + 3]]);
                let v = out.entry(pid).or_default();
                if !v.contains(&port) { v.push(port); }
            }
        }
        out
    }

    pub fn list(names: &[String]) -> Result<Vec<Proc>, String> {
        let snap = unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) };
        if snap == INVALID_HANDLE_VALUE { return Err("не удалось получить список процессов".into()); }
        let ports = listening();
        let mut out = Vec::new();
        let mut e: PROCESSENTRY32W = unsafe { std::mem::zeroed() };
        e.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut more = unsafe { Process32FirstW(snap, &mut e) } != 0;
        while more {
            let name = from_wide(&e.szExeFile);
            if names.iter().any(|n| n.eq_ignore_ascii_case(&name)) {
                let h = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, e.th32ProcessID) };
                let path = if h.is_null() { String::new() } else { let p = image_path(h).unwrap_or_default(); unsafe { CloseHandle(h) }; p };
                out.push(Proc { pid: e.th32ProcessID, name, path, ports: ports.get(&e.th32ProcessID).cloned().unwrap_or_default() });
            }
            more = unsafe { Process32NextW(snap, &mut e) } != 0;
        }
        unsafe { CloseHandle(snap) };
        Ok(out)
    }

    /// Ends the process only if it is still the program at `path` (a pid can be reused).
    pub fn kill(pid: u32, path: &str) -> Result<(), String> {
        let h = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_TERMINATE, 0, pid) };
        if h.is_null() { return Err("не удалось открыть процесс (уже завершён или запущен от администратора)".into()); }
        let r = match image_path(h) {
            Some(p) if p.to_lowercase() == path.to_lowercase() => {
                if unsafe { TerminateProcess(h, 1) } != 0 { Ok(()) } else { Err("Windows не дала завершить процесс".to_string()) }
            }
            _ => Err("это уже другой процесс, ничего не завершено".to_string()),
        };
        unsafe { CloseHandle(h) };
        r
    }

    /// BuildNumber / BuildBranch of the version resource (Delphi builds).
    pub fn version_strings(path: &str, keys: &[&str]) -> Vec<Option<String>> {
        let none = || keys.iter().map(|_| None).collect();
        let w = wide(path);
        let size = unsafe { GetFileVersionInfoSizeW(w.as_ptr(), std::ptr::null_mut()) };
        if size == 0 { return none(); }
        let mut data = vec![0u8; size as usize];
        if unsafe { GetFileVersionInfoW(w.as_ptr(), 0, size, data.as_mut_ptr().cast()) } == 0 { return none(); }
        let query = |sub: &str| -> Option<(*const u16, u32)> {
            let (s, mut p, mut len) = (wide(sub), std::ptr::null_mut(), 0u32);
            let ok = unsafe { VerQueryValueW(data.as_ptr().cast(), s.as_ptr(), &mut p, &mut len) } != 0;
            (ok && !p.is_null() && len > 0).then_some((p as *const u16, len))
        };
        let mut langs = Vec::new();
        if let Some((p, len)) = query("\\VarFileInfo\\Translation") {
            for i in 0..(len as usize / 4) {
                let (lang, cp) = unsafe { (*p.add(i * 2), *p.add(i * 2 + 1)) };
                langs.push(format!("{lang:04x}{cp:04x}"));
            }
        }
        keys.iter()
            .map(|k| langs.iter().find_map(|l| {
                let (p, len) = query(&format!("\\StringFileInfo\\{l}\\{k}"))?;
                let v = from_wide(unsafe { std::slice::from_raw_parts(p, len as usize) }).trim().to_string();
                (!v.is_empty()).then_some(v)
            }))
            .collect()
    }
}

/// `vcs.revision=<40 hex>` written by the Go toolchain into the exe.
fn go_revision(data: &[u8]) -> Option<String> {
    const KEY: &[u8] = b"vcs.revision=";
    let mut from = 0;
    while let Some(i) = data[from..].windows(KEY.len()).position(|w| w == KEY) {
        let at = from + i + KEY.len();
        if let Some(h) = data.get(at..at + 40) {
            if h.iter().all(u8::is_ascii_hexdigit) { return Some(String::from_utf8_lossy(h).to_lowercase()); }
        }
        from = at;
    }
    None
}

fn exe_info_blocking(path: &str) -> Result<ExeInfo, String> {
    if !Path::new(path).is_file() { return Err(format!("файл не найден: {path}")); }
    let mut info = ExeInfo::default();
    #[cfg(windows)]
    {
        let mut v = win::version_strings(path, &["BuildNumber", "BuildBranch"]);
        info.build_branch = v.pop().flatten();
        info.build_number = v.pop().flatten();
    }
    if info.build_number.is_none() {
        let data = std::fs::read(path).map_err(|e| format!("не удалось открыть файл: {e}"))?;
        info.revision = go_revision(&data);
        info.modified = data.windows(17).any(|w| w == b"vcs.modified=true");
    }
    Ok(info)
}

/// The token of `user` from the Git credential manager; it is used for one request series and never returned, stored or logged.
fn github_token(user: &str) -> Result<String, String> {
    use std::io::{Read, Write};
    use std::process::{Command, Stdio};
    let mut c = Command::new("git");
    c.args(["-c", "credential.helper=", "-c", "credential.helper=manager", "credential", "fill"])
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GCM_INTERACTIVE", "never")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let mut child = c.spawn().map_err(|_| "Git не установлен или не найден в PATH".to_string())?;
    let who = if user.is_empty() { String::new() } else { format!("username={user}\n") };
    child.stdin.take().ok_or("нет ввода git")?.write_all(format!("protocol=https\nhost=github.com\n{who}\n").as_bytes()).map_err(|e| e.to_string())?;
    let start = std::time::Instant::now();
    while child.try_wait().map_err(|e| e.to_string())?.is_none() {
        if start.elapsed().as_secs() >= 15 {
            let _ = child.kill();
            return Err("git не ответил за 15 секунд".into());
        }
        std::thread::sleep(std::time::Duration::from_millis(50));
    }
    let mut out = String::new();
    child.stdout.take().ok_or("нет вывода git")?.read_to_string(&mut out).map_err(|e| e.to_string())?;
    out.lines()
        .find_map(|l| l.strip_prefix("password="))
        .map(str::to_string)
        .ok_or_else(|| "в диспетчере учётных данных Windows нет входа GitHub для этого аккаунта".to_string())
}

fn plain(s: &str, extra: &str) -> bool {
    !s.is_empty() && s.len() < 200 && !s.contains("..") && s.chars().all(|c| c.is_ascii_alphanumeric() || extra.contains(c))
}

fn ci_status_blocking(repo: &str, workflow: &str, branch: &str, user: &str) -> Result<CiStatus, String> {
    let repo_ok = repo.split('/').count() == 2 && repo.split('/').all(|p| plain(p, "-_."));
    if !repo_ok || !plain(workflow, "-_.") || !plain(branch, "-_./") || !(user.is_empty() || plain(user, "-_.@")) {
        return Err("неверные параметры проверки (репозиторий, ветка или аккаунт)".into());
    }
    let token = github_token(user)?;
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .http_status_as_error(false)
        .timeout_global(Some(std::time::Duration::from_secs(20)))
        .build()
        .into();
    let get = |url: String| -> Result<serde_json::Value, String> {
        let mut r = agent.get(&url)
            .header("User-Agent", "MiniTerm")
            .header("Accept", "application/vnd.github+json")
            .header("Authorization", &format!("Bearer {token}"))
            .call()
            .map_err(|e| format!("нет связи с GitHub: {e}"))?;
        let status = r.status().as_u16();
        if status == 404 { return Err("GitHub: нет доступа к репозиторию у этого аккаунта или нет такой ветки (404)".into()); }
        if status != 200 { return Err(format!("GitHub ответил {status}")); }
        let text = r.body_mut().read_to_string().map_err(|e| e.to_string())?;
        serde_json::from_str(&text).map_err(|e| e.to_string())
    };
    let base = format!("https://api.github.com/repos/{repo}");
    let runs = get(format!("{base}/actions/workflows/{workflow}/runs?branch={}&status=success&per_page=1", branch.replace('/', "%2F")))?;
    let run = runs["workflow_runs"].get(0).ok_or("на этой ветке нет успешных сборок")?;
    let head = get(format!("{base}/commits/{branch}"))?;
    Ok(CiStatus {
        run_number: run["run_number"].as_u64().unwrap_or(0),
        head_sha: run["head_sha"].as_str().unwrap_or("").to_string(),
        created_at: run["created_at"].as_str().unwrap_or("").to_string(),
        branch_head: head["sha"].as_str().unwrap_or("").to_string(),
    })
}

#[tauri::command]
pub async fn proc_list(names: Vec<String>) -> Result<Vec<Proc>, String> {
    #[cfg(windows)]
    { tauri::async_runtime::spawn_blocking(move || win::list(&names)).await.map_err(|e| e.to_string())? }
    #[cfg(not(windows))]
    { let _ = names; Err("только Windows".into()) }
}

#[tauri::command]
pub fn proc_kill(pid: u32, path: String) -> Result<(), String> {
    #[cfg(windows)]
    { win::kill(pid, &path) }
    #[cfg(not(windows))]
    { let _ = (pid, path); Err("только Windows".into()) }
}

#[derive(serde::Serialize)]
pub struct CiRun {
    name: String,
    /// `queued`, `in_progress`, `completed`, …
    status: String,
    /// `success`, `failure`, … once completed.
    conclusion: String,
    url: String,
}

/// The GitHub Actions runs of one commit (the newest run of every workflow). Read only.
fn ci_commit_blocking(repo: &str, sha: &str, user: &str) -> Result<Vec<CiRun>, String> {
    let repo_ok = repo.split('/').count() == 2 && repo.split('/').all(|p| plain(p, "-_."));
    if !repo_ok || !plain(sha, "") || !(user.is_empty() || plain(user, "-_.@")) {
        return Err("неверные параметры проверки (репозиторий, ветка или аккаунт)".into());
    }
    let token = github_token(user)?;
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .http_status_as_error(false)
        .timeout_global(Some(std::time::Duration::from_secs(20)))
        .build()
        .into();
    let mut r = agent.get(&format!("https://api.github.com/repos/{repo}/actions/runs?head_sha={sha}&per_page=50"))
        .header("User-Agent", "MiniTerm")
        .header("Accept", "application/vnd.github+json")
        .header("Authorization", &format!("Bearer {token}"))
        .call()
        .map_err(|e| format!("нет связи с GitHub: {e}"))?;
    let status = r.status().as_u16();
    if status == 404 { return Err("GitHub: нет доступа к репозиторию у этого аккаунта или нет такой ветки (404)".into()); }
    if status != 200 { return Err(format!("GitHub ответил {status}")); }
    let text = r.body_mut().read_to_string().map_err(|e| e.to_string())?;
    let v: serde_json::Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let mut seen = std::collections::HashSet::new();
    let s = |x: &serde_json::Value| x.as_str().unwrap_or("").to_string();
    Ok(v["workflow_runs"].as_array().map(|a| a.as_slice()).unwrap_or(&[]).iter() // newest first
        .filter(|x| seen.insert(x["workflow_id"].as_u64().unwrap_or(0)))
        .map(|x| CiRun { name: s(&x["name"]), status: s(&x["status"]), conclusion: s(&x["conclusion"]), url: s(&x["html_url"]) })
        .collect())
}

#[tauri::command]
pub async fn ci_commit(repo: String, sha: String, user: String) -> Result<Vec<CiRun>, String> {
    tauri::async_runtime::spawn_blocking(move || ci_commit_blocking(&repo, &sha, &user)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn exe_info(path: String) -> Result<ExeInfo, String> {
    tauri::async_runtime::spawn_blocking(move || exe_info_blocking(&path)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn ci_status(repo: String, workflow: String, branch: String, user: String) -> Result<CiStatus, String> {
    tauri::async_runtime::spawn_blocking(move || ci_status_blocking(&repo, &workflow, &branch, &user)).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn go_revision_is_found_after_a_false_match() {
        let sha = "3fc1b47b".repeat(5);
        let data = format!("..vcs.revision=%s\0build\tvcs.revision={sha}\n");
        assert_eq!(go_revision(data.as_bytes()), Some(sha));
        assert_eq!(go_revision(b"vcs.revision=short"), None);
    }

    #[cfg(windows)]
    #[test]
    fn own_listening_port_and_path_are_reported() {
        let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = l.local_addr().unwrap().port();
        let me = std::env::current_exe().unwrap();
        let name = me.file_name().unwrap().to_string_lossy().into_owned();
        let list = win::list(&[name]).unwrap();
        let p = list.iter().find(|p| p.pid == std::process::id()).unwrap();
        assert!(p.ports.contains(&port));
        assert_eq!(p.path.to_lowercase(), me.to_string_lossy().to_lowercase());
        assert!(win::kill(std::process::id(), "C:\\other.exe").is_err()); // a different path is never ended
    }

    /// Against the real installation and GitHub (read only): `MT_SVC_LIVE=<exe>;<exe>` cargo test svc_live -- --ignored --nocapture
    #[test]
    #[ignore = "asks GitHub with the account from the credential manager: MT_CI_REPO, MT_CI_SHA, MT_CI_USER"]
    fn ci_commit_live() {
        let env = |k: &str| std::env::var(k).unwrap_or_default();
        match ci_commit_blocking(&env("MT_CI_REPO"), &env("MT_CI_SHA"), &env("MT_CI_USER")) {
            Ok(runs) => for r in runs { println!("{} {} {}", r.name, r.status, r.conclusion); },
            Err(e) => println!("error: {e}"),
        }
    }

    #[test]
    #[ignore]
    fn svc_live() {
        for f in std::env::var("MT_SVC_LIVE").unwrap().split(';') {
            let i = exe_info_blocking(f).unwrap();
            println!("{f}: number {:?} branch {:?} revision {:?} modified {}", i.build_number, i.build_branch, i.revision, i.modified);
        }
        for repo in ["MT_SVC_REPO1", "MT_SVC_REPO2"].iter().filter_map(|v| std::env::var(v).ok()) {
            match ci_status_blocking(&repo, "ci.yml", &std::env::var("MT_SVC_BRANCH").unwrap(), &std::env::var("MT_SVC_USER").unwrap()) {
                Ok(s) => println!("{repo}: run {} {} {} head {}", s.run_number, s.head_sha, s.created_at, s.branch_head),
                Err(e) => println!("{repo}: {e}"),
            }
        }
        for p in win::list(&["FrontKeeper.exe".into(), "FrontServer.exe".into()]).unwrap() {
            println!("pid {} {} ports {:?}", p.pid, p.path, p.ports);
        }
    }
}
