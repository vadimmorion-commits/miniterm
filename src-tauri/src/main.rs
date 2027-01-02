#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;
mod local_stt;
mod admin;
mod bundled;
mod git;
mod shells;
mod keys;
mod layout;
mod svc;
use portable_pty::{native_pty_system, Child, ChildKiller, CommandBuilder, MasterPty, PtySize};
use std::{
    collections::HashMap,
    io::{Read, Write},
    sync::{
        mpsc::{channel, Receiver, Sender},
        Mutex,
    },
};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State};

/// Everything that touches a pseudo-console (write, resize, kill, close) runs on ONE dedicated thread per pane.
/// The UI thread only sends a message: if ConPTY/OpenConsole stalls, the window stays responsive.
enum Msg {
    Data(Vec<u8>),
    Resize(u16, u16),
    Kill,
}

struct Pty {
    tx: Sender<Msg>,
    gen: u64,
}

static PTY_GEN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);

#[derive(Default)]
struct Ptys(Mutex<HashMap<u32, Pty>>);

// ---------------- hang diagnostics (hang.log in the data folder) ----------------
// A watchdog checks that the UI thread answers and that the page's JS beats; slow commands and
// whatever was in flight during a stall are written down, so a freeze can be explained afterwards.
static WAITED: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
static HANG_LOG: std::sync::OnceLock<std::path::PathBuf> = std::sync::OnceLock::new();
static JS_BEAT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
static INFLIGHT: Mutex<Vec<(u64, &'static str, std::time::Instant)>> = Mutex::new(Vec::new());
static NEXT_TRACK: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);

fn epoch_ms() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// Update log (`update.log` next to hang.log): every step of check/download/swap/helper, for diagnosing failed updates.
fn ulog_path() -> Option<std::path::PathBuf> {
    HANG_LOG.get().map(|p| p.with_file_name("update.log"))
}
fn ulog(msg: &str) {
    use std::io::Write;
    let Some(p) = ulog_path() else { return };
    if std::fs::metadata(&p).map(|m| m.len() > 500_000).unwrap_or(false) {
        let _ = std::fs::rename(&p, p.with_file_name("update.old.log"));
    }
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let (d, s) = (secs / 86400, secs % 86400);
    let line = format!("[day {} {:02}:{:02}:{:02} UTC] pid {} {}\n", d, s / 3600, s / 60 % 60, s % 60, std::process::id(), msg);
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&p) {
        let _ = f.write_all(line.as_bytes());
    }
}

/// hang.log lines go through a channel to one writer thread: the callers (the page's js_beat, every tracked command) never wait for the disk.
fn hlog(msg: &str) {
    static TX: std::sync::OnceLock<std::sync::mpsc::Sender<String>> = std::sync::OnceLock::new();
    let Some(p) = HANG_LOG.get() else { return };
    let ms = epoch_ms();
    let s = ms / 1000 % 86400;
    let line = format!("{:02}:{:02}:{:02}.{:03} UTC {}\n", s / 3600, s / 60 % 60, s % 60, ms % 1000, msg);
    let tx = TX.get_or_init(|| {
        let (tx, rx) = std::sync::mpsc::channel::<String>();
        let p = p.clone();
        std::thread::spawn(move || {
            use std::io::Write;
            for line in rx {
                if std::fs::metadata(&p).map(|m| m.len() > 2_000_000).unwrap_or(false) {
                    let _ = std::fs::rename(&p, p.with_file_name("hang.old.log"));
                }
                if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&p) {
                    let _ = f.write_all(line.as_bytes());
                }
            }
        });
        tx
    });
    let _ = tx.send(line);
}

/// Marks a command as running; logs it if it took long. Dropped at the end of the command.
struct Track(u64, &'static str, std::time::Instant);
fn track(name: &'static str) -> Track {
    let id = NEXT_TRACK.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let t = std::time::Instant::now();
    if let Ok(mut v) = INFLIGHT.lock() { v.push((id, name, t)); }
    Track(id, name, t)
}
impl Drop for Track {
    fn drop(&mut self) {
        if let Ok(mut v) = INFLIGHT.lock() { v.retain(|x| x.0 != self.0); }
        let el = self.2.elapsed();
        if el.as_millis() > 250 { hlog(&format!("slow command {} took {} ms", self.1, el.as_millis())); }
    }
}

fn inflight_desc() -> String {
    match INFLIGHT.lock() {
        Ok(v) if !v.is_empty() => v.iter().map(|x| format!("{}({}ms)", x.1, x.2.elapsed().as_millis())).collect::<Vec<_>>().join(", "),
        _ => "none".into(),
    }
}

fn start_watchdog(app: AppHandle) {
    use std::sync::{atomic::{AtomicBool, Ordering}, Arc};
    std::thread::spawn(move || {
        hlog(&format!("--- start pid {} v{} ---", std::process::id(), env!("CARGO_PKG_VERSION")));
        let mut last_ok = std::time::Instant::now();
        let mut js_silent = false;
        let mut last_alive = std::time::Instant::now();
        loop {
            std::thread::sleep(std::time::Duration::from_millis(1000));
            let flag = Arc::new(AtomicBool::new(false));
            let f2 = flag.clone();
            let _ = app.run_on_main_thread(move || f2.store(true, Ordering::SeqCst));
            let sent = std::time::Instant::now();
            while !flag.load(Ordering::SeqCst) && sent.elapsed().as_millis() < 3000 {
                std::thread::sleep(std::time::Duration::from_millis(50));
            }
            if flag.load(Ordering::SeqCst) {
                last_ok = std::time::Instant::now();
            } else {
                hlog(&format!("UI THREAD NOT ANSWERING (>3 s). in flight: {}", inflight_desc()));
                // keep waiting and report every 5 s until it answers again
                let mut n = 0;
                while !flag.load(Ordering::SeqCst) {
                    std::thread::sleep(std::time::Duration::from_millis(250));
                    n += 1;
                    if n % 20 == 0 { hlog(&format!("UI thread still blocked for {} s. in flight: {}", last_ok.elapsed().as_secs(), inflight_desc())); }
                }
                hlog(&format!("UI thread recovered after {} ms stall", last_ok.elapsed().as_millis()));
                last_ok = std::time::Instant::now();
            }
            let beat = JS_BEAT.load(Ordering::Relaxed);
            if beat > 0 {
                let age = epoch_ms().saturating_sub(beat);
                if age > 6000 && !js_silent { hlog(&format!("PAGE (JS) SILENT for {} s while the UI thread answers. in flight: {}", age / 1000, inflight_desc())); js_silent = true; }
                if age <= 6000 && js_silent { hlog("page (JS) is beating again"); js_silent = false; }
            }
            if last_alive.elapsed().as_secs() >= 60 {
                hlog(&format!("alive; ptys {}", app.state::<Ptys>().0.try_lock().map(|m| m.len() as i64).unwrap_or(-1)));
                last_alive = std::time::Instant::now();
            }
        }
    });
}

#[tauri::command]
fn js_beat(note: Option<String>) {
    if let Some(n) = note { hlog(&format!("page: {}", n)); }
    JS_BEAT.store(epoch_ms(), std::sync::atomic::Ordering::Relaxed);
}

fn pty_thread(
    id: u32,
    rx: Receiver<Msg>,
    master: Box<dyn MasterPty + Send>,
    mut writer: Box<dyn Write + Send>,
    mut killer: Box<dyn ChildKiller + Send + Sync>,
) {
    for msg in rx {
        let t = std::time::Instant::now();
        let what = match msg {
            Msg::Data(d) => {
                let _ = writer.write_all(&d);
                let _ = writer.flush();
                "write"
            }
            Msg::Resize(cols, rows) => {
                let _ = master.resize(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 });
                "resize"
            }
            Msg::Kill => break,
        };
        if t.elapsed().as_millis() > 300 { hlog(&format!("pty {id}: {what} took {} ms", t.elapsed().as_millis())); }
    }
    let t = std::time::Instant::now();
    let _ = killer.kill();
    drop(writer);
    drop(master); // ClosePseudoConsole may block: that is why this happens here and not on the UI thread
    hlog(&format!("pty {id}: closed in {} ms", t.elapsed().as_millis()));
}


/// PowerShell init: every accepted command line is appended (time, folder, text) to our own history log.
const HISTORY_INIT_PS: &str = r#"try { $__old = (Get-PSReadLineOption).AddToHistoryHandler; Set-PSReadLineOption -AddToHistoryHandler ({ param($l) $r = if ($__old) { $__old.Invoke($l) } else { $true }; try { if ($l.Trim() -and (($r -is [bool] -and $r) -or "$r" -eq 'MemoryAndFile')) { $o = [pscustomobject]@{ t = (Get-Date).ToString('s'); d = (Get-Location).Path; c = $l } | ConvertTo-Json -Compress; [System.IO.File]::AppendAllText($env:MINITERM_HISTORY_LOG, $o + "`n", (New-Object System.Text.UTF8Encoding $false)) } } catch {}; $r }.GetNewClosure()) } catch {}"#;

fn b64(bytes: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::new();
    for c in bytes.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        out.push(T[(n >> 18 & 63) as usize] as char);
        out.push(T[(n >> 12 & 63) as usize] as char);
        out.push(if c.len() > 1 { T[(n >> 6 & 63) as usize] as char } else { '=' });
        out.push(if c.len() > 2 { T[(n & 63) as usize] as char } else { '=' });
    }
    out
}

/// PowerShell init: before every prompt, re-apply the PSReadLine colours when the theme file (MINITERM_PS_COLORS) has changed,
/// so the syntax colours follow the MiniTerm theme in every open tab without touching $PROFILE.
const COLORS_INIT_PS: &str = r#"
try { $global:__mtT = [datetime]::MinValue; $global:__mtP = $function:prompt; function global:prompt { try { $f = $env:MINITERM_PS_COLORS; if ($f -and (Test-Path -LiteralPath $f)) { $t = (Get-Item -LiteralPath $f).LastWriteTimeUtc; if ($t -ne $global:__mtT) { $global:__mtT = $t; . $f } } } catch {}; if ($global:__mtP) { & $global:__mtP } else { "PS $($executionContext.SessionState.Path.CurrentLocation)> " } } } catch {}"#;

fn history_init_arg() -> String {
    let init = format!("{HISTORY_INIT_PS}{COLORS_INIT_PS}");
    let utf16: Vec<u8> = init.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
    b64(&utf16)
}

fn spawn_shell(
    pair: &portable_pty::PtyPair,
    cwd: &Option<String>,
    hist_log: &Option<String>,
    env: &[(String, String)],
    shell: &Option<String>,
) -> Result<Box<dyn Child + Send + Sync>, String> {
    if let Some(id) = shell {
        // another shell: no PowerShell init (history log, theme colours) and no fallback to a different program
        let mut cmd = shells::command(id, cwd.as_deref())?;
        shell_env(&mut cmd, env);
        return pair.slave.spawn_command(cmd).map_err(|e| e.to_string());
    }
    let mut last = String::new();
    for exe in ["pwsh.exe", "powershell.exe"] {
        let mut cmd = CommandBuilder::new(exe);
        cmd.arg("-NoLogo");
        if let Some(p) = hist_log {
            cmd.env("MINITERM_HISTORY_LOG", p);
            cmd.env("MINITERM_PS_COLORS", std::path::Path::new(p).with_file_name("pscolors.ps1"));
            cmd.arg("-NoExit");
            cmd.arg("-EncodedCommand");
            cmd.arg(history_init_arg());
        }
        if let Some(c) = cwd {
            if std::path::Path::new(c).is_dir() {
                cmd.cwd(c);
            }
        }
        shell_env(&mut cmd, env);
        match pair.slave.spawn_command(cmd) {
            Ok(c) => return Ok(c),
            Err(e) => last = e.to_string(),
        }
    }
    Err(last)
}

fn shell_env(cmd: &mut CommandBuilder, env: &[(String, String)]) {
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");
    for (k, v) in env {
        cmd.env(k, v);
    }
    // the parent's environment must not turn colours off for the shell and the agents inside it
    cmd.env_remove("NO_COLOR");
    cmd.env_remove("FORCE_COLOR");
}

#[tauri::command]
async fn pty_spawn(app: AppHandle, id: u32, cwd: Option<String>, cols: u16, rows: u16, env_keys: Option<Vec<keys::EnvKey>>, shell: Option<String>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || pty_spawn_blocking(app, id, cwd, cols, rows, env_keys.unwrap_or_default(), shell))
        .await
        .map_err(|e| e.to_string())?
}

fn pty_spawn_blocking(app: AppHandle, id: u32, cwd: Option<String>, cols: u16, rows: u16, env_keys: Vec<keys::EnvKey>, shell: Option<String>) -> Result<(), String> {
    let _t = track("pty_spawn");
    hlog(&format!("pty {id}: spawn {cols}x{rows} cwd={} shell={}", cwd.as_deref().unwrap_or("-"), shell.as_deref().unwrap_or("powershell")));
    let pair = native_pty_system()
        .openpty(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 })
        .map_err(|e| e.to_string())?;
    let hist_log = store_path(&app, "history.log").ok().map(|p| p.to_string_lossy().into_owned());
    let env = keys::env_pairs(&env_keys)?; // secrets are read here; they are never logged
    let mut child = spawn_shell(&pair, &cwd, &hist_log, &env, &shell)?;
    let killer = child.clone_killer();
    let gen = PTY_GEN.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    // the exit event is sent once per shell (reader EOF or process end, whichever comes first) and only while this shell is still the registered one
    let exit_sent = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let notify_exit = {
        let app = app.clone();
        let ev = format!("pty-exit-{id}");
        let sent = exit_sent.clone();
        move |why: String| {
            let st: State<Ptys> = app.state();
            let current = st.0.lock().map(|m| m.get(&id).map(|p| p.gen == gen).unwrap_or(false)).unwrap_or(false);
            if current && !sent.swap(true, std::sync::atomic::Ordering::SeqCst) {
                hlog(&format!("pty {id}: shell ended ({why})"));
                let _ = app.emit(&ev, ());
            }
        }
    };
    let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;

    let ev_data = format!("pty-data-{id}");
    let app_r = app.clone();
    let notify_r = notify_exit.clone();
    std::thread::spawn(move || {
        let mut buf = [0u8; 16384];
        let mut pending: Vec<u8> = Vec::new();
        loop {
            let n = match reader.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(n) => n,
            };
            pending.extend_from_slice(&buf[..n]);
            let valid = match std::str::from_utf8(&pending) {
                Ok(_) => pending.len(),
                Err(e) => e.valid_up_to(),
            };
            let incomplete_tail = std::str::from_utf8(&pending)
                .err()
                .map(|e| e.error_len().is_none())
                .unwrap_or(false);
            let emit_len = if incomplete_tail || valid == pending.len() {
                valid
            } else {
                pending.len() // invalid bytes in the middle: emit lossy
            };
            if emit_len > 0 {
                let s = String::from_utf8_lossy(&pending[..emit_len]).into_owned();
                let _ = app_r.emit(&ev_data, s);
                pending.drain(..emit_len);
            }
        }
        notify_r("output closed".into());
    });
    // ConPTY keeps the output pipe open when the shell is killed from outside (e.g. the Store updating PowerShell): watch the process itself
    std::thread::spawn(move || {
        let why = match child.wait() { Ok(st) => format!("process exit code {}", st.exit_code()), Err(e) => format!("wait failed: {e}") };
        notify_exit(why);
    });

    let (tx, rx) = channel::<Msg>();
    let master = pair.master;
    std::thread::spawn(move || pty_thread(id, rx, master, writer, killer));
    let state: State<Ptys> = app.state();
    state.0.lock().unwrap().insert(id, Pty { tx, gen });
    Ok(())
}

#[tauri::command]
fn pty_write(state: State<Ptys>, id: u32, data: String) {
    let _t = track("pty_write");
    if let Some(p) = state.0.lock().unwrap().get(&id) {
        let _ = p.tx.send(Msg::Data(data.into_bytes()));
    }
}

#[tauri::command]
fn pty_resize(state: State<Ptys>, id: u32, cols: u16, rows: u16) {
    let _t = track("pty_resize");
    if let Some(p) = state.0.lock().unwrap().get(&id) {
        let _ = p.tx.send(Msg::Resize(cols, rows));
    }
}

#[tauri::command]
fn pty_kill(state: State<Ptys>, id: u32) {
    let _t = track("pty_kill");
    if let Some(p) = state.0.lock().unwrap().remove(&id) {
        let _ = p.tx.send(Msg::Kill);
    }
}

#[derive(serde::Serialize)]
struct HistItem {
    cmd: String,
    t: Option<String>,
    d: Option<String>,
}

/// PSReadLine history, newest first, de-duplicated; commands run since the history log exists carry time and folder.
#[tauri::command]
fn read_history(app: AppHandle) -> Vec<HistItem> {
    let _t = track("read_history");
    let Ok(appdata) = std::env::var("APPDATA") else { return vec![] };
    let path = std::path::Path::new(&appdata)
        .join("Microsoft/Windows/PowerShell/PSReadLine/ConsoleHost_history.txt");
    let Ok(text) = std::fs::read_to_string(path) else { return vec![] };
    // our own log grows for ever and is read whole on every Ctrl+R: past 2 MB the old part is set aside
    if let Ok(lp) = store_path(&app, "history.log") {
        if std::fs::metadata(&lp).map(|m| m.len() > 2_000_000).unwrap_or(false) {
            let _ = std::fs::rename(&lp, lp.with_file_name("history.old.log"));
        }
    }
    let mut meta: HashMap<String, (String, String)> = HashMap::new();
    if let Ok(lp) = store_path(&app, "history.log") {
        if let Ok(log) = std::fs::read_to_string(lp) {
            for line in log.lines() {
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(line) {
                    if let (Some(c), Some(t), Some(d)) = (v["c"].as_str(), v["t"].as_str(), v["d"].as_str()) {
                        meta.insert(c.trim().to_string(), (t.to_string(), d.to_string()));
                    }
                }
            }
        }
    }
    let mut seen = std::collections::HashSet::new();
    let mut out = Vec::new();
    for line in text.lines().rev() {
        let l = line.trim();
        if l.is_empty() || !seen.insert(l.to_string()) {
            continue;
        }
        let m = meta.get(l);
        out.push(HistItem { cmd: l.to_string(), t: m.map(|x| x.0.clone()), d: m.map(|x| x.1.clone()) });
        if out.len() >= 5000 {
            break;
        }
    }
    out
}

#[derive(serde::Serialize)]
struct Entry {
    name: String,
    dir: bool,
}

/// Runs on a worker thread: a big folder, a 50 MB file or a slow disk no longer freezes the whole window (every caller already awaits and drops stale answers).
#[tauri::command]
async fn list_dir(path: String) -> Result<Vec<Entry>, String> {
    tauri::async_runtime::spawn_blocking(move || list_dir_blocking(path)).await.map_err(|e| e.to_string())?
}
fn list_dir_blocking(path: String) -> Result<Vec<Entry>, String> {
    let _t = track("list_dir");
    let mut out: Vec<Entry> = std::fs::read_dir(&path)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .map(|e| Entry {
            name: e.file_name().to_string_lossy().into_owned(),
            // a junction / folder symlink is a folder for the user (file_type() does not follow links)
            dir: e.file_type().map(|t| t.is_dir() || (t.is_symlink() && std::fs::metadata(e.path()).map(|m| m.is_dir()).unwrap_or(false))).unwrap_or(false),
        })
        .collect();
    out.sort_by(|a, b| b.dir.cmp(&a.dir).then(a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    Ok(out)
}

// ---------------- file explorer (table mode): listing with metadata, copy / move / delete / rename ----------------
#[derive(serde::Serialize)]
struct EntryMeta {
    name: String,
    dir: bool,
    size: u64,
    created: i64,
    modified: i64,
    hidden: bool,
}

fn ms(t: std::io::Result<std::time::SystemTime>) -> i64 {
    t.ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64).unwrap_or(0)
}

/// Runs on a worker thread: a big folder, a 50 MB file or a slow disk no longer freezes the whole window (every caller already awaits and drops stale answers).
#[tauri::command]
async fn list_dir_meta(path: String) -> Result<Vec<EntryMeta>, String> {
    tauri::async_runtime::spawn_blocking(move || list_dir_meta_blocking(path)).await.map_err(|e| e.to_string())?
}
fn list_dir_meta_blocking(path: String) -> Result<Vec<EntryMeta>, String> {
    let _t = track("list_dir_meta");
    let out = std::fs::read_dir(&path)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .map(|e| {
            let mut m = e.metadata().ok();
            // a link: describe its target (a junction to a folder must be a folder, not a file)
            if m.as_ref().map(|m| m.file_type().is_symlink()).unwrap_or(false) {
                if let Ok(t) = std::fs::metadata(e.path()) {
                    m = Some(t);
                }
            }
            EntryMeta {
                name: e.file_name().to_string_lossy().into_owned(),
                dir: m.as_ref().map(|m| m.is_dir()).unwrap_or(false),
                size: m.as_ref().map(|m| m.len()).unwrap_or(0),
                created: m.as_ref().map(|m| ms(m.created())).unwrap_or(0),
                modified: m.as_ref().map(|m| ms(m.modified())).unwrap_or(0),
                hidden: {
                    use std::os::windows::fs::MetadataExt;
                    // FILE_ATTRIBUTE_HIDDEN (0x2) or a dotfile
                    m.as_ref().map(|m| m.file_attributes() & 0x2 != 0).unwrap_or(false) || e.file_name().to_string_lossy().starts_with('.')
                },
            }
        })
        .collect();
    Ok(out)
}

/// Total size of a folder (recursive; symlinks / junctions are not followed). Several threads walk the tree together,
/// which is several times faster than one on big folders (Windows.old, node_modules).
fn walk_size(root: PathBuf) -> u64 {
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::sync::{Arc, Condvar, Mutex};
    struct Q { stack: Vec<PathBuf>, busy: usize }
    let q = Arc::new((Mutex::new(Q { stack: vec![root], busy: 0 }), Condvar::new()));
    let total = Arc::new(AtomicU64::new(0));
    let n = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).clamp(2, 8);
    let hs: Vec<_> = (0..n)
        .map(|_| {
            let q = q.clone();
            let total = total.clone();
            std::thread::spawn(move || loop {
                let next = {
                    let (m, cv) = &*q;
                    let mut g = m.lock().unwrap();
                    loop {
                        if let Some(d) = g.stack.pop() { g.busy += 1; break Some(d); }
                        if g.busy == 0 { cv.notify_all(); break None; }
                        g = cv.wait(g).unwrap();
                    }
                };
                let Some(d) = next else { break };
                let mut local = 0u64;
                let mut subs = vec![];
                if let Ok(rd) = std::fs::read_dir(&d) {
                    for e in rd.flatten() {
                        let Ok(ft) = e.file_type() else { continue };
                        if ft.is_symlink() { continue; }
                        if ft.is_dir() { subs.push(e.path()); } else if let Ok(m) = e.metadata() { local += m.len(); }
                    }
                }
                total.fetch_add(local, Ordering::Relaxed);
                let (m, cv) = &*q;
                let mut g = m.lock().unwrap();
                g.stack.extend(subs);
                g.busy -= 1;
                cv.notify_all();
            })
        })
        .collect();
    for h in hs { let _ = h.join(); }
    total.load(Ordering::Relaxed)
}

#[tauri::command]
async fn dir_size(path: String) -> Result<u64, String> {
    tauri::async_runtime::spawn_blocking(move || walk_size(PathBuf::from(path)))
        .await
        .map_err(|e| e.to_string())
}

/// A free name in `dir`: "a.txt" -> "a (2).txt" -> "a (3).txt" (nothing is ever overwritten).
fn free_name(dir: &Path, name: &str) -> PathBuf {
    let first = dir.join(name);
    if !first.exists() {
        return first;
    }
    let p = Path::new(name);
    let stem = p.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_else(|| name.to_string());
    let ext = p.extension().map(|s| format!(".{}", s.to_string_lossy())).unwrap_or_default();
    for i in 2..10000 {
        let c = dir.join(format!("{stem} ({i}){ext}"));
        if !c.exists() {
            return c;
        }
    }
    first
}

fn copy_any(src: &Path, dst: &Path) -> Result<(), String> {
    if src.is_dir() {
        // copying a folder into itself would never end
        if dst.starts_with(src) {
            return Err(format!("{}: нельзя копировать папку саму в себя", src.display()));
        }
        let mut n = 0usize;
        copy_tree(src, dst, &|_, _| false, &mut n)
    } else {
        std::fs::copy(src, dst).map(|_| ()).map_err(|e| format!("{}: {e}", src.display()))
    }
}

/// Copy (`mv` = false) or move the paths into `dest`. Returns the new paths. A name clash gets " (2)", nothing is overwritten.
/// Runs on a worker thread: a big folder, a 50 MB file or a slow disk no longer freezes the whole window (every caller already awaits and drops stale answers).
#[tauri::command]
async fn fs_transfer(srcs: Vec<String>, dest: String, mv: bool) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || fs_transfer_blocking(srcs, dest, mv)).await.map_err(|e| e.to_string())?
}
fn fs_transfer_blocking(srcs: Vec<String>, dest: String, mv: bool) -> Result<Vec<String>, String> {
    let _t = track("fs_transfer");
    let d = PathBuf::from(&dest);
    if !d.is_dir() {
        return Err(format!("{dest}: не папка"));
    }
    let mut out = Vec::new();
    for s in srcs {
        let sp = PathBuf::from(&s);
        let Some(name) = sp.file_name().map(|n| n.to_string_lossy().into_owned()) else { continue };
        if mv && sp.parent() == Some(d.as_path()) {
            continue; // moving into the same folder: nothing to do
        }
        let target = free_name(&d, &name);
        if mv {
            if sp.is_dir() && target.starts_with(&sp) {
                return Err(format!("{}: нельзя переместить папку саму в себя", sp.display()));
            }
            if std::fs::rename(&sp, &target).is_err() {
                // another drive: copy, then delete the source only after a successful copy
                copy_any(&sp, &target)?;
                if sp.is_dir() { std::fs::remove_dir_all(&sp) } else { std::fs::remove_file(&sp) }
                    .map_err(|e| format!("{}: {e}", sp.display()))?;
            }
        } else {
            copy_any(&sp, &target)?;
        }
        out.push(target.to_string_lossy().into_owned());
    }
    Ok(out)
}

/// To the Recycle Bin (can be restored), not a permanent delete.
/// True when the Windows recycle bin can take this path (a local fixed drive, path shorter than MAX_PATH).
fn can_recycle(p: &str) -> bool {
    use windows_sys::Win32::Storage::FileSystem::GetDriveTypeW;
    let p = p.replace('/', "\\");
    if p.chars().count() >= 248 {
        return false;
    }
    let c: Vec<char> = p.chars().collect();
    if c.len() < 3 || c[1] != ':' || c[2] != '\\' {
        return false;
    }
    let root: Vec<u16> = format!("{}:\\", c[0]).encode_utf16().chain(std::iter::once(0)).collect();
    unsafe { GetDriveTypeW(root.as_ptr()) == 3 }   // DRIVE_FIXED
}

#[tauri::command]
fn fs_trash(paths: Vec<String>) -> Result<(), String> {
    let _t = track("fs_trash");
    use windows_sys::Win32::UI::Shell::{SHFileOperationW, SHFILEOPSTRUCTW, FO_DELETE};
    if paths.is_empty() {
        return Ok(());
    }
    // the recycle bin takes only local fixed drives and short paths; anything else would be deleted for good WITHOUT a question
    for p in &paths {
        if !can_recycle(p) {
            return Err("в корзину нельзя: сетевой или съёмный диск либо слишком длинный путь (используйте «Удалить навсегда»)".into());
        }
    }
    let mut from: Vec<u16> = Vec::new();
    for p in &paths {
        from.extend(p.replace('/', "\\").encode_utf16());
        from.push(0);
    }
    from.push(0); // double NUL ends the list
    let mut op: SHFILEOPSTRUCTW = unsafe { std::mem::zeroed() };
    op.wFunc = FO_DELETE;
    op.pFrom = from.as_ptr();
    op.fFlags = (0x0040 | 0x0010 | 0x0004 | 0x0400) as u16; // ALLOWUNDO | NOCONFIRMATION | SILENT | NOERRORUI
    let r = unsafe { SHFileOperationW(&mut op) };
    if r != 0 || op.fAnyOperationsAborted != 0 {
        return Err(format!("не удалось удалить (код {r})"));
    }
    Ok(())
}

#[tauri::command]
fn fs_rename(path: String, new_name: String) -> Result<String, String> {
    let _t = track("fs_rename");
    if new_name.is_empty() || new_name.contains(['\\', '/', ':', '*', '?', '"', '<', '>', '|']) {
        return Err("недопустимое имя".into());
    }
    let p = PathBuf::from(&path);
    let t = p.with_file_name(&new_name);
    if t == p {
        return Ok(path);
    }
    if t.exists() && !path.eq_ignore_ascii_case(&t.to_string_lossy()) {
        return Err(format!("«{new_name}» уже существует"));
    }
    std::fs::rename(&p, &t).map_err(|e| e.to_string())?;
    Ok(t.to_string_lossy().into_owned())
}

#[tauri::command]
fn fs_mkdir(dir: String, name: String) -> Result<String, String> {
    let _t = track("fs_mkdir");
    if name.is_empty() || name.contains(['\\', '/', ':', '*', '?', '"', '<', '>', '|']) {
        return Err("недопустимое имя".into());
    }
    let t = free_name(Path::new(&dir), &name);
    std::fs::create_dir(&t).map_err(|e| e.to_string())?;
    Ok(t.to_string_lossy().into_owned())
}

/// "dir" / "file" / "none": for the address bar of the explorer.
#[tauri::command]
fn fs_stat(path: String) -> String {
    let p = Path::new(&path);
    if p.is_dir() { "dir" } else if p.is_file() { "file" } else { "none" }.into()
}

/// Put text on the Windows clipboard. Unlike the web clipboard it works when the window is not focused; a clipboard
/// held by another program (history, remote desktop) is retried for about half a second.
#[tauri::command]
async fn clip_write(window: tauri::WebviewWindow, text: String) -> Result<(), String> {
    let owner = window.hwnd().map_err(|e| e.to_string())?.0 as usize; // without an owner window SetClipboardData fails
    tauri::async_runtime::spawn_blocking(move || set_clipboard(owner as _, &text)).await.map_err(|e| e.to_string())?
}

fn set_clipboard(owner: windows_sys::Win32::Foundation::HWND, text: &str) -> Result<(), String> {
    use windows_sys::Win32::Foundation::{GetLastError, GlobalFree};
    use windows_sys::Win32::System::DataExchange::{CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData};
    use windows_sys::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
    const CF_UNICODETEXT: u32 = 13;
    let wide: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
    unsafe {
        let mut tries = 0;
        while OpenClipboard(owner) == 0 {
            tries += 1;
            if tries > 20 { return Err(format!("clipboard busy ({})", GetLastError())); }
            std::thread::sleep(std::time::Duration::from_millis(25));
        }
        // the memory is filled before the old content is dropped: if it cannot be had, the clipboard stays as it was
        let res = (|| {
            let mem = GlobalAlloc(GMEM_MOVEABLE, wide.len() * 2);
            if mem.is_null() { return Err(format!("no memory ({})", GetLastError())); }
            let ptr = GlobalLock(mem) as *mut u16;
            if ptr.is_null() { GlobalFree(mem); return Err(format!("lock failed ({})", GetLastError())); }
            std::ptr::copy_nonoverlapping(wide.as_ptr(), ptr, wide.len());
            GlobalUnlock(mem);
            if EmptyClipboard() == 0 || SetClipboardData(CF_UNICODETEXT, mem).is_null() {
                let e = GetLastError(); GlobalFree(mem); return Err(format!("clipboard write failed ({e})"));
            }
            Ok(()) // the system owns the memory now
        })();
        CloseClipboard();
        res
    }
}

/// Open like a double click in Windows Explorer (default program for the file type).
#[tauri::command]
fn open_default(path: String) -> Result<(), String> {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    let w = |s: &str| -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() };
    let file = w(&path.replace('/', "\\"));
    let op = w("open");
    let dir = Path::new(&path).parent().map(|d| w(&d.to_string_lossy())).unwrap_or_else(|| w(""));
    let r = unsafe { ShellExecuteW(std::ptr::null_mut(), op.as_ptr(), file.as_ptr(), std::ptr::null(), dir.as_ptr(), 1) } as isize;
    if r <= 32 {
        return Err(format!("не удалось открыть (код {r})"));
    }
    Ok(())
}

/// Permanent delete (Shift+Del); the explorer asks first.
/// Runs on a worker thread: a big folder, a 50 MB file or a slow disk no longer freezes the whole window (every caller already awaits and drops stale answers).
#[tauri::command]
async fn fs_delete(paths: Vec<String>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || fs_delete_blocking(paths)).await.map_err(|e| e.to_string())?
}
fn fs_delete_blocking(paths: Vec<String>) -> Result<(), String> {
    let _t = track("fs_delete");
    for p in paths {
        let pp = Path::new(&p);
        if pp.is_dir() { std::fs::remove_dir_all(pp) } else { std::fs::remove_file(pp) }.map_err(|e| format!("{p}: {e}"))?;
    }
    Ok(())
}

#[derive(serde::Serialize)]
struct FilePreview {
    data: String, // image as a data: URL
    kind: String, // "text" | "table" | "image" | "bin"
    text: String,
    rows: Vec<Vec<String>>,
    note: String,
}

const CP1251_HI: &str = "ЂЃ‚ѓ„…†‡€‰Љ‹ЊЌЋЏђ‘’“”•–—?™љ›њќћџ\u{a0}ЎўЈ¤Ґ¦§Ё©Є«¬\u{ad}®Їі°±Ііґµ¶·ё№є»јЅѕї";

fn decode_text(b: &[u8]) -> String {
    let b = b.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(b);
    match std::str::from_utf8(b) {
        Ok(s) => s.to_string(),
        // a cut in the middle of a character at the end is fine; anything else = an old Windows code page (cp1251)
        Err(e) if e.error_len().is_none() => String::from_utf8_lossy(b).into_owned(),
        Err(_) => {
            let hi: Vec<char> = CP1251_HI.chars().collect();
            b.iter()
                .map(|&c| match c {
                    0..=0x7f => c as char,
                    0x80..=0xbf => hi.get((c - 0x80) as usize).copied().unwrap_or('?'),
                    _ => char::from_u32(0x410 + (c as u32 - 0xc0)).unwrap_or('?'),
                })
                .collect()
        }
    }
}

fn split_csv_line(l: &str, d: char) -> Vec<String> {
    let (mut out, mut cur, mut q) = (Vec::new(), String::new(), false);
    let mut it = l.chars().peekable();
    while let Some(c) = it.next() {
        if q {
            if c == '"' { if it.peek() == Some(&'"') { cur.push('"'); it.next(); } else { q = false; } } else { cur.push(c); }
        } else if c == '"' { q = true; }
        else if c == d { out.push(std::mem::take(&mut cur)); }
        else { cur.push(c); }
    }
    out.push(cur);
    out
}

/// First part of a file for the explorer preview: text, csv/tsv and Excel (xlsx/xls/ods) as a table.
/// Runs on a worker thread: a big folder, a 50 MB file or a slow disk no longer freezes the whole window (every caller already awaits and drops stale answers).
#[tauri::command]
async fn preview_file(path: String) -> Result<FilePreview, String> {
    tauri::async_runtime::spawn_blocking(move || preview_file_blocking(path)).await.map_err(|e| e.to_string())?
}
fn preview_file_blocking(path: String) -> Result<FilePreview, String> {
    use std::io::Read;
    let _t = track("preview_file");
    let p = Path::new(&path);
    let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    let size = std::fs::metadata(p).map_err(|e| e.to_string())?.len();
    let mime = match ext.as_str() {
        "png" => "image/png", "jpg" | "jpeg" => "image/jpeg", "gif" => "image/gif", "bmp" => "image/bmp",
        "webp" => "image/webp", "svg" => "image/svg+xml", "ico" => "image/x-icon", _ => "",
    };
    if !mime.is_empty() {
        if size > 12_000_000 {
            return Ok(FilePreview { data: String::new(), kind: "bin".into(), text: String::new(), rows: vec![], note: "файл слишком большой для просмотра".into() });
        }
        let bytes = std::fs::read(p).map_err(|e| e.to_string())?;
        const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let mut out = String::with_capacity(bytes.len() * 4 / 3 + 30);
        out.push_str(&format!("data:{mime};base64,"));
        for c in bytes.chunks(3) {
            let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
            out.push(T[(n >> 18) as usize & 63] as char);
            out.push(T[(n >> 12) as usize & 63] as char);
            out.push(if c.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
            out.push(if c.len() > 2 { T[n as usize & 63] as char } else { '=' });
        }
        return Ok(FilePreview { data: out, kind: "image".into(), text: String::new(), rows: vec![], note: String::new() });
    }
    if ["xlsx", "xlsm", "xlsb", "xls", "ods"].contains(&ext.as_str()) {
        use calamine::{open_workbook_auto, Reader};
        if size > 60_000_000 {
            return Ok(FilePreview { data: String::new(), kind: "bin".into(), text: String::new(), rows: vec![], note: "файл слишком большой для просмотра".into() });
        }
        let mut wb = open_workbook_auto(p).map_err(|e| e.to_string())?;
        let names = wb.sheet_names().to_vec();
        let first = names.first().cloned().ok_or("в книге нет листов")?;
        let range = wb.worksheet_range(&first).map_err(|e| e.to_string())?;
        let rows: Vec<Vec<String>> = range.rows().take(200).map(|r| r.iter().take(40).map(|c| c.to_string()).collect()).collect();
        let note = format!("Лист «{first}» (1 из {}), строк: {}", names.len(), range.height());
        return Ok(FilePreview { data: String::new(), kind: "table".into(), text: String::new(), rows, note });
    }
    let mut buf = Vec::new();
    std::fs::File::open(p).map_err(|e| e.to_string())?.take(200_000).read_to_end(&mut buf).map_err(|e| e.to_string())?;
    if buf.contains(&0) {
        return Ok(FilePreview { data: String::new(), kind: "bin".into(), text: String::new(), rows: vec![], note: "двоичный файл".into() });
    }
    let text = decode_text(&buf);
    let cut = if size > 200_000 { "начало файла" } else { "" };
    if ext == "csv" || ext == "tsv" {
        let first = text.lines().next().unwrap_or("");
        let d = if ext == "tsv" || first.matches('\t').count() > first.matches(';').count().max(first.matches(',').count()) { '\t' }
            else if first.matches(';').count() > first.matches(',').count() { ';' } else { ',' };
        let rows: Vec<Vec<String>> = text.lines().take(200).map(|l| split_csv_line(l, d)).collect();
        return Ok(FilePreview { data: String::new(), kind: "table".into(), text: String::new(), rows, note: cut.into() });
    }
    Ok(FilePreview { data: String::new(), kind: "text".into(), text: text.lines().take(400).collect::<Vec<_>>().join("\n"), rows: vec![], note: cut.into() })
}

#[derive(serde::Serialize)]
struct Known {
    id: String,
    path: String,
}

/// Home, Downloads, Desktop, Documents (only those that exist) for the explorer's quick links.
#[tauri::command]
fn known_dirs() -> Vec<Known> {
    let home = std::env::var("USERPROFILE").unwrap_or_default();
    if home.is_empty() {
        return vec![];
    }
    let one = std::env::var("OneDrive").unwrap_or_default();
    let mut out = vec![Known { id: "home".into(), path: home.clone() }];
    for (id, sub) in [("downloads", "Downloads"), ("desktop", "Desktop"), ("documents", "Documents")] {
        let mut cands = vec![PathBuf::from(&home).join(sub)];
        if !one.is_empty() {
            cands.push(PathBuf::from(&one).join(sub));
        }
        if let Some(p) = cands.into_iter().find(|p| p.is_dir()) {
            out.push(Known { id: id.into(), path: p.to_string_lossy().into_owned() });
        }
    }
    out
}

#[derive(serde::Serialize)]
struct Found {
    path: String,
    dir: bool,
}

/// Breadth-first name search under `root` (depth <= 6, <= 80 hits), skipping heavy folders.
#[tauri::command]
async fn search_paths(root: String, query: String) -> Result<Vec<Found>, String> {
    tauri::async_runtime::spawn_blocking(move || search_paths_blocking(root, query)).await.map_err(|e| e.to_string())
}
fn search_paths_blocking(root: String, query: String) -> Vec<Found> {
    let _t = track("search_paths");
    let q = query.to_lowercase();
    let skip = ["node_modules", ".git", "target", "$RECYCLE.BIN", "System Volume Information", "__pycache__"];
    let mut out = Vec::new();
    let mut queue = std::collections::VecDeque::new();
    queue.push_back((std::path::PathBuf::from(&root), 0u8));
    let mut visited = 0usize;
    while let Some((dir, depth)) = queue.pop_front() {
        visited += 1;
        if visited > 20000 || out.len() >= 80 {
            break;
        }
        let Ok(rd) = std::fs::read_dir(&dir) else { continue };
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().into_owned();
            let is_dir = e.file_type().map(|t| t.is_dir()).unwrap_or(false);
            if name.to_lowercase().contains(&q) {
                out.push(Found { path: e.path().to_string_lossy().into_owned(), dir: is_dir });
                if out.len() >= 80 {
                    break;
                }
            }
            if is_dir && depth < 6 && !skip.contains(&name.as_str()) {
                queue.push_back((e.path(), depth + 1));
            }
        }
    }
    out
}

/// Current git branch for a folder (walks up to find .git/HEAD).
#[tauri::command]
fn git_branch(cwd: String) -> Option<String> {
    let _t = track("git_branch");
    let mut p = std::path::PathBuf::from(cwd);
    loop {
        let head = p.join(".git").join("HEAD");
        if let Ok(s) = std::fs::read_to_string(&head) {
            let s = s.trim();
            return Some(match s.strip_prefix("ref: refs/heads/") {
                Some(b) => b.to_string(),
                None => s.chars().take(7).collect(),
            });
        }
        if !p.pop() {
            return None;
        }
    }
}

/// Read a text file (<= 50 MB) for the JSON tools.
/// Runs on a worker thread: a big folder, a 50 MB file or a slow disk no longer freezes the whole window (every caller already awaits and drops stale answers).
#[tauri::command]
async fn read_text_file(path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || read_text_file_blocking(path)).await.map_err(|e| e.to_string())?
}
fn read_text_file_blocking(path: String) -> Result<String, String> {
    let _t = track("read_text_file");
    let meta = std::fs::metadata(&path).map_err(|e| e.to_string())?;
    if meta.len() > 50 * 1024 * 1024 {
        return Err("file is larger than 50 MB".into());
    }
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
struct ParquetInfo {
    columns: Vec<(String, String)>,
    num_rows: i64,
    rows: Vec<serde_json::Value>,
}

/// Schema, total row count and the first `limit` rows of a Parquet file.
/// Runs on a worker thread: a big folder, a 50 MB file or a slow disk no longer freezes the whole window (every caller already awaits and drops stale answers).
#[tauri::command]
async fn parquet_read(path: String, limit: usize) -> Result<ParquetInfo, String> {
    tauri::async_runtime::spawn_blocking(move || parquet_read_blocking(path, limit)).await.map_err(|e| e.to_string())?
}
fn parquet_read_blocking(path: String, limit: usize) -> Result<ParquetInfo, String> {
    use parquet::file::reader::{FileReader, SerializedFileReader};
    let file = std::fs::File::open(&path).map_err(|e| e.to_string())?;
    let reader = SerializedFileReader::new(file).map_err(|e| e.to_string())?;
    let meta = reader.metadata().file_metadata();
    let num_rows = meta.num_rows();
    let columns = meta
        .schema_descr()
        .columns()
        .iter()
        .map(|c| (c.path().string(), format!("{:?}", c.physical_type())))
        .collect();
    let rows = reader
        .get_row_iter(None)
        .map_err(|e| e.to_string())?
        .take(limit.min(5000))
        .filter_map(|r| r.ok())
        .map(|r| r.to_json_value())
        .collect();
    Ok(ParquetInfo { columns, num_rows, rows })
}

#[derive(serde::Deserialize)]
struct HttpReq {
    method: String,
    url: String,
    headers: Vec<(String, String)>,
    body: Option<String>,
    insecure: bool,
    follow: bool,
    timeout_s: u64,
}

#[derive(serde::Serialize)]
struct HttpResp {
    status: u16,
    status_text: String,
    headers: Vec<(String, String)>,
    body: String,
    size: usize,
    time_ms: u128,
    binary: bool,
}

fn do_request(req: HttpReq) -> Result<HttpResp, String> {
    use ureq::{http, tls::TlsConfig, Agent};
    let start = std::time::Instant::now();
    let agent: Agent = Agent::config_builder()
        .http_status_as_error(false)
        .max_redirects(if req.follow { 10 } else { 0 })
        .timeout_global(Some(std::time::Duration::from_secs(req.timeout_s.max(1))))
        .tls_config(TlsConfig::builder().disable_verification(req.insecure).build())
        .build()
        .into();
    let mut b = http::Request::builder().method(req.method.as_str()).uri(req.url.as_str());
    for (k, v) in &req.headers {
        b = b.header(k.as_str(), v.as_str());
    }
    let request = b.body(req.body.unwrap_or_default().into_bytes()).map_err(|e| e.to_string())?;
    let mut resp = agent.run(request).map_err(|e| e.to_string())?;
    let status = resp.status();
    let headers = resp
        .headers()
        .iter()
        .map(|(k, v)| (k.to_string(), String::from_utf8_lossy(v.as_bytes()).into_owned()))
        .collect();
    let bytes = resp
        .body_mut()
        .with_config()
        .limit(20 * 1024 * 1024)
        .read_to_vec()
        .map_err(|e| e.to_string())?;
    let size = bytes.len();
    let (body, binary) = match String::from_utf8(bytes) {
        Ok(s) => (s, false),
        Err(e) => (String::from_utf8_lossy(e.as_bytes()).into_owned(), true),
    };
    Ok(HttpResp {
        status: status.as_u16(),
        status_text: status.canonical_reason().unwrap_or("").to_string(),
        headers,
        body,
        size,
        time_ms: start.elapsed().as_millis(),
        binary,
    })
}

#[tauri::command]
async fn http_request(req: HttpReq) -> Result<HttpResp, String> {
    tauri::async_runtime::spawn_blocking(move || do_request(req))
        .await
        .map_err(|e| e.to_string())?
}

// ---------------- speech recognition: multipart upload of a recorded WAV (OpenAI-compatible /audio/transcriptions) ----------------
fn b64_decode(s: &str) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity(s.len() / 4 * 3);
    let (mut acc, mut bits) = (0u32, 0u32);
    for c in s.bytes() {
        let v = match c {
            b'A'..=b'Z' => c - b'A',
            b'a'..=b'z' => c - b'a' + 26,
            b'0'..=b'9' => c - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            b'=' | b'\n' | b'\r' => continue,
            _ => return Err("bad base64".into()),
        } as u32;
        acc = (acc << 6) | v;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((acc >> bits) as u8);
            acc &= (1 << bits) - 1;
        }
    }
    Ok(out)
}

/// Replaces every `{{cred:stt-<id>}}` by what `resolve` gives for that id; any other id (or a broken reference) is an error.
fn subst_creds(s: &str, resolve: &mut dyn FnMut(&str) -> Result<String, String>) -> Result<String, String> {
    let mut out = String::new();
    let mut rest = s;
    while let Some(i) = rest.find("{{cred:") {
        out.push_str(&rest[..i]);
        let after = &rest[i + 7..];
        let j = after.find("}}").ok_or("неверная ссылка на ключ")?;
        let id = &after[..j];
        if !id.starts_with("stt-") || id.len() > 80 || !id.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.')) {
            return Err("неверная ссылка на ключ".into());
        }
        out.push_str(&resolve(id)?);
        rest = &after[j + 2..];
    }
    out.push_str(rest);
    Ok(out)
}

/// An answer or an error text must never echo a key back to the page.
fn scrub_secrets(text: &str, secrets: &[String]) -> String {
    let mut t = text.to_string();
    for k in secrets {
        if !k.is_empty() {
            t = t.replace(k.as_str(), "***");
        }
    }
    t
}

#[derive(serde::Deserialize)]
struct SttReq {
    url: String,
    headers: Vec<(String, String)>,
    fields: Vec<(String, String)>,
    audio_b64: String,
    file_name: String,
    timeout_s: u64,
    #[serde(default)]
    file_field: Option<String>,
}

#[tauri::command]
async fn stt_post(req: SttReq) -> Result<(u16, String), String> {
    tauri::async_runtime::spawn_blocking(move || -> Result<(u16, String), String> {
        use ureq::{http, Agent};
        // `{{cred:stt-<id>}}` in the address / headers / fields stands for a saved key: the secret is put in HERE, the page never holds it
        let mut secrets: Vec<String> = Vec::new();
        let mut subst = |s: &str| -> Result<String, String> {
            subst_creds(s, &mut |id| {
                keys::bind_host(id, &req.url)?;   // an STT key goes only to the host it was first used with
                let k = db::cred_secret(id).ok_or("нет ключа")?;
                secrets.push(k.clone());
                Ok(k)
            })
        };
        let url = subst(&req.url)?;
        let headers: Vec<(String, String)> = req.headers.iter().map(|(k, v)| Ok((k.clone(), subst(v)?))).collect::<Result<_, String>>()?;
        let fields: Vec<(String, String)> = req.fields.iter().map(|(k, v)| Ok((k.clone(), subst(v)?))).collect::<Result<_, String>>()?;
        let audio = b64_decode(&req.audio_b64)?;
        let boundary = format!("----miniterm{:x}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0));
        let mut body: Vec<u8> = Vec::with_capacity(audio.len() + 1024);
        // quotes and line breaks in a field or file NAME would break the part header (or inject another one)
        let esc = |s: &str| s.replace('"', "%22").replace(['\r', '\n'], " ");
        for (k, v) in &fields {
            body.extend_from_slice(format!("--{boundary}\r\nContent-Disposition: form-data; name=\"{}\"\r\n\r\n{v}\r\n", esc(k)).as_bytes());
        }
        body.extend_from_slice(format!("--{boundary}\r\nContent-Disposition: form-data; name=\"{}\"; filename=\"{}\"\r\nContent-Type: audio/wav\r\n\r\n", esc(req.file_field.as_deref().unwrap_or("file")), esc(&req.file_name)).as_bytes());
        body.extend_from_slice(&audio);
        body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
        let agent: Agent = Agent::config_builder()
            .http_status_as_error(false)
            .timeout_global(Some(std::time::Duration::from_secs(req.timeout_s.max(1))))
            .build()
            .into();
        let mut b = http::Request::builder().method("POST").uri(url.as_str()).header("Content-Type", format!("multipart/form-data; boundary={boundary}"));
        for (k, v) in &headers {
            b = b.header(k.as_str(), v.as_str());
        }
        let request = b.body(body).map_err(|e| e.to_string())?;
        let mut resp = agent.run(request).map_err(|e| scrub_secrets(&e.to_string(), &secrets))?;
        let status = resp.status().as_u16();
        let text = resp.body_mut().with_config().limit(5 * 1024 * 1024).read_to_string().map_err(|e| e.to_string())?;
        Ok((status, scrub_secrets(&text, &secrets)))
    })
    .await
    .map_err(|e| e.to_string())?
}

fn store_path(app: &AppHandle, name: &str) -> Result<std::path::PathBuf, String> {
    if name.is_empty() || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-') {
        return Err("bad store name".into());
    }
    // a dev build can be pointed at its own folder so it never touches the data of the copy you work in
    let dir = match std::env::var_os("MINITERM_DATA_DIR") {
        Some(d) => std::path::PathBuf::from(d),
        None => app.path().app_data_dir().map_err(|e| e.to_string())?,
    };
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(name))
}

/// PSReadLine colour script of the current theme; the shells pick it up at their next prompt (see COLORS_INIT_PS).
#[tauri::command]
fn ps_colors_write(app: AppHandle, text: String) -> Result<(), String> {
    let p = store_path(&app, "pscolors.ps1")?;
    std::fs::write(&p, text.as_bytes()).map_err(|e| e.to_string())
}

// async + spawn_blocking: a plain `fn` command runs on the window's main thread, so a disk that stalls for seconds froze the whole UI (hang.log: debug_log took 10 s, UI blocked 19 s)
#[tauri::command]
async fn debug_log(app: AppHandle, text: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _t = track("debug_log");
        use std::io::Write;
        let p = store_path(&app, "debug.log")?;
        if std::fs::metadata(&p).map(|m| m.len() > 5_000_000).unwrap_or(false) {
            let _ = std::fs::rename(&p, p.with_file_name("debug.old.log"));
        }
        let mut f = std::fs::OpenOptions::new().create(true).append(true).open(&p).map_err(|e| e.to_string())?;
        f.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
        Ok(p.to_string_lossy().into_owned())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn store_read(app: AppHandle, name: String) -> Result<String, String> {
    let _t = track("store_read");
    let p = store_path(&app, &name)?;
    if !p.exists() {
        return Ok(String::new());
    }
    // an empty file is what an interrupted write used to leave: fall back to the previous version kept by write_atomic
    match std::fs::read_to_string(&p) {
        Ok(t) if t.trim().is_empty() => {
            let bak = p.with_extension("bak");
            Ok(std::fs::read_to_string(bak).unwrap_or(t))
        }
        r => r.map_err(|e| e.to_string()),
    }
}

/// Writes next to the target and renames over it (rename replaces on Windows), so a crash or power loss never leaves a half-written
/// file; the previous version stays as `<name>.bak`.
fn write_atomic(p: &Path, text: &str) -> Result<(), String> {
    use std::io::Write;
    let tmp = p.with_extension("tmp");
    // screens.json is a cosmetic, frequently rewritten snapshot: rename alone keeps it whole, no fsync and no .bak copy of 300+ KB each minute
    let light = p.file_name().map(|n| n == "screens.json").unwrap_or(false);
    {
        let mut f = std::fs::File::create(&tmp).map_err(|e| e.to_string())?;
        f.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
        if !light {
            f.sync_all().map_err(|e| e.to_string())?;
        }
    }
    if !light && p.exists() {
        let _ = std::fs::copy(p, p.with_extension("bak"));
    }
    std::fs::rename(&tmp, p).map_err(|e| e.to_string())
}

#[tauri::command]
async fn store_write(app: AppHandle, name: String, text: String) -> Result<(), String> {
    // one writer at a time (they used to run one after another on the main thread): two overlapping writes must not interleave in a file
    static STORE_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    tauri::async_runtime::spawn_blocking(move || {
        let _t = track("store_write");
        let p = store_path(&app, &name)?;
        let _g = STORE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        write_atomic(&p, &text)
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------------- generic file helpers for plugins: extract, copy a tree, compare folders ----------------
use std::path::{Path, PathBuf};

fn tar_extract(archive: &Path, dest: &Path, gz: bool) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    std::fs::create_dir_all(dest).map_err(|e| e.to_string())?;
    let tar = if Path::new(r"C:\Windows\System32\tar.exe").exists() { r"C:\Windows\System32\tar.exe" } else { "tar" };
    let mut cmd = std::process::Command::new(tar);
    cmd.arg(if gz { "-xzf" } else { "-xf" }).arg(archive).arg("-C").arg(dest).creation_flags(0x0800_0000);
    let out = cmd.output().map_err(|e| format!("tar: {e}"))?;
    if !out.status.success() {
        return Err(format!("распаковка {}: {}", archive.display(), String::from_utf8_lossy(&out.stderr)));
    }
    Ok(())
}

fn copy_tree(src: &Path, dst: &Path, skip: &dyn Fn(&Path, bool) -> bool, n: &mut usize) -> Result<(), String> {
    std::fs::create_dir_all(dst).map_err(|e| e.to_string())?;
    for ent in std::fs::read_dir(src).map_err(|e| format!("{}: {e}", src.display()))?.flatten() {
        let p = ent.path();
        let is_dir = p.is_dir();
        // a junction / symlink to a folder is not followed (a link back to a parent made an endless copy)
        if is_dir && ent.file_type().map(|t| t.is_symlink()).unwrap_or(false) {
            continue;
        }
        if skip(&p, is_dir) {
            continue;
        }
        let t = dst.join(ent.file_name());
        if is_dir {
            copy_tree(&p, &t, skip, n)?;
        } else {
            std::fs::copy(&p, &t).map_err(|e| format!("{}: {e}", t.display()))?;
            *n += 1;
        }
    }
    Ok(())
}

fn temp_dir(tag: &str) -> PathBuf {
    let t = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
    std::env::temp_dir().join(format!("miniterm_{tag}_{t}"))
}

/// Unpack a .zip / .tar / .tgz with the system tar.exe into `dest` (created).
#[tauri::command]
async fn fs_extract(archive: String, dest: String, gz: Option<bool>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || tar_extract(Path::new(&archive), Path::new(&dest), gz.unwrap_or(false))).await.map_err(|e| e.to_string())?
}

/// Copy a folder tree; folders named in `skip_dirs` and files with an extension in `skip_ext` (both case-insensitive) are left out. Returns the number of files.
#[tauri::command]
async fn fs_copy_tree(src: String, dst: String, skip_dirs: Option<Vec<String>>, skip_ext: Option<Vec<String>>) -> Result<usize, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (sd, se) = (skip_dirs.unwrap_or_default(), skip_ext.unwrap_or_default());
        let skip = |p: &Path, is_dir: bool| {
            let name = p.file_name().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
            if is_dir { sd.iter().any(|d| d.eq_ignore_ascii_case(&name)) } else { se.iter().any(|x| name.ends_with(&format!(".{}", x.trim_start_matches('.').to_lowercase()))) }
        };
        let mut n = 0;
        copy_tree(Path::new(&src), Path::new(&dst), &skip, &mut n)?;
        Ok(n)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Copy one file (the destination folder is created).
#[tauri::command]
fn fs_copy_file(src: String, dst: String) -> Result<(), String> {
    let _t = track("fs_copy_file");
    if let Some(pp) = Path::new(&dst).parent() {
        std::fs::create_dir_all(pp).map_err(|e| e.to_string())?;
    }
    std::fs::copy(&src, &dst).map(|_| ()).map_err(|e| format!("{dst}: {e}"))
}

#[tauri::command]
fn fs_read_text(path: String) -> Result<String, String> {
    let _t = track("fs_read_text");
    std::fs::read_to_string(&path).map_err(|e| format!("{path}: {e}"))
}

#[tauri::command]
fn fs_write_text(path: String, text: String) -> Result<(), String> {
    let _t = track("fs_write_text");
    std::fs::write(&path, text).map_err(|e| format!("{path}: {e}"))
}

/// Find a file by name (case-insensitive) under `root`; with `parent_suffix` only one whose folder name ends with it.
#[tauri::command]
async fn fs_find(root: String, file_name: String, parent_suffix: Option<String>) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut stack = vec![PathBuf::from(&root)];
        while let Some(d) = stack.pop() {
            let Ok(rd) = std::fs::read_dir(&d) else { continue };
            for ent in rd.flatten() {
                let p = ent.path();
                if p.is_dir() {
                    stack.push(p);
                } else if p.file_name().map(|n| n.to_string_lossy().eq_ignore_ascii_case(&file_name)).unwrap_or(false) {
                    let parent = p.parent().and_then(|x| x.file_name()).map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
                    if parent_suffix.as_ref().map(|s| parent.ends_with(s.as_str())).unwrap_or(true) {
                        return Ok(Some(p.to_string_lossy().into_owned()));
                    }
                }
            }
        }
        Ok(None)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// A fresh (not yet created) folder path in the system temp folder.
#[tauri::command]
fn fs_temp_dir(tag: String) -> String {
    temp_dir(&tag.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '_').collect::<String>()).to_string_lossy().into_owned()
}

/// Delete a folder, only inside the system temp folder and only one made by `fs_temp_dir`.
#[tauri::command]
fn fs_remove_temp(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    let ok = p.starts_with(std::env::temp_dir()) && !path.contains("..") && p.file_name().map(|n| n.to_string_lossy().starts_with("miniterm_")).unwrap_or(false);
    if !ok {
        return Err("можно удалять только временные папки miniterm_*".into());
    }
    if p.exists() {
        std::fs::remove_dir_all(&p).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[derive(serde::Serialize)]
struct FileDiff {
    rel: String,
    status: String, // new | changed | same
    size: u64,
}

fn same_bytes(a: &Path, b: &Path) -> bool {
    use std::io::Read;
    let (Ok(mut fa), Ok(mut fb)) = (std::fs::File::open(a), std::fs::File::open(b)) else { return false };
    let (mut ba, mut bb) = (vec![0u8; 1 << 20], vec![0u8; 1 << 20]);
    loop {
        let (Ok(na), Ok(nb)) = (fa.read(&mut ba), fb.read(&mut bb)) else { return false };
        if na != nb || ba[..na] != bb[..nb] {
            return false;
        }
        if na == 0 {
            return true;
        }
    }
}

fn walk_files(root: &Path, base: &Path, out: &mut Vec<PathBuf>) {
    if let Ok(rd) = std::fs::read_dir(root) {
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() {
                if e.file_type().map(|t| t.is_symlink()).unwrap_or(false) {
                    continue;   // do not follow folder links (cycles)
                }
                walk_files(&p, base, out)
            } else {
                out.push(p.strip_prefix(base).unwrap().to_path_buf())
            }
        }
    }
}

/// Compare every file of `stage` with the same relative path under `target`: new / changed / same.
#[tauri::command]
async fn fs_compare(stage: String, target: String) -> Result<Vec<FileDiff>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (stage, target) = (PathBuf::from(&stage), PathBuf::from(&target));
        let mut rels = vec![];
        walk_files(&stage, &stage, &mut rels);
        let mut files = vec![];
        for rel in rels {
            let (src, dst) = (stage.join(&rel), target.join(&rel));
            let size = std::fs::metadata(&src).map(|m| m.len()).unwrap_or(0);
            let status = if !dst.exists() {
                "new"
            } else if std::fs::metadata(&dst).map(|m| m.len()).unwrap_or(0) != size || !same_bytes(&src, &dst) {
                "changed"
            } else {
                "same"
            };
            files.push(FileDiff { rel: rel.to_string_lossy().replace('\\', "/"), status: status.into(), size });
        }
        files.sort_by(|a, b| a.rel.cmp(&b.rel));
        Ok(files)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Copy `rels` (relative paths, "/"-separated) from `src_root` into `dst_root`; a file that is replaced is first copied to `backup` (if given).
#[tauri::command]
async fn fs_copy_files(src_root: String, dst_root: String, rels: Vec<String>, backup: Option<String>) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<String>, String> {
        let mut log = vec![];
        for rel in rels {
            // both separators: `..\x` and `\x` used to pass (only '/' was split) and Path::join then left the root
            if rel.split(['/', '\\']).any(|c| c == ".." || c.is_empty()) || rel.contains(':') {
                return Err(format!("недопустимый путь: {rel}"));
            }
            let src = Path::new(&src_root).join(&rel);
            let dst = Path::new(&dst_root).join(&rel);
            if let (Some(bk), true) = (&backup, dst.exists()) {
                let b = Path::new(bk).join(&rel);
                if let Some(pp) = b.parent() {
                    std::fs::create_dir_all(pp).map_err(|e| e.to_string())?;
                }
                std::fs::copy(&dst, &b).map_err(|e| format!("бэкап {rel}: {e}"))?;
            }
            if let Some(pp) = dst.parent() {
                std::fs::create_dir_all(pp).map_err(|e| e.to_string())?;
            }
            std::fs::copy(&src, &dst).map_err(|e| format!("{rel}: {e} (возможно, программа запущена — закрой её)"))?;
            log.push(rel);
        }
        Ok(log)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Plugins: every `*.js` in the `plugins` folder of the data folder (a dev build has its own). Returns (file name, source).
#[tauri::command]
fn plugins_read(app: AppHandle) -> Result<Vec<(String, String)>, String> {
    let _t = track("plugins_read");
    bundled::sync_app(&app);
    let dir = store_path(&app, "plugins")?;
    let _ = std::fs::create_dir_all(&dir);
    let mut out = vec![];
    let mut files: Vec<_> = std::fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten().map(|e| e.path()).collect();
    files.sort();
    for p in files {
        let ok = p.is_file() && p.extension().map(|x| x.eq_ignore_ascii_case("js")).unwrap_or(false);
        if !ok || std::fs::metadata(&p).map(|m| m.len() > 4_000_000).unwrap_or(true) {
            continue;
        }
        if let Ok(src) = std::fs::read_to_string(&p) {
            out.push((p.file_name().unwrap_or_default().to_string_lossy().into_owned(), src));
        }
    }
    Ok(out)
}

/// The folder plugins are loaded from (for the "open the plugin folder" button).
#[tauri::command]
fn plugins_dir(app: AppHandle) -> Result<String, String> {
    let d = store_path(&app, "plugins")?;
    let _ = std::fs::create_dir_all(&d);
    Ok(d.to_string_lossy().into_owned())
}

// ---------------- plugin catalogue (downloadable decoration packs) ----------------
/// Plugins that anybody may download live in the public repository: `plugins/index.json` lists them, `plugins/<kind>/<file>.js` holds them.
fn catalog_get(path: &str, limit: usize) -> Result<String, String> {
    let url = format!("https://raw.githubusercontent.com/{UPDATE_REPO}/main/plugins/{path}");
    let mut resp = ureq::get(&url)
        .header("User-Agent", "MiniTerm-plugins")
        .config()
        .http_status_as_error(false)
        .timeout_global(Some(std::time::Duration::from_secs(20)))
        .build()
        .call()
        .map_err(|e| format!("нет связи с GitHub: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("GitHub ответил {} ({path})", resp.status()));
    }
    resp.body_mut().with_config().limit(limit as u64).read_to_string().map_err(|e| e.to_string())
}

/// The catalogue (`plugins/index.json`) as text; the page parses it.
#[tauri::command]
async fn plugins_catalog() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(|| catalog_get("index.json", 500_000)).await.map_err(|e| e.to_string())?
}

/// Downloads one catalogue plugin (`file` must be listed in the catalogue) into the plugins folder and returns its source.
#[tauri::command]
async fn plugin_install(app: AppHandle, file: String) -> Result<String, String> {
    let dir = store_path(&app, "plugins")?;
    tauri::async_runtime::spawn_blocking(move || {
        let _t = track("plugin_install");
        let ok_name = !file.is_empty() && file.len() < 80 && file.ends_with(".js")
            && file.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
            && !file.contains("..");
        if !ok_name { return Err("недопустимое имя файла".to_string()); }
        let idx: serde_json::Value = serde_json::from_str(&catalog_get("index.json", 500_000)?).map_err(|e| e.to_string())?;
        let listed = idx["plugins"].as_array().map(|a| a.iter().any(|p| p["file"].as_str() == Some(file.as_str()))).unwrap_or(false);
        if !listed { return Err("такого плагина нет в каталоге".to_string()); }
        let src = catalog_get(&format!("decor/{file}"), 300_000)?;
        if !src.contains("export default") { return Err("файл не похож на плагин".to_string()); }
        // the catalogue carries the SHA-256 of every file: a file that was changed after the catalogue was written is refused
        if let Some(want) = idx["plugins"].as_array().and_then(|a| a.iter().find(|p| p["file"].as_str() == Some(file.as_str()))).and_then(|p| p["sha256"].as_str()) {
            let got = sha256_hex(src.replace("\r\n", "\n").as_bytes());
            if !got.eq_ignore_ascii_case(want) { return Err("контрольная сумма плагина не совпала с каталогом".to_string()); }
        }
        let _ = std::fs::create_dir_all(&dir);
        std::fs::write(dir.join(&file), &src).map_err(|e| e.to_string())?;
        Ok(src)
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------------- synthetic key presses (for external hotkey tools) ----------------
#[cfg(windows)]
fn vk_code(name: &str) -> Option<(u16, bool)> {
    let n = name.trim().to_ascii_lowercase();
    let plain = |v: u16| Some((v, false));
    let ext = |v: u16| Some((v, true));
    match n.as_str() {
        "ctrl" | "control" => plain(0x11),
        "alt" => plain(0x12),
        "shift" => plain(0x10),
        "win" | "meta" | "cmd" => ext(0x5B),
        "esc" | "escape" => plain(0x1B),
        "space" => plain(0x20),
        "enter" | "return" => plain(0x0D),
        "tab" => plain(0x09),
        "backspace" => plain(0x08),
        "pause" => plain(0x13),
        "capslock" => plain(0x14),
        "scrolllock" => plain(0x91),
        "insert" | "ins" => ext(0x2D),
        "delete" | "del" => ext(0x2E),
        "home" => ext(0x24),
        "end" => ext(0x23),
        "pageup" | "pgup" => ext(0x21),
        "pagedown" | "pgdn" => ext(0x22),
        "left" => ext(0x25),
        "up" => ext(0x26),
        "right" => ext(0x27),
        "down" => ext(0x28),
        s if s.len() == 1 => {
            let c = s.as_bytes()[0];
            if c.is_ascii_lowercase() { plain((c - b'a') as u16 + 0x41) }
            else if c.is_ascii_digit() { plain((c - b'0') as u16 + 0x30) }
            else { None }
        }
        s if s.starts_with('f') => match s[1..].parse::<u16>() {
            Ok(k) if (1..=24).contains(&k) => plain(0x6F + k),
            _ => None,
        },
        _ => None,
    }
}

/// action: "down" | "up" | "tap". Keys go down in the given order and up in reverse.
#[tauri::command]
fn send_key(keys: Vec<String>, action: String) -> Result<(), String> {
    let _t = track("send_key");
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::*;
        if keys.is_empty() || keys.len() > 4 {
            return Err("нужно от 1 до 4 клавиш".into());
        }
        let mut codes = Vec::new();
        for k in &keys {
            codes.push(vk_code(k).ok_or_else(|| format!("неизвестная клавиша: {k}"))?);
        }
        let mk = |(vk, ex): (u16, bool), up: bool| -> INPUT {
            let scan = unsafe { MapVirtualKeyW(vk as u32, 0) } as u16;
            let mut flags = 0u32;
            if up { flags |= KEYEVENTF_KEYUP; }
            if ex { flags |= KEYEVENTF_EXTENDEDKEY; }
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: vk, wScan: scan, dwFlags: flags, time: 0, dwExtraInfo: 0 } },
            }
        };
        let mut inputs: Vec<INPUT> = Vec::new();
        if action != "up" { for c in &codes { inputs.push(mk(*c, false)); } }
        if action != "down" { for c in codes.iter().rev() { inputs.push(mk(*c, true)); } }
        let n = unsafe { SendInput(inputs.len() as u32, inputs.as_ptr(), std::mem::size_of::<INPUT>() as i32) };
        if n as usize != inputs.len() { return Err("Windows не принял нажатие (SendInput)".into()); }
        Ok(())
    }
    #[cfg(not(windows))]
    { let _ = (keys, action); Err("только Windows".into()) }
}

/// Which build this is: "dev" (target\ folder or MINITERM_DATA_DIR set) or "prod", plus version and build time.
#[tauri::command]
fn app_info(app: AppHandle) -> serde_json::Value {
    let exe = std::env::current_exe().ok();
    let p = exe.as_ref().map(|p| p.to_string_lossy().to_lowercase()).unwrap_or_default();
    let dev = std::env::var_os("MINITERM_DATA_DIR").is_some() || p.contains("\\target\\");
    let built = exe
        .and_then(|p| std::fs::metadata(p).ok())
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0);
    serde_json::json!({ "version": app.package_info().version.to_string(), "channel": if dev { "dev" } else { "prod" }, "built": built })
}

// ---------------- self-update from GitHub releases ----------------
const UPDATE_REPO: &str = "vadimmorion-commits/miniterm";

fn is_dev_build() -> bool {
    let p = std::env::current_exe().map(|p| p.to_string_lossy().to_lowercase()).unwrap_or_default();
    std::env::var_os("MINITERM_DATA_DIR").is_some() || p.contains("\\target\\")
}

fn ver_parts(v: &str) -> Vec<u64> {
    v.trim_start_matches(['v', 'V'])
        .split(|c: char| !c.is_ascii_digit())
        .filter(|x| !x.is_empty())
        .map(|x| x.parse().unwrap_or(0))
        .collect()
}

fn is_newer(latest: &str, current: &str) -> bool {
    let (a, b) = (ver_parts(latest), ver_parts(current));
    for i in 0..a.len().max(b.len()) {
        let (x, y) = (a.get(i).copied().unwrap_or(0), b.get(i).copied().unwrap_or(0));
        if x != y { return x > y; }
    }
    false
}

#[derive(serde::Serialize)]
struct UpdInfo { current: String, latest: String, newer: bool, notes: String, asset_url: String, page: String }

fn do_check_update(current: String) -> Result<UpdInfo, String> {
    let url = format!("https://api.github.com/repos/{UPDATE_REPO}/releases/latest");
    let mut resp = ureq::get(&url)
        .header("User-Agent", "MiniTerm-updater")
        .header("Accept", "application/vnd.github+json")
        .config()
        .http_status_as_error(false)
        .timeout_global(Some(std::time::Duration::from_secs(15)))
        .build()
        .call()
        .map_err(|e| format!("нет связи с GitHub: {e}"))?;
    if resp.status().as_u16() == 404 {
        return Err("на GitHub пока нет ни одного релиза".into());
    }
    if !resp.status().is_success() {
        return Err(format!("GitHub ответил {}", resp.status()));
    }
    let text = resp.body_mut().read_to_string().map_err(|e| e.to_string())?;
    let v: serde_json::Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let latest = v["tag_name"].as_str().unwrap_or("").to_string();
    let assets = v["assets"].as_array().cloned().unwrap_or_default();
    let pick = assets
        .iter()
        .find(|a| a["name"].as_str().map(|n| n.eq_ignore_ascii_case("miniterm.exe")).unwrap_or(false))
        .or_else(|| assets.iter().find(|a| a["name"].as_str().map(|n| n.to_lowercase().ends_with(".exe") && !n.to_lowercase().contains("setup")).unwrap_or(false)));
    Ok(UpdInfo {
        newer: !latest.is_empty() && is_newer(&latest, &current),
        current,
        latest,
        notes: v["body"].as_str().unwrap_or("").to_string(),
        asset_url: pick.and_then(|a| a["browser_download_url"].as_str()).unwrap_or("").to_string(),
        page: v["html_url"].as_str().unwrap_or("").to_string(),
    })
}

#[tauri::command]
async fn check_update(app: AppHandle) -> Result<UpdInfo, String> {
    let cur = app.package_info().version.to_string();
    let r = tauri::async_runtime::spawn_blocking(move || do_check_update(cur)).await.map_err(|e| e.to_string())?;
    match &r {
        Ok(i) => ulog(&format!("check: current {} latest {} newer {} asset {}", i.current, i.latest, i.newer, !i.asset_url.is_empty())),
        Err(e) => ulog(&format!("check failed: {e}")),
    }
    r
}

/// Downloads the new exe next to the current one and starts a detached helper that waits for this
/// process to exit, swaps the files and starts the new version. The caller then closes the app normally.
/// The published SHA-256 of a release file: Ok(None) when the release has no such file (older releases), Err when it cannot be read.
fn fetch_sha256(url: &str) -> Result<Option<String>, String> {
    let mut resp = ureq::get(url)
        .header("User-Agent", "MiniTerm-updater")
        .config()
        .http_status_as_error(false)
        .timeout_global(Some(std::time::Duration::from_secs(20)))
        .build()
        .call()
        .map_err(|e| format!("не удалось получить контрольную сумму: {e}"))?;
    let st = resp.status().as_u16();
    if st == 404 {
        return Ok(None);
    }
    if !(200..300).contains(&st) {
        return Err(format!("не удалось получить контрольную сумму (HTTP {st})"));
    }
    let text = resp.body_mut().with_config().limit(4096).read_to_string().map_err(|e| e.to_string())?;
    parse_sha256_text(&text).map(Some)
}

/// `<hex>` or `<hex>  <file name>` (sha256sum format).
fn parse_sha256_text(text: &str) -> Result<String, String> {
    let h = text.split_whitespace().next().unwrap_or("").to_string();
    if h.len() == 64 && h.chars().all(|c| c.is_ascii_hexdigit()) { Ok(h) } else { Err("файл контрольной суммы повреждён".into()) }
}

fn sha256_hex(b: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    Sha256::digest(b).iter().map(|x| format!("{x:02x}")).collect()
}

/// Only a file of OUR repository's releases may be downloaded as an update.
fn update_url_ok(u: &str) -> bool {
    u.starts_with(&format!("https://github.com/{UPDATE_REPO}/releases/download/")) && !u.contains("..") && !u.contains('@')
}

fn do_apply_update(asset_url: String) -> Result<(), String> {
    if is_dev_build() { return Err("dev-сборка не обновляется с GitHub (она пересобирается из исходников)".into()); }
    // only a file of OUR repository's releases: any other address (also from a plugin or a hijacked page) is refused
    if !update_url_ok(&asset_url) {
        return Err("неожиданный адрес обновления".into());
    }
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let new = exe.with_file_name("miniterm.update.exe");
    let old = exe.with_file_name("miniterm.exe.old");
    ulog(&format!("apply: exe {} url {}", exe.display(), asset_url));
    {
        let mut resp = ureq::get(&asset_url)
            .header("User-Agent", "MiniTerm-updater")
            .config()
            .timeout_global(Some(std::time::Duration::from_secs(300)))
            .build()
            .call()
            .map_err(|e| format!("не удалось скачать: {e}"))?;
        let mut rd = resp.body_mut().with_config().limit(300 * 1024 * 1024).reader();
        let mut f = std::fs::File::create(&new).map_err(|e| e.to_string())?;
        std::io::copy(&mut rd, &mut f).map_err(|e| format!("ошибка загрузки: {e}"))?;
    }
    let ok = std::fs::read(&new).map(|b| b.len() > 1_000_000 && b.starts_with(b"MZ")).unwrap_or(false);
    ulog(&format!("downloaded: {} bytes, valid exe {}", std::fs::metadata(&new).map(|m| m.len()).unwrap_or(0), ok));
    if !ok {
        let _ = std::fs::remove_file(&new);
        return Err("скачанный файл не похож на exe".into());
    }
    // integrity: a release that carries `<asset>.sha256` is checked against it (a damaged download or a swapped file is refused)
    match fetch_sha256(&format!("{asset_url}.sha256")) {
        Ok(Some(want)) => {
            let got = sha256_hex(&std::fs::read(&new).map_err(|e| e.to_string())?);
            if !got.eq_ignore_ascii_case(&want) {
                ulog(&format!("SHA-256 mismatch: file {got}, published {want}"));
                let _ = std::fs::remove_file(&new);
                return Err("контрольная сумма скачанного файла не совпала с опубликованной".into());
            }
            ulog("SHA-256 verified");
        }
        Ok(None) => ulog("no .sha256 published for this release: integrity not verified"),
        Err(e) => {
            let _ = std::fs::remove_file(&new);
            return Err(e);
        }
    }
    // Windows lets a running exe be renamed, so the swap is done right here, synchronously: even if the
    // helper below never runs, the next manual start already launches the new version.
    if let Err(e) = std::fs::remove_file(&old) { ulog(&format!("remove old: {e}")); }
    if let Err(e) = std::fs::rename(&exe, &old) {
        ulog(&format!("rename exe->old FAILED: {e}"));
        let _ = std::fs::remove_file(&new);
        return Err(format!("не удалось переименовать текущий exe: {e}"));
    }
    if let Err(e) = std::fs::rename(&new, &exe) {
        ulog(&format!("rename new->exe FAILED: {e}; rolling back"));
        let _ = std::fs::rename(&old, &exe);
        return Err(format!("не удалось поставить новый exe: {e}"));
    }
    ulog("swap done (exe renamed in place); launching the new exe directly");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // the new exe waits for this pid to exit (MINITERM_WAIT_PID) before it opens its window
        let mk = |flags: u32| {
            let mut c = std::process::Command::new(&exe);
            if let Some(d) = exe.parent() { c.current_dir(d); }
            c.env("MINITERM_WAIT_PID", std::process::id().to_string()).creation_flags(flags).spawn()
        };
        // DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP | CREATE_BREAKAWAY_FROM_JOB; fall back if the job forbids breakaway
        match mk(0x0000_0008 | 0x0000_0200 | 0x0100_0000) {
            Ok(c) => ulog(&format!("new exe started (breakaway) pid {}", c.id())),
            Err(e) => {
                ulog(&format!("start with breakaway failed: {e}; retrying without"));
                match mk(0x0000_0008 | 0x0000_0200) {
                    Ok(c) => ulog(&format!("new exe started pid {}", c.id())),
                    Err(e) => ulog(&format!("start new exe FAILED: {e}")),
                }
            }
        }
    }
    Ok(())
}

#[tauri::command]
async fn apply_update(asset_url: String) -> Result<(), String> {
    let r = tauri::async_runtime::spawn_blocking(move || do_apply_update(asset_url)).await.map_err(|e| e.to_string())?;
    if let Err(e) = &r {
        ulog(&format!("apply failed: {e}"));
    }
    r
}

#[tauri::command]
fn downloads_dir() -> Result<String, String> {
    let home = std::env::var("USERPROFILE").map_err(|e| e.to_string())?;
    Ok(format!("{home}{}Downloads", std::path::MAIN_SEPARATOR))
}

#[tauri::command]
fn launch_exe(exe: String) -> Result<(), String> {
    let _t = track("launch_exe");
    let p = Path::new(&exe);
    if !p.is_file() {
        return Err(format!("файл не найден: {exe}"));
    }
    let mut c = std::process::Command::new(p);
    if let Some(d) = p.parent() {
        c.current_dir(d);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x00000008 | 0x00000200); // DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
    }
    c.spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
fn path_exists(path: String) -> bool {
    let _t = track("path_exists");
    Path::new(&path).exists()
}

/// Gives the window an explicit BIG icon (the taskbar uses it) and the same icon as its class icon (what Explorer falls back to when the window
/// does not answer WM_GETICON, e.g. while the UI thread is stuck). tao only sets the small one, so update.log always showed big=false.
#[cfg(windows)]
fn apply_big_icon(h: isize, ic: &tauri::image::Image<'_>) -> bool {
    use std::sync::atomic::{AtomicIsize, Ordering};
    static LAST: AtomicIsize = AtomicIsize::new(0);
    extern "system" {
        fn CreateIcon(inst: isize, w: i32, h: i32, planes: u8, bpp: u8, and_bits: *const u8, xor_bits: *const u8) -> isize;
        fn DestroyIcon(i: isize) -> i32;
        fn SendMessageTimeoutW(h: isize, msg: u32, wp: usize, lp: isize, flags: u32, ms: u32, res: *mut usize) -> isize;
        fn SetClassLongPtrW(h: isize, idx: i32, v: isize) -> usize;
    }
    let mut px = ic.rgba().to_vec();
    let mut mask: Vec<u8> = Vec::with_capacity(px.len() / 4);
    for p in px.chunks_exact_mut(4) {
        mask.push(p[3].wrapping_sub(255)); // inverted alpha, the same way tao builds its icons
        p.swap(0, 2);                      // RGBA -> BGRA
    }
    unsafe {
        let icon = CreateIcon(0, ic.width() as i32, ic.height() as i32, 1, 32, mask.as_ptr(), px.as_ptr());
        if icon == 0 { return false; }
        let mut r = 0usize;
        // WM_SETICON, ICON_BIG; SMTO_ABORTIFHUNG so a stuck UI thread cannot block this watcher
        if SendMessageTimeoutW(h, 0x0080, 1, icon, 2, 500, &mut r) == 0 { return false; } // not sent: the handle is left alone (it may still be delivered)
        SetClassLongPtrW(h, -14, icon); // GCLP_HICON
        let old = LAST.swap(icon, Ordering::Relaxed);
        if old != 0 { DestroyIcon(old); } // the window and the class use the new one now
    }
    true
}

/// Writes to update.log the window's icon handles (WM_GETICON small/big/small2) and the exe's size/mtime at start and whenever the state changes
/// (checked every 20 s). If a handle becomes 0 the window lost its icon; if the handles stay set while the taskbar is blank, it is Explorer's cache.
#[cfg(windows)]
fn icon_watch(w: tauri::WebviewWindow, ic: tauri::image::Image<'static>) {
    extern "system" {
        fn SendMessageTimeoutW(h: isize, msg: u32, wp: usize, lp: isize, flags: u32, ms: u32, res: *mut usize) -> isize;
        fn IsIconic(h: isize) -> i32;
        fn IsWindowVisible(h: isize) -> i32;
    }
    let mut last = String::new();
    let mut n = 0u32;
    loop {
        if let Ok(h) = w.hwnd() {
            let h = h.0 as isize;
            let get = |kind: usize| -> usize { let mut r = 0usize; unsafe { if SendMessageTimeoutW(h, 0x007F, kind, 0, 2, 300, &mut r) == 0 { return usize::MAX; } } r };
            let exe = std::env::current_exe().ok().and_then(|e| std::fs::metadata(e).ok()).map(|m| {
                let t = m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
                format!("{}b@{}", m.len(), t)
            }).unwrap_or_else(|| "exe?".into());
            let st = unsafe { format!("small={} big={} small2={} iconic={} visible={} exe={}", get(0) != 0, get(1) != 0, get(2) != 0, IsIconic(h), IsWindowVisible(h), exe) };
            if st != last || n % 90 == 0 { ulog(&format!("icon: {st}")); }
            // the taskbar sometimes loses the icon under heavy load (Explorer's cache): give the window its icon again whenever its state
            // changes (minimise / restore / show) and every 5 minutes; the same icon again is invisible when nothing was lost
            if st != last || n % 15 == 14 { let _ = w.set_icon(ic.clone()); apply_big_icon(h, &ic); }
            last = st;
        }
        n += 1;
        std::thread::sleep(std::time::Duration::from_secs(20));
    }
}

/// After a self-update the old process spawns the new exe right away; the new one waits here until the old pid is gone.
#[cfg(windows)]
fn wait_for_parent_exit() {
    let Some(pid) = std::env::var("MINITERM_WAIT_PID").ok().and_then(|v| v.parse::<u32>().ok()) else { return };
    std::env::remove_var("MINITERM_WAIT_PID");
    extern "system" {
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> isize;
        fn WaitForSingleObject(h: isize, ms: u32) -> u32;
        fn CloseHandle(h: isize) -> i32;
    }
    unsafe {
        let h = OpenProcess(0x0010_0000 /* SYNCHRONIZE */, 0, pid);
        if h != 0 {
            let r = WaitForSingleObject(h, 30_000);
            CloseHandle(h);
            WAITED.store(r as u64 + 1, std::sync::atomic::Ordering::Relaxed);
        }
    }
}
#[cfg(not(windows))]
fn wait_for_parent_exit() {}

fn main() {
    wait_for_parent_exit();
    std::panic::set_hook(Box::new(|info| hlog(&format!("PANIC: {info}"))));
    tauri::Builder::default()
        .manage(Ptys::default())
        .manage(db::Dbs::default())
        .setup(|app| {
            if let Ok(p) = store_path(app.handle(), "hang.log") { let _ = HANG_LOG.set(p); }
            ulog(&format!("startup: v{} exe {}", app.package_info().version, std::env::current_exe().map(|p| p.display().to_string()).unwrap_or_default()));
            let w = WAITED.load(std::sync::atomic::Ordering::Relaxed);
            if w > 0 { ulog(&format!("  started by self-update, waited for the old process (wait result {})", w - 1)); }
            if let Ok(e) = std::env::current_exe() {
                for n in ["miniterm.update.exe", "miniterm.exe.old"] {
                    let f = e.with_file_name(n);
                    if f.exists() { ulog(&format!("  leftover: {n} {} bytes", std::fs::metadata(&f).map(|m| m.len()).unwrap_or(0))); }
                }
            }
            // set the taskbar / title-bar icon explicitly: after an automatic start (e.g. right after a self-update) Windows sometimes
            // had not read the icon from the exe yet and showed a blank one
            if let (Some(w), Some(ic)) = (app.get_webview_window("main"), app.default_window_icon()) {
                let ic = tauri::image::Image::new_owned(ic.rgba().to_vec(), ic.width(), ic.height());
                let _ = w.set_icon(ic.clone());
                let w2 = w.clone();
                let ic2 = ic.clone();
                std::thread::spawn(move || { std::thread::sleep(std::time::Duration::from_secs(3)); let _ = w2.set_icon(ic2); });
                // log what Windows reports (and give the icon back on state changes) for the window icon, to see when and why the taskbar icon goes blank
                #[cfg(windows)]
                {
                    let w4 = w.clone();
                    let ic4 = ic.clone();
                    std::thread::spawn(move || icon_watch(w4, ic4));
                }
            }
            start_watchdog(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![bundled::bundled_plugins, bundled::bundled_plugin_set, git::git_overview, git::git_file_diff, git::git_history, git::git_commit_files, git::git_commit_diff, git::git_remote_check, git::git_commit, git::git_push, layout::layout_list, layout::layout_set, layout::sticky_guard, svc::ci_commit, admin::admin_tab_prepare, shells::shells_list, pty_spawn, pty_write, pty_resize, pty_kill, read_history, list_dir, search_paths, list_dir_meta, dir_size, stt_post, known_dirs, fs_stat, clip_write, open_default, fs_delete, preview_file, fs_transfer, fs_trash, fs_rename, fs_mkdir, git_branch, read_text_file, parquet_read, http_request, store_read, store_write, fs_extract, fs_copy_tree, fs_copy_file, fs_read_text, fs_write_text, fs_find, fs_temp_dir, fs_remove_temp, fs_compare, fs_copy_files, plugins_read, plugins_dir, plugins_catalog, plugin_install, launch_exe, path_exists, downloads_dir, send_key, app_info, check_update, apply_update, ps_colors_write, debug_log, js_beat, db::db_connect, db::db_disconnect, db::db_schema, db::db_query, db::db_exec_tx, db::db_cred_set, db::db_cred_has, db::db_export_secrets, db::db_import_secrets, db::db_cred_apply, db::db_import_done, db::db_cred_del, keys::key_set, keys::key_hint, keys::key_del, keys::key_probe, keys::key_unbind, keys::key_scan_file, keys::key_import_file, keys::keys_export, keys::keys_import, db::write_downloads, db::read_file_bytes, db::db_list_dbs, local_stt::local_stt_status, local_stt::local_stt_install, local_stt::local_stt_remove, local_stt::local_stt_url, svc::proc_list, svc::proc_kill, svc::exe_info, svc::ci_status])
        .build(tauri::generate_context!())
        .expect("error while building app")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                layout::sticky_guard(false);
                let state: State<Ptys> = app.state();
                if let Ok(map) = state.0.try_lock() {
                    for p in map.values() {
                        let _ = p.tx.send(Msg::Kill);
                    }
                }
                // give the pty threads a moment to end the shells before the process goes away
                std::thread::sleep(std::time::Duration::from_millis(400));
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A scratch folder under the system temp dir that is removed when the test ends (also when it fails).
    struct Tmp(PathBuf);
    impl Tmp {
        fn new(tag: &str) -> Tmp {
            let n = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
            let p = std::env::temp_dir().join(format!("miniterm-test-{tag}-{n}"));
            std::fs::create_dir_all(&p).unwrap();
            Tmp(p)
        }
        fn p(&self, rel: &str) -> PathBuf {
            self.0.join(rel)
        }
        fn s(&self, rel: &str) -> String {
            self.p(rel).to_string_lossy().into_owned()
        }
        fn write(&self, rel: &str, text: &str) {
            let f = self.p(rel);
            if let Some(d) = f.parent() {
                std::fs::create_dir_all(d).unwrap();
            }
            std::fs::write(f, text).unwrap();
        }
    }
    impl Drop for Tmp {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    // ---------- keys in stt_post ----------
    #[test]
    fn cred_references_are_replaced_and_checked() {
        let mut seen = Vec::new();
        let mut r = |id: &str| -> Result<String, String> { seen.push(id.to_string()); Ok(format!("KEY<{id}>")) };
        assert_eq!(subst_creds("Bearer {{cred:stt-a1}}", &mut r).unwrap(), "Bearer KEY<stt-a1>");
        assert_eq!(subst_creds("{{cred:stt-a}}:{{cred:stt-b.2}}", &mut r).unwrap(), "KEY<stt-a>:KEY<stt-b.2>");
        assert_eq!(subst_creds("no references here", &mut r).unwrap(), "no references here");
        assert_eq!(seen, vec!["stt-a1", "stt-a", "stt-b.2"]);
        // only STT keys may be asked for: a provider key, a DB password or a made-up id is refused, and nothing is looked up
        let mut never = |_: &str| -> Result<String, String> { panic!("must not be resolved") };
        for bad in ["{{cred:acme.k1}}", "{{cred:stt-a b}}", "{{cred:stt-a}", "{{cred:}}", "{{cred:stt-../x}}", "{{cred:stt-a\"}}"] {
            assert!(subst_creds(bad, &mut never).is_err(), "{bad}");
        }
        let long = format!("{{{{cred:stt-{}}}}}", "a".repeat(100));
        assert!(subst_creds(&long, &mut never).is_err());
        let mut fail = |_: &str| -> Result<String, String> { Err("нет ключа".into()) };
        assert_eq!(subst_creds("{{cred:stt-x}}", &mut fail).unwrap_err(), "нет ключа");
    }

    #[test]
    fn secrets_are_scrubbed_from_answers() {
        let k = vec!["gsk_SECRET1234".to_string(), String::new()];
        assert_eq!(scrub_secrets("bad key gsk_SECRET1234 for gsk_SECRET1234", &k), "bad key *** for ***");
        assert_eq!(scrub_secrets("nothing", &k), "nothing");
    }

    // ---------- update integrity ----------
    #[test]
    fn update_address_must_be_our_release_file() {
        let ok = format!("https://github.com/{UPDATE_REPO}/releases/download/v1.2.3/miniterm.exe");
        assert!(update_url_ok(&ok));
        for bad in [
            "https://github.com/evil/miniterm/releases/download/v1/miniterm.exe",
            &format!("http://github.com/{UPDATE_REPO}/releases/download/v1/m.exe"),
            &format!("https://github.com.evil.example/{UPDATE_REPO}/releases/download/v1/m.exe"),
            &format!("https://github.com/{UPDATE_REPO}/releases/download/../../../x"),
            &format!("https://github.com/{UPDATE_REPO}/releases/download/v1/m.exe@evil.example"),
            &format!("https://github.com/{UPDATE_REPO}/archive/main.zip"),
            "",
        ] {
            assert!(!update_url_ok(bad), "{bad}");
        }
    }

    #[test]
    fn sha256_matches_known_vector_and_file_format_is_checked() {
        assert_eq!(sha256_hex(b"abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
        let h = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        assert_eq!(parse_sha256_text(h).unwrap(), h);
        assert_eq!(parse_sha256_text(&format!("{h}  miniterm.exe\n")).unwrap(), h);
        assert_eq!(parse_sha256_text(&format!("{h} *miniterm.exe\r\n")).unwrap(), h);
        for bad in ["", "zz", &h[..63], &format!("{h}0"), "<html>404</html>", &h.replace('b', "g")] {
            assert!(parse_sha256_text(bad).is_err(), "{bad}");
        }
        // a changed byte changes the sum
        assert_ne!(sha256_hex(b"abd"), sha256_hex(b"abc"));
    }

    #[test]
    fn version_comparison() {
        assert!(is_newer("v0.7.10", "0.7.9"));
        assert!(is_newer("1.0.0", "0.99.99"));
        assert!(!is_newer("0.7.9", "0.7.9"));
        assert!(!is_newer("0.7.8", "0.7.9"));
        assert!(is_newer("0.8", "0.7.9"));
        assert!(!is_newer("0.7", "0.7.0"));
        assert!(!is_newer("", "0.7.0"));
    }

    // ---------- small codecs ----------
    #[test]
    fn base64_roundtrip() {
        for n in 0..40usize {
            let d: Vec<u8> = (0..n).map(|i| (i * 37 + 11) as u8).collect();
            assert_eq!(b64_decode(&b64(&d)).unwrap(), d, "len {n}");
        }
        assert_eq!(b64(b"Man"), "TWFu");
        assert_eq!(b64(b"Ma"), "TWE=");
        assert!(b64_decode("@@@").is_err());
        assert_eq!(b64_decode("TW\nFu\r\n").unwrap(), b"Man");
    }

    #[test]
    fn text_decoding() {
        assert_eq!(decode_text("привет".as_bytes()), "привет");
        assert_eq!(decode_text(b"\xEF\xBB\xBFabc"), "abc");
        // cp1251 «Привет»
        assert_eq!(decode_text(&[0xCF, 0xF0, 0xE8, 0xE2, 0xE5, 0xF2]), "Привет");
        // a UTF-8 character cut at the end of a preview is not a reason to fall back to cp1251
        let cut = &"абв".as_bytes()[..5];
        assert!(decode_text(cut).starts_with("аб"));
    }

    #[test]
    fn csv_line_split() {
        assert_eq!(split_csv_line("a,b,c", ','), vec!["a", "b", "c"]);
        assert_eq!(split_csv_line("\"a,b\",c", ','), vec!["a,b", "c"]);
        assert_eq!(split_csv_line("\"he said \"\"hi\"\"\",x", ','), vec!["he said \"hi\"", "x"]);
        assert_eq!(split_csv_line("a;;b", ';'), vec!["a", "", "b"]);
        assert_eq!(split_csv_line("", ','), vec![""]);
    }

    // ---------- the explorer's file operations ----------
    #[test]
    fn free_names_never_overwrite() {
        let t = Tmp::new("free");
        t.write("a.txt", "1");
        assert_eq!(free_name(&t.0, "b.txt"), t.p("b.txt"));
        assert_eq!(free_name(&t.0, "a.txt"), t.p("a (2).txt"));
        t.write("a (2).txt", "2");
        assert_eq!(free_name(&t.0, "a.txt"), t.p("a (3).txt"));
        std::fs::create_dir(t.p("dir")).unwrap();
        assert_eq!(free_name(&t.0, "dir"), t.p("dir (2)"));
    }

    #[test]
    fn mkdir_and_rename_validate_names() {
        let t = Tmp::new("mk");
        let a = fs_mkdir(t.s(""), "Новая папка".into()).unwrap();
        let b = fs_mkdir(t.s(""), "Новая папка".into()).unwrap();
        assert!(a.ends_with("Новая папка") && b.ends_with("Новая папка (2)"));
        assert!(Path::new(&a).is_dir() && Path::new(&b).is_dir());
        for bad in ["", "a/b", "a\\b", "a:b", "a*", "a?", "a\"", "a<", "a>", "a|"] {
            assert!(fs_mkdir(t.s(""), bad.into()).is_err(), "mkdir {bad}");
            assert!(fs_rename(a.clone(), bad.into()).is_err(), "rename {bad}");
        }
        t.write("f.txt", "x");
        let r = fs_rename(t.s("f.txt"), "g.txt".into()).unwrap();
        assert!(r.ends_with("g.txt") && Path::new(&r).is_file() && !t.p("f.txt").exists());
        t.write("h.txt", "y");
        assert!(fs_rename(t.s("g.txt"), "h.txt".into()).unwrap_err().contains("уже существует"));
        assert_eq!(std::fs::read_to_string(t.p("h.txt")).unwrap(), "y");
        // the same name: nothing happens; only the letter case changes: allowed
        assert_eq!(fs_rename(t.s("g.txt"), "g.txt".into()).unwrap(), t.s("g.txt"));
        assert!(fs_rename(t.s("g.txt"), "G.txt".into()).is_ok());
    }

    #[test]
    fn transfer_copies_moves_and_keeps_both_on_a_clash() {
        let t = Tmp::new("xfer");
        t.write("src/a.txt", "A");
        t.write("src/sub/b.txt", "B");
        t.write("dst/a.txt", "OLD");
        std::fs::create_dir_all(t.p("dst")).unwrap();
        let out = fs_transfer_blocking(vec![t.s("src/a.txt"), t.s("src/sub")], t.s("dst"), false).unwrap();
        assert_eq!(out.len(), 2);
        assert_eq!(std::fs::read_to_string(t.p("dst/a.txt")).unwrap(), "OLD");        // not overwritten
        assert_eq!(std::fs::read_to_string(t.p("dst/a (2).txt")).unwrap(), "A");      // the copy got a new name
        assert_eq!(std::fs::read_to_string(t.p("dst/sub/b.txt")).unwrap(), "B");
        assert!(t.p("src/a.txt").exists());                                           // a copy leaves the source
        // move
        let out = fs_transfer_blocking(vec![t.s("src/sub")], t.s("dst"), true).unwrap();
        assert!(out[0].ends_with("sub (2)"));
        assert!(!t.p("src/sub").exists() && t.p("dst/sub (2)/b.txt").exists());
        // into the same folder: nothing to do
        assert!(fs_transfer_blocking(vec![t.s("dst/a.txt")], t.s("dst"), true).unwrap().is_empty());
        // a folder into itself, a missing target folder
        assert!(fs_transfer_blocking(vec![t.s("dst")], t.s("dst/sub"), false).unwrap_err().contains("саму в себя"));
        assert!(fs_transfer_blocking(vec![t.s("dst")], t.s("dst/sub")+"x", false).unwrap_err().contains("не папка"));
        assert!(fs_transfer_blocking(vec![t.s("src")], t.s("src/x"), true).is_err());
    }

    #[test]
    fn delete_removes_files_and_folders_and_reports_the_path_on_failure() {
        let t = Tmp::new("del");
        t.write("a.txt", "1");
        t.write("d/x/y.txt", "2");
        fs_delete_blocking(vec![t.s("a.txt"), t.s("d")]).unwrap();
        assert!(!t.p("a.txt").exists() && !t.p("d").exists());
        let e = fs_delete_blocking(vec![t.s("missing.txt")]).unwrap_err();
        assert!(e.contains("missing.txt"), "{e}");
    }

    #[test]
    fn listing_puts_folders_first_and_sorts_ignoring_case() {
        let t = Tmp::new("ls");
        t.write("b.txt", ""); t.write("A.txt", ""); t.write("c/x.txt", ""); t.write("Z/y.txt", "");
        let l = list_dir_blocking(t.s("")).unwrap();
        let names: Vec<_> = l.iter().map(|e| e.name.as_str()).collect();
        assert_eq!(names, vec!["c", "Z", "A.txt", "b.txt"]);
        assert!(l[0].dir && !l[2].dir);
        assert!(list_dir_blocking(t.s("nope")).is_err());
        let m = list_dir_meta_blocking(t.s("")).unwrap();
        assert_eq!(m.len(), 4);
    }

    /// A junction to a parent folder: shown as a folder, but never followed by copy / compare (an endless copy otherwise).
    #[test]
    fn junctions_are_folders_in_listings_and_not_followed_by_copies() {
        let t = Tmp::new("junc");
        t.write("real/file.txt", "F");
        let link = t.p("real/loop");
        let ok = std::process::Command::new("cmd").args(["/C", "mklink", "/J", &link.to_string_lossy(), &t.s("real")]).output().map(|o| o.status.success()).unwrap_or(false);
        if !ok { eprintln!("mklink /J not available, skipped"); return; }
        let l = list_dir_blocking(t.s("real")).unwrap();
        assert!(l.iter().find(|e| e.name == "loop").unwrap().dir, "a junction is a folder for the user");
        let mut n = 0;
        copy_tree(&t.p("real"), &t.p("copy"), &|_, _| false, &mut n).unwrap();
        assert_eq!(n, 1);
        assert!(t.p("copy/file.txt").exists() && !t.p("copy/loop").exists());
        let mut v = vec![];
        walk_files(&t.p("real"), &t.p("real"), &mut v);
        assert_eq!(v, vec![PathBuf::from("file.txt")]);
        // remove the junction itself first so that cleanup never touches the target through it
        std::fs::remove_dir(&link).unwrap();
        assert!(t.p("real/file.txt").exists());
    }

    #[test]
    fn copy_of_a_folder_into_itself_is_refused() {
        let t = Tmp::new("self");
        t.write("a/f.txt", "1");
        assert!(copy_any(&t.p("a"), &t.p("a/inner")).is_err());
        assert!(!t.p("a/inner").exists());
    }

    #[test]
    fn copy_files_refuses_paths_that_leave_the_root() {
        let t = Tmp::new("cf");
        t.write("src/ok.txt", "ok"); t.write("secret.txt", "S");
        let run = |rels: Vec<&str>, bk: Option<String>| tauri::async_runtime::block_on(fs_copy_files(t.s("src"), t.s("dst"), rels.into_iter().map(String::from).collect(), bk));
        for bad in ["../secret.txt", "..\\secret.txt", "\\secret.txt", "/secret.txt", "a/../../secret.txt", "C:\\Windows\\x", "a//b", ""] {
            assert!(run(vec![bad], None).is_err(), "{bad}");
        }
        assert!(!t.p("dst").exists() || std::fs::read_dir(t.p("dst")).unwrap().next().is_none());
        assert_eq!(run(vec!["ok.txt"], None).unwrap(), vec!["ok.txt"]);
        // a replaced file is saved to the backup folder first
        t.write("src/ok.txt", "NEW");
        run(vec!["ok.txt"], Some(t.s("bk"))).unwrap();
        assert_eq!(std::fs::read_to_string(t.p("bk/ok.txt")).unwrap(), "ok");
        assert_eq!(std::fs::read_to_string(t.p("dst/ok.txt")).unwrap(), "NEW");
    }

    #[test]
    fn compare_reports_new_changed_and_same() {
        let t = Tmp::new("cmp");
        t.write("stage/same.txt", "1"); t.write("stage/chg.txt", "NEW"); t.write("stage/new.txt", "n"); t.write("stage/d/deep.txt", "x");
        t.write("target/same.txt", "1"); t.write("target/chg.txt", "OLD");
        let r = tauri::async_runtime::block_on(fs_compare(t.s("stage"), t.s("target"))).unwrap();
        let st = |rel: &str| r.iter().find(|f| f.rel == rel).map(|f| f.status.clone()).unwrap();
        assert_eq!(st("same.txt"), "same");
        assert_eq!(st("chg.txt"), "changed");
        assert_eq!(st("new.txt"), "new");
        assert_eq!(st("d/deep.txt"), "new");
    }

    #[test]
    fn atomic_write_keeps_a_backup_except_for_the_light_snapshot() {
        let t = Tmp::new("atomic");
        let f = t.p("layout.json");
        write_atomic(&f, "v1").unwrap();
        assert!(!f.with_extension("bak").exists());
        write_atomic(&f, "v2").unwrap();
        assert_eq!(std::fs::read_to_string(&f).unwrap(), "v2");
        assert_eq!(std::fs::read_to_string(f.with_extension("bak")).unwrap(), "v1");
        assert!(!f.with_extension("tmp").exists(), "no temp file is left behind");
        let s = t.p("screens.json");
        write_atomic(&s, "a").unwrap(); write_atomic(&s, "b").unwrap();
        assert_eq!(std::fs::read_to_string(&s).unwrap(), "b");
        assert!(!s.with_extension("bak").exists());
    }

    #[test]
    fn recycle_bin_only_for_local_fixed_drives_and_short_paths() {
        let t = Tmp::new("rb");
        assert!(can_recycle(&t.s("x.txt")), "the temp folder is on a local drive");
        assert!(can_recycle(&t.s("x.txt").replace('\\', "/")), "forward slashes are accepted");
        assert!(!can_recycle("\\\\server\\share\\file.txt"));
        assert!(!can_recycle("relative\\file.txt"));
        assert!(!can_recycle("C:"));
        assert!(!can_recycle(""));
        assert!(!can_recycle(&format!("C:\\{}", "a".repeat(260))));
    }

    #[test]
    fn trash_refuses_paths_it_could_only_delete_for_good() {
        let e = fs_trash(vec!["\\\\server\\share\\file.txt".into()]).unwrap_err();
        assert!(e.contains("в корзину нельзя"), "{e}");
        assert!(fs_trash(vec![]).is_ok());
    }

    #[test]
    fn same_bytes_compares_content_not_size() {
        let t = Tmp::new("same");
        t.write("a", "hello"); t.write("b", "hello"); t.write("c", "hellO");
        assert!(same_bytes(&t.p("a"), &t.p("b")));
        assert!(!same_bytes(&t.p("a"), &t.p("c")));
        assert!(!same_bytes(&t.p("a"), &t.p("missing")));
    }

    // ---------- secrets in the Windows credential store (real store, test ids, removed at the end) ----------
    struct CredGuard(Vec<String>);
    impl Drop for CredGuard {
        fn drop(&mut self) {
            for id in &self.0 {
                db::db_cred_del(id.clone());
            }
        }
    }
    fn test_id(tag: &str) -> String {
        let n = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
        format!("e2etest-{tag}-{n}")
    }

    #[test]
    fn db_passwords_survive_export_and_import_through_rust_only() {
        let (a, b, c) = (test_id("a"), test_id("b"), test_id("c"));
        let _g = CredGuard(vec![a.clone(), b.clone(), c.clone()]);
        db::db_cred_set(a.clone(), "pw-of-a-Ü".into()).unwrap();
        db::db_cred_set(b.clone(), "pw-of-b".into()).unwrap();
        let blob = tauri::async_runtime::block_on(db::db_export_secrets(vec![a.clone(), b.clone(), "no-such-connection".into()], "long-enough-pass".into())).unwrap();
        assert!(!blob.contains("pw-of-a") && blob.chars().all(|c| c.is_ascii_hexdigit()), "only hex of encrypted bytes comes back");
        assert!(tauri::async_runtime::block_on(db::db_export_secrets(vec![a.clone()], "short".into())).is_err());
        // wrong password / damaged file
        assert!(tauri::async_runtime::block_on(db::db_import_secrets(blob.clone(), "wrong-password".into())).is_err());
        assert!(tauri::async_runtime::block_on(db::db_import_secrets("zz".into(), "long-enough-pass".into())).is_err());
        let (token, mut ids) = tauri::async_runtime::block_on(db::db_import_secrets(blob, "long-enough-pass".into())).unwrap();
        ids.sort();
        let mut want = vec![a.clone(), b.clone()];
        want.sort();
        assert_eq!(ids, want, "a connection without a stored password is not in the file");
        // the passwords are applied under NEW ids, by token: the page never sees them
        db::db_cred_apply(token.clone(), a.clone(), c.clone()).unwrap();
        assert_eq!(db::cred_secret(&c).as_deref(), Some("pw-of-a-Ü"));
        assert!(db::db_cred_apply("bad-token".into(), a.clone(), c.clone()).is_err());
        assert!(db::db_cred_apply(token.clone(), "not-in-file".into(), c.clone()).is_err());
        db::db_import_done(token.clone());
        assert!(db::db_cred_apply(token, a, c).is_err(), "a finished import cannot be applied again");
    }

    #[test]
    fn stt_key_is_substituted_from_the_store_and_cleaned_from_the_answer() {
        let id = test_id("stt");
        let key_id = format!("stt-{id}");
        let _g = CredGuard(vec![key_id.clone()]);
        db::db_cred_set(key_id.clone(), "gsk_REALSECRET".into()).unwrap();
        let mut seen = Vec::new();
        let h = subst_creds(&format!("Bearer {{{{cred:{key_id}}}}}"), &mut |i| { let k = db::cred_secret(i).ok_or("нет ключа")?; seen.push(k.clone()); Ok(k) }).unwrap();
        assert_eq!(h, "Bearer gsk_REALSECRET");
        assert_eq!(scrub_secrets("invalid key gsk_REALSECRET", &seen), "invalid key ***");
        assert!(subst_creds("{{cred:stt-never-saved-key}}", &mut |i| db::cred_secret(i).ok_or("нет ключа".to_string())).is_err());
    }

    #[test]
    fn a_key_is_bound_to_the_host_of_its_first_request() {
        struct Unbind(String);
        impl Drop for Unbind { fn drop(&mut self) { keys::key_unbind(self.0.clone()); } }   // the binding lives in the key store, not in the DB one
        let id = test_id("host");
        let _g = Unbind(id.clone());
        assert!(keys::bind_host(&id, "https://api.example.com/v1/models").is_ok());
        assert!(keys::bind_host(&id, "https://API.EXAMPLE.COM:8443/other").is_ok(), "same host: case and port do not matter");
        let e = keys::bind_host(&id, "https://evil.example/v1").unwrap_err();
        assert!(e.contains("привязан"), "{e}");
        assert!(keys::bind_host(&id, "https://api.example.com.evil.example/").is_err(), "a look-alike host is another host");
        keys::key_unbind(id.clone());
        assert!(keys::bind_host(&id, "https://evil.example/v1").is_ok(), "after unbinding the next host is bound afresh");
        assert!(keys::bind_host(&id, "ftp://x").is_err());
    }
}
