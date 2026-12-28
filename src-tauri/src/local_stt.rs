//! Optional local speech recognition: a separate program (addons/local-stt, GPL-3.0) with the TinyASR model. Nothing is
//! downloaded until the user presses "Install"; "Remove" deletes the whole folder. MiniTerm talks to it over 127.0.0.1.
use std::io::{BufRead, BufReader};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Manager};

const EXE: &str = "tinyasr-server.exe";
const MODEL: &str = "en-ru-uk.tzf.gz";
const VAD: &str = "silero_vad.onnx.gz";

/// (file, address, SHA-256). Every file is pinned: anything else is refused.
fn files() -> [(&'static str, String, &'static str); 4] {
    let model = "https://raw.githubusercontent.com/dkaraush/tinyasr/39021c5372df3d311c9968583c60331e03ab097b";
    [
        (EXE, format!("https://github.com/{}/releases/download/local-stt-1/{EXE}", crate::UPDATE_REPO), "98c6177f171a8aa97670d4f1416c7b59abf4c077cfca713a05795ced2e10ba3a"),
        (MODEL, format!("{model}/models/{MODEL}"), "5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53"),
        (VAD, format!("{model}/models/{VAD}"), "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13"),
        ("LICENSE", format!("{model}/LICENSE"), "3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986"),
    ]
}

static SERVER: Mutex<Option<(Child, u16, String)>> = Mutex::new(None);

fn dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = match std::env::var_os("MINITERM_DATA_DIR") {
        Some(d) => PathBuf::from(d),
        None => app.path().app_data_dir().map_err(|e| e.to_string())?,
    };
    Ok(base.join("local-stt"))
}

fn has(path: &std::path::Path, sha: &str) -> bool {
    std::fs::read(path).map(|b| crate::sha256_hex(&b) == sha).unwrap_or(false)
}

fn stop() {
    if let Some((mut c, _, _)) = SERVER.lock().unwrap_or_else(|e| e.into_inner()).take() {
        let _ = c.kill();
        let _ = c.wait();
    }
}

#[tauri::command]
pub fn local_stt_status(app: AppHandle) -> Result<bool, String> {
    let d = dir(&app)?;
    Ok(files().iter().all(|(f, _, _)| d.join(f).is_file()))
}

#[tauri::command]
pub async fn local_stt_install(app: AppHandle) -> Result<(), String> {
    let d = dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
        for (name, url, sha) in files() {
            let path = d.join(name);
            if has(&path, sha) {
                continue; // already here (an interrupted install goes on from where it stopped)
            }
            let mut resp = ureq::get(&url)
                .header("User-Agent", "MiniTerm")
                .config()
                .timeout_global(Some(Duration::from_secs(600)))
                .build()
                .call()
                .map_err(|e| format!("{name}: {e}"))?;
            let part = d.join(format!("{name}.part"));
            {
                let mut rd = resp.body_mut().with_config().limit(200 * 1024 * 1024).reader();
                let mut f = std::fs::File::create(&part).map_err(|e| e.to_string())?;
                std::io::copy(&mut rd, &mut f).map_err(|e| format!("{name}: {e}"))?;
            }
            if !has(&part, sha) {
                let _ = std::fs::remove_file(&part);
                return Err(format!("{name}: контрольная сумма скачанного файла не совпала с опубликованной"));
            }
            std::fs::rename(&part, &path).map_err(|e| e.to_string())?;
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn local_stt_remove(app: AppHandle) -> Result<(), String> {
    let d = dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        stop();
        if d.exists() {
            std::fs::remove_dir_all(&d).map_err(|e| e.to_string())?;
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Address and token of the running program; it is started on the first dictation and leaves by itself when idle.
#[tauri::command]
pub async fn local_stt_url(app: AppHandle) -> Result<(String, String), String> {
    let d = dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<(String, String), String> {
        let at = |port: u16| format!("http://127.0.0.1:{port}/v1");
        let mut server = SERVER.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((c, port, token)) = server.as_mut() {
            if matches!(c.try_wait(), Ok(None)) {
                return Ok((at(*port), token.clone()));
            }
            *server = None;
        }
        let exe = d.join(EXE);
        let (_, _, sha) = &files()[0];
        if !has(&exe, sha) {
            return Err("локальное распознавание не установлено (⚙ → Диктовка)".into());
        }
        let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|t| t.as_nanos()).unwrap_or(0);
        let token = crate::sha256_hex(format!("{nanos} {} {:p}", std::process::id(), &server).as_bytes());
        let mut cmd = Command::new(&exe);
        cmd.arg(d.join(MODEL)).arg(d.join(VAD)).env("TINYASR_TOKEN", &token).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000); // no console window
        }
        let mut child = cmd.spawn().map_err(|e| format!("{EXE}: {e}"))?;
        let out = child.stdout.take().ok_or("no output")?;
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let mut line = String::new();
            let _ = BufReader::new(out).read_line(&mut line);
            let _ = tx.send(line);
        });
        let line = rx.recv_timeout(Duration::from_secs(20)).unwrap_or_default();
        let Some(port) = line.strip_prefix("PORT ").and_then(|p| p.trim().parse::<u16>().ok()) else {
            let _ = child.kill();
            let _ = child.wait();
            return Err(format!("{EXE} не запустилась"));
        };
        *server = Some((child, port, token.clone()));
        Ok((at(port), token))
    })
    .await
    .map_err(|e| e.to_string())?
}
