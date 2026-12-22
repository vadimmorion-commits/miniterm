//! API keys of LLM providers (for the Providers plugin).
//! The secret lives in the Windows Credential Manager (`miniterm/key/<id>`), never in a file. The page only ever sees a masked hint
//! ("sk-a…x9Qz"); a request that needs the key (`key_probe`) is made here in Rust, so the key does not travel to the page.

#[cfg(windows)]
mod cred {
    use windows_sys::Win32::Security::Credentials::{
        CredDeleteW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC,
    };
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }
    pub fn write(id: &str, secret: &str) -> Result<(), String> {
        let target = wide(&format!("miniterm/key/{id}"));
        let user = wide("miniterm");
        let blob = secret.as_bytes();
        let mut c: CREDENTIALW = unsafe { std::mem::zeroed() };
        c.Type = CRED_TYPE_GENERIC;
        c.TargetName = target.as_ptr() as *mut u16;
        c.UserName = user.as_ptr() as *mut u16;
        c.CredentialBlobSize = blob.len() as u32;
        c.CredentialBlob = blob.as_ptr() as *mut u8;
        c.Persist = CRED_PERSIST_LOCAL_MACHINE;
        if unsafe { CredWriteW(&c, 0) } == 0 {
            return Err("не удалось сохранить ключ в диспетчере учётных данных Windows".into());
        }
        Ok(())
    }
    pub fn read(id: &str) -> Option<String> {
        let target = wide(&format!("miniterm/key/{id}"));
        let mut p: *mut CREDENTIALW = std::ptr::null_mut();
        if unsafe { CredReadW(target.as_ptr(), CRED_TYPE_GENERIC, 0, &mut p) } == 0 || p.is_null() {
            return None;
        }
        unsafe {
            let c = &*p;
            let bytes = if c.CredentialBlob.is_null() || c.CredentialBlobSize == 0 {
                Vec::new()
            } else {
                std::slice::from_raw_parts(c.CredentialBlob, c.CredentialBlobSize as usize).to_vec()
            };
            CredFree(p as *const core::ffi::c_void);
            String::from_utf8(bytes).ok()
        }
    }
    pub fn delete(id: &str) {
        let target = wide(&format!("miniterm/key/{id}"));
        unsafe { CredDeleteW(target.as_ptr(), CRED_TYPE_GENERIC, 0) };
    }
}
#[cfg(not(windows))]
mod cred {
    pub fn write(_: &str, _: &str) -> Result<(), String> { Err("только Windows".into()) }
    pub fn read(_: &str) -> Option<String> { None }
    pub fn delete(_: &str) {}
}

fn check_id(id: &str) -> Result<(), String> {
    if id.is_empty() || id.len() > 64 || !id.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-')) {
        return Err("недопустимый идентификатор ключа".into());
    }
    Ok(())
}

/// A key to hand to a launched shell as an environment variable: only the variable name and the key id travel from the page,
/// the secret itself is read here and never reaches the page, the terminal or the history.
#[derive(serde::Deserialize, Clone)]
pub struct EnvKey {
    pub var: String,
    #[serde(default)]
    pub key_id: String,
    /// A plain (non-secret) value, e.g. which model the agent should start with. Used instead of a stored key when set.
    #[serde(default)]
    pub value: Option<String>,
}

/// Resolves the list into (name, value) pairs for the child process.
pub fn env_pairs(list: &[EnvKey]) -> Result<Vec<(String, String)>, String> {
    let mut out = Vec::new();
    for e in list {
        let ok = !e.var.is_empty()
            && e.var.len() <= 64
            && !e.var.chars().next().unwrap().is_ascii_digit()
            && e.var.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
        // the process environment of a shell is not the place to override the system: the key goes into a plain API variable
        let up = e.var.to_ascii_uppercase();
        let reserved = matches!(up.as_str(), "PATH" | "PATHEXT" | "COMSPEC" | "SYSTEMROOT" | "WINDIR" | "USERPROFILE" | "APPDATA" | "LOCALAPPDATA" | "TEMP" | "TMP" | "PSMODULEPATH" | "PSEXECUTIONPOLICYPREFERENCE" | "HOME") || up.starts_with("MINITERM_");
        if !ok || reserved {
            return Err(format!("недопустимое имя переменной: {}", e.var));
        }
        if let Some(v) = &e.value {
            if v.len() > 4096 || v.contains('\0') {
                return Err(format!("недопустимое значение переменной {}", e.var));
            }
            out.push((e.var.clone(), v.clone()));
            continue;
        }
        check_id(&e.key_id)?;
        let v = cred::read(&e.key_id).ok_or_else(|| format!("ключ {} не найден в хранилище", e.key_id))?;
        out.push((e.var.clone(), v));
    }
    Ok(out)
}

/// What may be shown of a key afterwards: the first and the last characters (fewer for a short key).
fn hint_of(s: &str) -> String {
    let c: Vec<char> = s.chars().collect();
    let n = c.len();
    // at most about a fifth of the key is ever shown (a short secret must not give away 40-50 % of itself)
    let (a, b) = if n < 10 { (0, 1) } else { let shown = (n / 5).clamp(2, 8); (shown / 2, shown - shown / 2) };
    if n <= a + b {
        return "…".into();
    }
    let head: String = c[..a].iter().collect();
    let tail: String = c[n - b..].iter().collect();
    format!("{head}…{tail}")
}

/// Stores (or, when `secret` is empty, deletes) the key; returns the hint to show.
#[tauri::command]
pub fn key_set(id: String, secret: String) -> Result<String, String> {
    check_id(&id)?;
    let secret = secret.trim().to_string();
    if secret.is_empty() {
        cred::delete(&id);
        return Ok(String::new());
    }
    cred::write(&id, &secret)?;
    cred::delete(&format!("host/{id}"));   // a new key: it is bound to the host of its first request again
    Ok(hint_of(&secret))
}

/// A key is bound to the host of its FIRST request; a request for the same key to another host is refused.
pub fn bind_host(id: &str, url: &str) -> Result<(), String> {
    let host = host_of(url).ok_or("недопустимый адрес")?;
    let bind = format!("host/{id}");
    match cred::read(&bind) {
        Some(h) if h != host => Err("ключ привязан к другому адресу: смените адрес провайдера в его настройках".into()),
        Some(_) => Ok(()),
        None => { let _ = cred::write(&bind, &host); Ok(()) }
    }
}

/// Forgets which host a key is bound to (the owner changed the provider's address): the next request binds it afresh.
#[tauri::command]
pub fn key_unbind(id: String) {
    if check_id(&id).is_ok() {
        cred::delete(&format!("host/{id}"));
    }
}

/// The hint of a stored key, or None when there is no key.
#[tauri::command]
pub fn key_hint(id: String) -> Option<String> {
    if check_id(&id).is_err() {
        return None;
    }
    cred::read(&id).map(|s| hint_of(&s))
}

#[tauri::command]
pub fn key_del(id: String) {
    if check_id(&id).is_ok() {
        cred::delete(&format!("host/{id}"));
        cred::delete(&id);
    }
}

// ---------- import from a file (.env or an auth.json) ----------
/// (name, value) pairs of a `.env` (NAME=value) or of a JSON object whose values are strings or `{ "key": "..." }` (OpenCode's auth.json).
fn read_secrets(path: &str) -> Result<Vec<(String, String)>, String> {
    let meta = std::fs::metadata(path).map_err(|e| format!("не удалось открыть файл: {e}"))?;
    if !meta.is_file() || meta.len() > 1_000_000 {
        return Err("это не файл или он слишком большой".into());
    }
    let text = std::fs::read_to_string(path).map_err(|e| format!("не удалось прочитать файл: {e}"))?;
    let text = text.trim_start_matches('\u{feff}');
    let mut out: Vec<(String, String)> = Vec::new();
    if path.to_lowercase().ends_with(".json") {
        let v: serde_json::Value = serde_json::from_str(text).map_err(|e| format!("файл не похож на JSON: {e}"))?;
        if let Some(o) = v.as_object() {
            for (k, val) in o {
                let s = val.get("key").and_then(|x| x.as_str()).or_else(|| val.as_str());
                if let Some(s) = s.map(|s| s.trim()).filter(|s| !s.is_empty()) {
                    out.push((k.clone(), s.to_string()));
                }
            }
        }
    } else {
        for line in text.lines() {
            let l = line.trim();
            if l.is_empty() || l.starts_with('#') {
                continue;
            }
            let l = l.strip_prefix("export ").unwrap_or(l);
            if let Some((k, v)) = l.split_once('=') {
                let v = v.trim().trim_matches('"').trim_matches('\'');
                if !k.trim().is_empty() && !v.is_empty() {
                    out.push((k.trim().to_string(), v.to_string()));
                }
            }
        }
    }
    Ok(out)
}

#[derive(serde::Serialize)]
pub struct FileEntry {
    pub name: String,
    pub hint: String,
}

/// Names and masked hints of the secrets found in a file; the values themselves stay here.
#[tauri::command]
pub fn key_scan_file(path: String) -> Result<Vec<FileEntry>, String> {
    Ok(read_secrets(&path)?.into_iter().map(|(name, v)| FileEntry { name, hint: hint_of(&v) }).collect())
}

/// Stores the secret called `name` from the file as key `id`; returns its hint.
#[tauri::command]
pub fn key_import_file(path: String, name: String, id: String) -> Result<String, String> {
    check_id(&id)?;
    let v = read_secrets(&path)?.into_iter().find(|(n, _)| *n == name).map(|(_, v)| v).ok_or("в файле нет такой записи")?;
    cred::write(&id, &v)?;
    Ok(hint_of(&v))
}

// ---------- encrypted export / import of keys between computers (.mtkeys) ----------
// File = "MTKEYS1\n" + salt(16) + nonce(12) + AES-256-GCM(JSON). The key is PBKDF2-HMAC-SHA256(password, salt, 600 000).
// Secrets are read and written here only: they never reach the page, the page gets ids, hints and its own settings text.
const MAGIC: &[u8] = b"MTKEYS1\n";
const ITER: u32 = 600_000;

fn derive(password: &str, salt: &[u8]) -> [u8; 32] {
    let mut k = [0u8; 32];
    pbkdf2::pbkdf2_hmac::<sha2::Sha256>(password.as_bytes(), salt, ITER, &mut k);
    k
}

pub(crate) fn seal(plain: &[u8], password: &str) -> Result<Vec<u8>, String> {
    use aes_gcm::aead::{rand_core::RngCore, Aead, KeyInit, OsRng};
    let mut salt = [0u8; 16];
    let mut nonce = [0u8; 12];
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce);
    let c = aes_gcm::Aes256Gcm::new_from_slice(&derive(password, &salt)).map_err(|e| e.to_string())?;
    let ct = c.encrypt(aes_gcm::Nonce::from_slice(&nonce), plain).map_err(|_| "не удалось зашифровать")?;
    let mut out = MAGIC.to_vec();
    out.extend_from_slice(&salt);
    out.extend_from_slice(&nonce);
    out.extend_from_slice(&ct);
    Ok(out)
}

pub(crate) fn open_sealed(data: &[u8], password: &str) -> Result<Vec<u8>, String> {
    use aes_gcm::aead::{Aead, KeyInit};
    if data.len() < MAGIC.len() + 16 + 12 + 16 || &data[..MAGIC.len()] != MAGIC {
        return Err("это не файл ключей MiniTerm (.mtkeys) или он повреждён".into());
    }
    let b = &data[MAGIC.len()..];
    let c = aes_gcm::Aes256Gcm::new_from_slice(&derive(password, &b[..16])).map_err(|e| e.to_string())?;
    c.decrypt(aes_gcm::Nonce::from_slice(&b[16..28]), &b[28..]).map_err(|_| "неверный пароль или файл повреждён".into())
}

#[derive(serde::Serialize, serde::Deserialize)]
struct PackKey {
    id: String,
    secret: String,
}
#[derive(serde::Serialize, serde::Deserialize)]
struct Pack {
    keys: Vec<PackKey>,
    /// the page's own settings text (providers.json): labels, agents, which key belongs to which agent; no secrets in it
    meta: String,
}

#[derive(serde::Serialize)]
pub struct ExportDone {
    pub n: usize,
    pub path: String,
}

/// Writes the chosen keys plus the page's settings into an encrypted file; returns how many keys went in.
#[tauri::command]
pub async fn keys_export(ids: Vec<String>, password: String, path: String, meta: String) -> Result<ExportDone, String> {
    tauri::async_runtime::spawn_blocking(move || {
        // "Copy as path" in Explorer brings the quotes along
        let path = path.trim().trim_matches('"').trim().to_string();
        if password.chars().count() < 8 {
            return Err("пароль короче 8 символов".to_string());
        }
        if !path.to_lowercase().ends_with(".mtkeys") {
            return Err("имя файла должно заканчиваться на .mtkeys".into());
        }
        // never overwrite: "name.mtkeys" taken -> "name (2).mtkeys", ...
        let base = path.trim_end_matches(|c: char| c != '.').trim_end_matches('.').to_string();
        let mut path = path.clone();
        let mut n = 1;
        while std::path::Path::new(&path).exists() {
            n += 1;
            if n > 999 {
                return Err("не удалось подобрать свободное имя файла".into());
            }
            path = format!("{base} ({n}).mtkeys");
        }
        let mut keys = Vec::new();
        for id in ids {
            check_id(&id)?;
            if let Some(secret) = cred::read(&id) {
                keys.push(PackKey { id, secret });
            }
        }
        let n = keys.len();
        let json = serde_json::to_vec(&Pack { keys, meta }).map_err(|e| e.to_string())?;
        {
            use std::io::Write;
            // create_new: fails instead of overwriting if the name was taken in the meantime
            let mut f = std::fs::OpenOptions::new().write(true).create_new(true).open(&path).map_err(|e| format!("не удалось записать файл: {e}"))?;
            f.write_all(&seal(&json, &password)?).map_err(|e| format!("не удалось записать файл: {e}"))?;
        }
        Ok(ExportDone { n, path })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(serde::Serialize)]
pub struct Unpacked {
    pub meta: String,
    /// (id, hint) of the keys written into the Windows store
    pub added: Vec<(String, String)>,
    /// ids that were already here and were left alone
    pub kept: Vec<String>,
}

/// Decrypts the file and stores its keys (ids already present are not overwritten); returns the settings text for the page to merge.
#[tauri::command]
pub async fn keys_import(password: String, path: String) -> Result<Unpacked, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let path = path.trim().trim_matches('"').trim().to_string();
        let md = std::fs::metadata(&path).map_err(|e| format!("не удалось открыть файл: {e}"))?;
        if !md.is_file() || md.len() > 10_000_000 {
            return Err("это не файл или он слишком большой".to_string());
        }
        let data = std::fs::read(&path).map_err(|e| format!("не удалось прочитать файл: {e}"))?;
        let pack: Pack = serde_json::from_slice(&open_sealed(&data, &password)?).map_err(|_| "содержимое файла не распознано".to_string())?;
        let (mut added, mut kept) = (Vec::new(), Vec::new());
        for k in pack.keys {
            check_id(&k.id)?;
            if cred::read(&k.id).is_some() {
                kept.push(k.id);
                continue;
            }
            cred::write(&k.id, &k.secret)?;
            added.push((k.id, hint_of(&k.secret)));
        }
        Ok(Unpacked { meta: pack.meta, added, kept })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn hints_show_a_fifth_at_most() {
        let long = "sk-abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJ"; // 49
        assert_eq!(hint_of(long), "sk-a…GHIJ");
        let k16 = "abcdefghijklmnop";
        let h = hint_of(k16);
        assert!(h.chars().filter(|c| *c != '…').count() <= 4, "{h}");
        assert_eq!(hint_of("short"), "…t");
    }
    #[test]
    fn agent_environment_names_are_checked() {
        let plain = |var: &str, v: &str| EnvKey { var: var.into(), key_id: String::new(), value: Some(v.into()) };
        let ok = env_pairs(&[plain("OPENAI_API_KEY", "x"), plain("model_name", "gpt")]).unwrap();
        assert_eq!(ok.len(), 2);
        for bad in ["PATH", "path", "Path", "PATHEXT", "COMSPEC", "SystemRoot", "WINDIR", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "TEMP", "TMP", "PSModulePath", "HOME", "MINITERM_DATA_DIR", "miniterm_x",
                    "", "1ABC", "A-B", "A B", "A=B", "ПЕРЕМЕННАЯ", &"X".repeat(65)] {
            assert!(env_pairs(&[plain(bad, "v")]).is_err(), "{bad}");
        }
        assert!(env_pairs(&[plain("OK_VAR", &"v".repeat(5000))]).is_err(), "a value over 4096 bytes");
        assert!(env_pairs(&[plain("OK_VAR", "a\0b")]).is_err(), "NUL in a value");
        // a variable that names a key which is not in the store is an error, not an empty value
        let e = EnvKey { var: "OPENAI_API_KEY".into(), key_id: "e2etest-never-saved".into(), value: None };
        assert!(env_pairs(&[e]).is_err());
        let e = EnvKey { var: "OPENAI_API_KEY".into(), key_id: "../evil".into(), value: None };
        assert!(env_pairs(&[e]).is_err(), "a key id is checked");
    }
    #[test]
    fn hosts() {
        assert_eq!(host_of("https://API.Example.com:8443/v1?x=1").as_deref(), Some("api.example.com"));
        assert_eq!(host_of("http://localhost:11434/api").as_deref(), Some("localhost"));
        assert_eq!(host_of("ftp://x"), None);
    }
    #[test]
    fn urls() {
        assert!(url_ok("https://api.example.com/v1/models"));
        assert!(url_ok("http://localhost:11434/api"));
        assert!(url_ok("http://127.0.0.1/x"));
        assert!(!url_ok("http://localhost.evil.com/x"));
        assert!(!url_ok("http://127.0.0.1.evil.com/x"));
        assert!(!url_ok("http://example.com/x"));
        assert!(!url_ok("https://good.com@evil.com/x"));
        assert!(!url_ok("https:///x"));
        assert!(!url_ok("ftp://x"));
    }
    #[test]
    fn roundtrip_and_wrong_password() {
        let f = seal(b"{\"keys\":[]}", "correct horse").unwrap();
        assert_eq!(open_sealed(&f, "correct horse").unwrap(), b"{\"keys\":[]}");
        assert!(open_sealed(&f, "wrong password").is_err());
        let mut bad = f.clone();
        let n = bad.len() - 1;
        bad[n] ^= 1;
        assert!(open_sealed(&bad, "correct horse").is_err());
        assert!(open_sealed(b"junk", "x").is_err());
        assert_ne!(seal(b"x", "pw123456").unwrap(), seal(b"x", "pw123456").unwrap());
    }
}

#[derive(serde::Deserialize)]
pub struct ProbeReq {
    pub url: String,
    /// GET (default) or POST
    pub method: Option<String>,
    pub body: Option<String>,
    /// the stored key to send; none = an unauthenticated request
    pub key_id: Option<String>,
    /// header that carries the key, e.g. "Authorization" or "x-goog-api-key"
    pub header: Option<String>,
    /// text put before the key in that header, e.g. "Bearer "
    pub scheme: Option<String>,
    pub extra: Option<Vec<(String, String)>>,
}

#[derive(serde::Serialize)]
pub struct ProbeRes {
    /// HTTP status; 0 = no answer (see `error`)
    pub status: u16,
    pub ms: u64,
    pub body: String,
    pub error: Option<String>,
}

/// The address must be https://host, or plain http only for the local machine. The host is compared exactly: a prefix check let
/// `http://localhost.evil.com` through, and `user@host` tricks are refused.
/// The host part of an address that passed `url_ok` (lower case, without port).
fn host_of(u: &str) -> Option<String> {
    let rest = u.strip_prefix("https://").or_else(|| u.strip_prefix("http://"))?;
    let auth = rest.split(|c| c == '/' || c == '?' || c == '#').next()?;
    let host = if auth.starts_with('[') { auth.split(']').next()?.trim_start_matches('[') } else { auth.split(':').next()? };
    (!host.is_empty()).then(|| host.to_ascii_lowercase())
}

fn url_ok(u: &str) -> bool {
    let (https, rest) = if let Some(r) = u.strip_prefix("https://") { (true, r) } else if let Some(r) = u.strip_prefix("http://") { (false, r) } else { return false };
    let auth = rest.split(|c| c == '/' || c == '?' || c == '#').next().unwrap_or("");
    if auth.is_empty() || auth.contains('@') || auth.contains('\\') || auth.chars().any(|c| c.is_whitespace()) {
        return false;
    }
    let host = if auth.starts_with('[') { auth.split(']').next().unwrap_or("").trim_start_matches('[') } else { auth.split(':').next().unwrap_or("") };
    if host.is_empty() {
        return false;
    }
    https || host.eq_ignore_ascii_case("localhost") || host == "127.0.0.1" || host == "::1"
}

fn probe(req: ProbeReq) -> Result<ProbeRes, String> {
    if !url_ok(&req.url) {
        return Err("адрес должен начинаться с https://".into());
    }
    let key = match req.key_id.as_deref().filter(|s| !s.is_empty()) {
        Some(id) => {
            check_id(id)?;
            // a key goes only to the host of its first request: a page cannot send it to an address of its own choosing
            bind_host(id, &req.url)?;
            Some(cred::read(id).ok_or("ключ не найден в хранилище")?)
        }
        None => None,
    };
    let t0 = std::time::Instant::now();
    let post = req.method.as_deref().map(|m| m.eq_ignore_ascii_case("POST")).unwrap_or(false);
    let timeout = Some(std::time::Duration::from_secs(20));
    let res = if post {
        let mut b = ureq::post(&req.url).header("User-Agent", "Mozilla/5.0 (MiniTerm)").header("Content-Type", "application/json");
        if let (Some(k), Some(h)) = (&key, req.header.as_deref().filter(|s| !s.is_empty())) {
            b = b.header(h, &format!("{}{}", req.scheme.as_deref().unwrap_or(""), k));
        }
        for (n, v) in req.extra.iter().flatten() {
            b = b.header(n.as_str(), v.as_str());
        }
        b.config().http_status_as_error(false).max_redirects(0).timeout_global(timeout).build().send(req.body.clone().unwrap_or_else(|| "{}".into()))
    } else {
        let mut b = ureq::get(&req.url).header("User-Agent", "Mozilla/5.0 (MiniTerm)");
        if let (Some(k), Some(h)) = (&key, req.header.as_deref().filter(|s| !s.is_empty())) {
            b = b.header(h, &format!("{}{}", req.scheme.as_deref().unwrap_or(""), k));
        }
        for (n, v) in req.extra.iter().flatten() {
            b = b.header(n.as_str(), v.as_str());
        }
        b.config().http_status_as_error(false).max_redirects(0).timeout_global(timeout).build().call()
    };
    let redact = |s: String| -> String {
        match &key {
            Some(k) if !k.is_empty() => s.replace(k.as_str(), "***"),
            _ => s,
        }
    };
    match res {
        Ok(mut r) => {
            let status = r.status().as_u16();
            let text = r.body_mut().read_to_string().unwrap_or_default();
            let body: String = text.chars().take(2_000_000).collect();
            Ok(ProbeRes { status, ms: t0.elapsed().as_millis() as u64, body: redact(body), error: None })
        }
        Err(e) => Ok(ProbeRes { status: 0, ms: t0.elapsed().as_millis() as u64, body: String::new(), error: Some(redact(e.to_string())) }),
    }
}

/// One HTTP request to a provider with the stored key attached on this side. Never returns the key.
#[tauri::command]
pub async fn key_probe(req: ProbeReq) -> Result<ProbeRes, String> {
    tauri::async_runtime::spawn_blocking(move || probe(req)).await.map_err(|e| e.to_string())?
}
