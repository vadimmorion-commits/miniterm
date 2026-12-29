//! "Tab as administrator": the shell is elevated by Windows' own `sudo`, inside an ordinary MiniTerm tab.
//! If sudo is off (or in another mode) a hidden elevated helper switches it on and puts the previous setting back
//! as soon as the elevated shell has started, was refused, or nothing happened for 3 minutes.
//! Nothing elevated is read from a user-writable file: the helper gets its script on the command line.
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use windows_sys::Win32::System::Registry::{RegGetValueW, HKEY_LOCAL_MACHINE, RRF_RT_REG_DWORD};
use windows_sys::Win32::System::SystemInformation::GetSystemDirectoryW;
use windows_sys::Win32::UI::Shell::ShellExecuteW;

/// The value of "Enabled" that means sudo runs in the same window.
const INLINE: u32 = 3;
const HELPER_WAIT_S: u64 = 180;

static BUSY: AtomicBool = AtomicBool::new(false);
static STARTED: Mutex<Option<Instant>> = Mutex::new(None);

fn wide(s: &str) -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() }

fn sudo_mode() -> u32 {
    let key = wide("SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Sudo");
    let name = wide("Enabled");
    let mut data = 0u32;
    let mut size = 4u32;
    let r = unsafe { RegGetValueW(HKEY_LOCAL_MACHINE, key.as_ptr(), name.as_ptr(), RRF_RT_REG_DWORD, std::ptr::null_mut(), &mut data as *mut u32 as *mut _, &mut size) };
    if r == 0 { data } else { 0 }
}

fn system_dir() -> String {
    let mut buf = [0u16; 260];
    let n = unsafe { GetSystemDirectoryW(buf.as_mut_ptr(), buf.len() as u32) } as usize;
    if n == 0 || n >= buf.len() { "C:\\Windows\\System32".into() } else { String::from_utf16_lossy(&buf[..n]) }
}

fn quote(s: &str) -> String { format!("'{}'", s.replace('\'', "''")) }

/// The `sudo config --enable` word that restores a given registry value.
fn mode_word(mode: u32) -> &'static str {
    match mode { 1 => "forceNewWindow", 2 => "disableInput", 3 => "normal", _ => "disable" }
}

fn helper_script(sudo: &str, marker: &str, previous: u32, wait_s: u64) -> String {
    let (sudo, marker) = (quote(sudo), quote(marker));
    format!(
        "try {{ & {sudo} config --enable normal | Out-Null; $end = (Get-Date).AddSeconds({wait_s}); while ((Get-Date) -lt $end -and -not (Test-Path -LiteralPath {marker})) {{ Start-Sleep -Milliseconds 300 }} }} finally {{ & {sudo} config --enable {} | Out-Null; Remove-Item -LiteralPath {marker} -ErrorAction SilentlyContinue }}",
        mode_word(previous)
    )
}

/// In the elevated shell an agent's name answers with a warning instead of starting it: a guard against doing it by habit,
/// not a lock (a full path still works). Names come from the page: anything unusual is dropped, never quoted into an elevated line.
fn agent_guard(agents: &[String], lang: &str) -> String {
    let names: Vec<String> = agents.iter()
        .filter(|n| !n.is_empty() && n.len() <= 40 && n.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c)))
        .map(|n| quote(n)).collect();
    if names.is_empty() { return String::new(); }
    let msg = match lang {
        "uk" => "Це вкладка адміністратора: запустіть агента у звичайній вкладці.",
        "en" => "This is an administrator tab: start the agent in an ordinary tab.",
        _ => "Это вкладка администратора: запустите агента в обычной вкладке.",
    };
    format!(
        "; foreach ($n in {}) {{ Remove-Item ('Alias:' + $n) -ErrorAction SilentlyContinue; Set-Item ('function:global:' + $n) {{ Write-Host {} -ForegroundColor Yellow }} }}",
        names.join(","), quote(msg)
    )
}

/// The line typed into the new tab. The elevated shell marks its start (so sudo can be switched back) and shows [ADMIN] in the prompt.
/// Single quotes only: nothing here depends on how sudo re-quotes its arguments.
fn tab_command(shell: &str, marker: Option<&str>, guard: &str) -> String {
    let mark = marker.map(|m| format!("New-Item -ItemType File -Force -Path {} | Out-Null", quote(m)));
    let mut inner = String::from("Clear-Host; function global:prompt { '[ADMIN] ' + $PWD.Path + '> ' }");
    inner.push_str(guard);
    if let Some(m) = &mark { inner = format!("{m}; {inner}"); }
    let mut line = format!("sudo.exe {shell} -NoLogo -NoExit -Command {}", quote(&inner));
    // refused or failed: tell the helper not to wait
    if let Some(m) = &mark { line.push_str(&format!("; if ($LASTEXITCODE -ne 0) {{ {m} }}")); }
    line
}

fn encode(script: &str) -> String {
    let utf16: Vec<u8> = script.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
    super::b64(&utf16)
}

fn shell_name() -> &'static str {
    let found = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).any(|d| std::fs::symlink_metadata(d.join("pwsh.exe")).is_ok())).unwrap_or(false);
    if found { "pwsh" } else { "powershell" }
}

fn prepare(guard: String) -> Result<String, String> {
    let sys = system_dir();
    let sudo = format!("{sys}\\sudo.exe");
    if !std::path::Path::new(&sudo).is_file() {
        return Err("В этой Windows нет sudo (нужна Windows 11 24H2 или новее)".into());
    }
    let previous = sudo_mode();
    let recently = STARTED.lock().unwrap().map(|t| t.elapsed() < Duration::from_secs(HELPER_WAIT_S + 20)).unwrap_or(false);
    if previous == INLINE {
        // on because our helper has not switched it back yet: a second tab would race with it
        if recently { return Err("Вкладка от администратора уже открывается, подождите несколько секунд".into()); }
        return Ok(tab_command(shell_name(), None, &guard));
    }
    let marker = std::env::temp_dir().join(format!("miniterm-sudo-{}-{}.flag", std::process::id(), super::epoch_ms())).to_string_lossy().into_owned();
    let ps = format!("{sys}\\WindowsPowerShell\\v1.0\\powershell.exe");
    let args = format!("-NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand {}", encode(&helper_script(&sudo, &marker, previous, HELPER_WAIT_S)));
    let (op, file, params, dir) = (wide("runas"), wide(&ps), wide(&args), wide(&sys));
    let r = unsafe { ShellExecuteW(std::ptr::null_mut(), op.as_ptr(), file.as_ptr(), params.as_ptr(), dir.as_ptr(), 0) } as isize;
    if r <= 32 {
        // 5 = the user answered "No": nothing was changed, nothing to report
        return if r == 5 { Ok(String::new()) } else { Err(format!("не удалось запустить с правами администратора (код {r})")) };
    }
    let t = Instant::now();
    while sudo_mode() != INLINE {
        if t.elapsed() > Duration::from_secs(20) {
            let _ = std::fs::write(&marker, b""); // let the helper restore and quit
            return Err("Windows не включила sudo (возможно, это запрещено политикой)".into());
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    *STARTED.lock().unwrap() = Some(Instant::now());
    Ok(tab_command(shell_name(), Some(&marker), &guard))
}

/// Returns the command to type into a new tab; empty when the user declined the Windows prompt.
#[tauri::command]
pub async fn admin_tab_prepare(agents: Vec<String>, lang: String) -> Result<String, String> {
    let guard = agent_guard(&agents, &lang);
    if BUSY.swap(true, Ordering::SeqCst) {
        return Err("Вкладка от администратора уже открывается, подождите несколько секунд".into());
    }
    let r = tauri::async_runtime::spawn_blocking(move || prepare(guard)).await.map_err(|e| e.to_string());
    BUSY.store(false, Ordering::SeqCst);
    r?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn helper_restores_the_previous_mode_even_after_a_failure() {
        let s = helper_script("C:\\w\\sudo.exe", "C:\\t\\o'k.flag", 0, 5);
        assert!(s.contains("finally { & 'C:\\w\\sudo.exe' config --enable disable"));
        assert!(s.contains("'C:\\t\\o''k.flag'"));
        assert_eq!(mode_word(1), "forceNewWindow");
        assert_eq!(mode_word(2), "disableInput");
    }

    #[test]
    fn guard_takes_plain_names_only() {
        let g = agent_guard(&["claude".into(), "x'; calc".into(), "a b".into(), "free-pi-cli".into()], "en");
        assert!(g.contains("foreach ($n in 'claude','free-pi-cli')"));
        assert!(!g.contains("calc") && !g.contains('"'));
        assert!(agent_guard(&[], "en").is_empty());
    }

    #[test]
    fn typed_line_marks_start_and_refusal() {
        let c = tab_command("pwsh", Some("C:\\t\\a.flag"), "");
        assert!(c.starts_with("sudo.exe pwsh -NoLogo -NoExit -Command 'New-Item"));
        assert!(c.contains("; if ($LASTEXITCODE -ne 0) { New-Item"));
        assert!(!c.contains('"'));
        assert!(!tab_command("pwsh", None, "").contains("New-Item"));
    }
}
