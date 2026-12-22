//! Database viewer backend: SQLite (bundled) and PostgreSQL (sync client, optional TLS).
//! Passwords live in the Windows Credential Manager, never in the settings file.
//! Every command is async + spawn_blocking so a slow query can never block the UI thread.
use postgres::{Client, Config, NoTls, SimpleQueryMessage};
use rusqlite::{types::ValueRef, Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use tauri::State;

pub enum Conn {
    Sqlite(Connection),
    Pg(Client),
}

#[derive(Default)]
pub struct Dbs(pub Mutex<HashMap<String, Arc<Mutex<Conn>>>>);

#[derive(Deserialize)]
pub struct DbParams {
    pub kind: String, // "sqlite" | "postgres"
    pub path: Option<String>,
    pub host: Option<String>,
    pub port: Option<u16>,
    pub user: Option<String>,
    pub database: Option<String>,
    /// disable | prefer | require | verify
    pub ssl: Option<String>,
    pub readonly: bool,
    /// connection whose saved password to use (a per-database session borrows its parent's)
    pub cred_id: Option<String>,
}

#[derive(Serialize, Default)]
pub struct QueryResult {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<Option<String>>>,
    pub affected: Option<u64>,
    pub truncated: bool,
    pub ms: u64,
    pub sets: usize,
}

#[derive(Serialize)]
pub struct ColInfo {
    pub name: String,
    pub ty: String,
    pub nullable: bool,
    pub pk: bool,
}

#[derive(Serialize)]
pub struct TableInfo {
    pub schema: String,
    pub name: String,
    pub kind: String, // table | view
    pub columns: Vec<ColInfo>,
}

// ---------- Windows Credential Manager ----------
#[cfg(windows)]
mod cred {
    use windows_sys::Win32::Security::Credentials::{
        CredDeleteW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC,
    };
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }
    pub fn write(id: &str, secret: &str) -> Result<(), String> {
        let target = wide(&format!("miniterm/db/{id}"));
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
            return Err("не удалось сохранить пароль в диспетчере учётных данных Windows".into());
        }
        Ok(())
    }
    pub fn read(id: &str) -> Option<String> {
        let target = wide(&format!("miniterm/db/{id}"));
        let mut p: *mut CREDENTIALW = std::ptr::null_mut();
        if unsafe { CredReadW(target.as_ptr(), CRED_TYPE_GENERIC, 0, &mut p) } == 0 || p.is_null() {
            return None;
        }
        let out = unsafe {
            let c = &*p;
            let bytes = if c.CredentialBlob.is_null() || c.CredentialBlobSize == 0 {
                Vec::new()
            } else {
                std::slice::from_raw_parts(c.CredentialBlob, c.CredentialBlobSize as usize).to_vec()
            };
            CredFree(p as *const core::ffi::c_void);
            String::from_utf8(bytes).ok()
        };
        out
    }
    pub fn delete(id: &str) {
        let target = wide(&format!("miniterm/db/{id}"));
        unsafe { CredDeleteW(target.as_ptr(), CRED_TYPE_GENERIC, 0) };
    }
}
#[cfg(not(windows))]
mod cred {
    pub fn write(_: &str, _: &str) -> Result<(), String> { Err("только Windows".into()) }
    pub fn read(_: &str) -> Option<String> { None }
    pub fn delete(_: &str) {}
}

#[tauri::command]
pub fn db_cred_set(id: String, secret: String) -> Result<(), String> {
    if secret.is_empty() { cred::delete(&id); Ok(()) } else { cred::write(&id, &secret) }
}
#[tauri::command]
pub fn db_cred_has(id: String) -> bool {
    cred::read(&id).is_some()
}
/// The secret of a stored credential for use INSIDE Rust only (a request made on behalf of the page); it is never handed to the page.
pub fn cred_secret(id: &str) -> Option<String> {
    cred::read(id)
}

fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}
fn unhex(s: &str) -> Option<Vec<u8>> {
    if s.len() % 2 != 0 || !s.is_ascii() {
        return None;
    }
    (0..s.len()).step_by(2).map(|i| u8::from_str_radix(&s[i..i + 2], 16).ok()).collect()
}

/// Encrypted export of the saved passwords of the given connections: read, packed and encrypted here (AES-256-GCM, PBKDF2 600 000),
/// the page only receives the encrypted text.
#[tauri::command]
pub async fn db_export_secrets(ids: Vec<String>, pass: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if pass.chars().count() < 8 {
            return Err("пароль короче 8 символов".to_string());
        }
        let mut m = std::collections::BTreeMap::new();
        for id in ids {
            if let Some(s) = cred::read(&id) {
                m.insert(id, s);
            }
        }
        let json = serde_json::to_vec(&m).map_err(|e| e.to_string())?;
        Ok(hex(&crate::keys::seal(&json, &pass)?))
    })
    .await
    .map_err(|e| e.to_string())?
}

static UNPACKED: std::sync::Mutex<Vec<(String, std::collections::HashMap<String, String>)>> = std::sync::Mutex::new(Vec::new());

/// Opens an encrypted export; the passwords stay here under a one-time token, the page gets only the token and the connection ids.
#[tauri::command]
pub async fn db_import_secrets(blob: String, pass: String) -> Result<(String, Vec<String>), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let data = unhex(&blob).ok_or("файл повреждён")?;
        let m: std::collections::HashMap<String, String> = serde_json::from_slice(&crate::keys::open_sealed(&data, &pass)?).map_err(|_| "содержимое файла не распознано".to_string())?;
        let ids: Vec<String> = m.keys().cloned().collect();
        let token = format!("{:x}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0));
        let mut g = UNPACKED.lock().unwrap_or_else(|e| e.into_inner());
        g.truncate(3); // at most a few unfinished imports are kept
        g.push((token.clone(), m));
        Ok((token, ids))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Writes the password that was exported under `from` as the saved password of connection `to`.
#[tauri::command]
pub fn db_cred_apply(token: String, from: String, to: String) -> Result<(), String> {
    let g = UNPACKED.lock().unwrap_or_else(|e| e.into_inner());
    let secret = g.iter().find(|(t, _)| *t == token).and_then(|(_, m)| m.get(&from)).ok_or("пароль не найден в файле")?.clone();
    drop(g);
    cred::write(&to, &secret)
}

#[tauri::command]
pub fn db_import_done(token: String) {
    UNPACKED.lock().unwrap_or_else(|e| e.into_inner()).retain(|(t, _)| *t != token);
}
#[tauri::command]
pub fn db_cred_del(id: String) {
    cred::delete(&id);
}

// ---------- connect ----------
fn connect_pg(id: &str, p: &DbParams) -> Result<Client, String> {
    let mut cfg = Config::new();
    cfg.host(p.host.as_deref().filter(|s| !s.is_empty()).unwrap_or("localhost"));
    cfg.port(p.port.unwrap_or(5432));
    cfg.user(p.user.as_deref().filter(|s| !s.is_empty()).unwrap_or("postgres"));
    if let Some(d) = p.database.as_deref().filter(|s| !s.is_empty()) {
        cfg.dbname(d);
    }
    if let Some(pw) = cred::read(id) {
        cfg.password(pw);
    }
    cfg.connect_timeout(Duration::from_secs(10));
    cfg.application_name("MiniTerm");
    let mode = p.ssl.as_deref().unwrap_or("prefer");
    let tls = |verify: bool| -> Result<postgres_native_tls::MakeTlsConnector, String> {
        let mut b = native_tls::TlsConnector::builder();
        if !verify {
            b.danger_accept_invalid_certs(true).danger_accept_invalid_hostnames(true);
        }
        Ok(postgres_native_tls::MakeTlsConnector::new(b.build().map_err(|e| e.to_string())?))
    };
    let pe = |e: postgres::Error| e.as_db_error().map(|d| d.message().to_string()).unwrap_or_else(|| e.to_string());
    let mut client = match mode {
        "disable" => {
            cfg.ssl_mode(postgres::config::SslMode::Disable);
            cfg.connect(NoTls).map_err(pe)?
        }
        "require" => {
            cfg.ssl_mode(postgres::config::SslMode::Require);
            cfg.connect(tls(false)?).map_err(pe)?
        }
        "verify" => {
            cfg.ssl_mode(postgres::config::SslMode::Require);
            cfg.connect(tls(true)?).map_err(pe)?
        }
        _ => {
            // prefer: TLS if the server offers it, otherwise plain
            cfg.ssl_mode(postgres::config::SslMode::Prefer);
            match cfg.connect(tls(false)?) {
                Ok(c) => c,
                Err(_) => {
                    cfg.ssl_mode(postgres::config::SslMode::Disable);
                    cfg.connect(NoTls).map_err(pe)?
                }
            }
        }
    };
    if p.readonly {
        client.batch_execute("SET default_transaction_read_only = on").map_err(pe)?;
    }
    client.batch_execute("SET statement_timeout = '120s'").map_err(pe)?;
    Ok(client)
}

fn connect_sqlite(p: &DbParams) -> Result<Connection, String> {
    let path = p.path.as_deref().unwrap_or("").trim().to_string();
    if path.is_empty() || !std::path::Path::new(&path).is_file() {
        return Err(format!("файл не найден: {path}"));
    }
    let flags = if p.readonly {
        OpenFlags::SQLITE_OPEN_READ_ONLY
    } else {
        OpenFlags::SQLITE_OPEN_READ_WRITE
    } | OpenFlags::SQLITE_OPEN_NO_MUTEX;
    let c = Connection::open_with_flags(&path, flags).map_err(|e| e.to_string())?;
    let _ = c.busy_timeout(Duration::from_secs(5));
    if !p.readonly {
        let _ = c.execute_batch("PRAGMA foreign_keys = ON");
    }
    // forces a real read: a non-database file is rejected here and not later
    c.query_row("SELECT count(*) FROM sqlite_master", [], |r| r.get::<_, i64>(0)).map_err(|e| e.to_string())?;
    Ok(c)
}

#[tauri::command]
pub async fn db_connect(dbs: State<'_, Dbs>, id: String, params: DbParams) -> Result<String, String> {
    let id2 = id.clone();
    let (conn, info) = tauri::async_runtime::spawn_blocking(move || -> Result<(Conn, String), String> {
        if params.kind == "sqlite" {
            let c = connect_sqlite(&params)?;
            let v: String = c.query_row("SELECT sqlite_version()", [], |r| r.get(0)).unwrap_or_default();
            Ok((Conn::Sqlite(c), format!("SQLite {v}")))
        } else {
            let cid = params.cred_id.clone().unwrap_or_else(|| id2.clone());
            let mut c = connect_pg(&cid, &params)?;
            let v = c
                .simple_query("SHOW server_version")
                .ok()
                .and_then(|m| m.into_iter().find_map(|x| if let SimpleQueryMessage::Row(r) = x { r.get(0).map(|s| s.to_string()) } else { None }))
                .unwrap_or_default();
            Ok((Conn::Pg(c), format!("PostgreSQL {v}")))
        }
    })
    .await
    .map_err(|e| e.to_string())??;
    dbs.0.lock().map_err(|e| e.to_string())?.insert(id, Arc::new(Mutex::new(conn)));
    Ok(info)
}

#[tauri::command]
pub fn db_disconnect(dbs: State<'_, Dbs>, id: String) {
    if let Ok(mut m) = dbs.0.lock() {
        m.remove(&id);
    }
}

fn get_conn(dbs: &State<'_, Dbs>, id: &str) -> Result<Arc<Mutex<Conn>>, String> {
    dbs.0.lock().map_err(|e| e.to_string())?.get(id).cloned().ok_or_else(|| "нет подключения".to_string())
}

fn pg_err(e: postgres::Error) -> String {
    match e.as_db_error() {
        Some(d) => {
            let mut s = d.message().to_string();
            if let Some(det) = d.detail() { s.push_str(&format!("\n{det}")); }
            if let Some(h) = d.hint() { s.push_str(&format!("\nПодсказка: {h}")); }
            s
        }
        None => e.to_string(),
    }
}

fn qi(s: &str) -> String {
    format!("\"{}\"", s.replace('"', "\"\""))
}

/// PostgreSQL: [current database, then every database that accepts connections].
#[tauri::command]
pub async fn db_list_dbs(dbs: State<'_, Dbs>, id: String) -> Result<Vec<String>, String> {
    let conn = get_conn(&dbs, &id)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<String>, String> {
        let mut g = conn.lock().map_err(|e| e.to_string())?;
        match &mut *g {
            Conn::Sqlite(_) => Ok(vec![]),
            Conn::Pg(c) => {
                let mut out = Vec::new();
                for m in c.simple_query("SELECT current_database()").map_err(pg_err)? {
                    if let SimpleQueryMessage::Row(r) = m { out.push(r.get(0).unwrap_or("").to_string()); }
                }
                for m in c.simple_query("SELECT datname FROM pg_database WHERE datallowconn AND NOT datistemplate ORDER BY lower(datname)").map_err(pg_err)? {
                    if let SimpleQueryMessage::Row(r) = m { out.push(r.get(0).unwrap_or("").to_string()); }
                }
                Ok(out)
            }
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------- schema ----------
#[tauri::command]
pub async fn db_schema(dbs: State<'_, Dbs>, id: String) -> Result<Vec<TableInfo>, String> {
    let conn = get_conn(&dbs, &id)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<TableInfo>, String> {
        let mut g = conn.lock().map_err(|e| e.to_string())?;
        match &mut *g {
            Conn::Sqlite(c) => {
                let mut tabs = Vec::new();
                {
                    let mut st = c
                        .prepare("SELECT name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name")
                        .map_err(|e| e.to_string())?;
                    let it = st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))).map_err(|e| e.to_string())?;
                    for x in it { tabs.push(x.map_err(|e| e.to_string())?); }
                }
                let mut out = Vec::new();
                for (name, kind) in tabs {
                    let mut st = c.prepare(&format!("PRAGMA table_info({})", qi(&name))).map_err(|e| e.to_string())?;
                    let cols = st
                        .query_map([], |r| {
                            Ok(ColInfo {
                                name: r.get::<_, String>(1)?,
                                ty: r.get::<_, String>(2).unwrap_or_default(),
                                nullable: r.get::<_, i64>(3)? == 0,
                                pk: r.get::<_, i64>(5)? > 0,
                            })
                        })
                        .map_err(|e| e.to_string())?
                        .collect::<Result<Vec<_>, _>>()
                        .map_err(|e| e.to_string())?;
                    out.push(TableInfo { schema: "main".into(), name, kind, columns: cols });
                }
                Ok(out)
            }
            Conn::Pg(cl) => {
                let pks = cl
                    .simple_query(
                        "SELECT kcu.table_schema, kcu.table_name, kcu.column_name FROM information_schema.table_constraints tc \
                         JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema \
                         WHERE tc.constraint_type = 'PRIMARY KEY'",
                    )
                    .map_err(pg_err)?;
                let mut pkset = std::collections::HashSet::new();
                for m in pks {
                    if let SimpleQueryMessage::Row(r) = m {
                        pkset.insert(format!("{}\u{1}{}\u{1}{}", r.get(0).unwrap_or(""), r.get(1).unwrap_or(""), r.get(2).unwrap_or("")));
                    }
                }
                let rows = cl
                    .simple_query(
                        "SELECT c.table_schema, c.table_name, t.table_type, c.column_name, c.data_type, c.is_nullable \
                         FROM information_schema.columns c JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name \
                         WHERE c.table_schema NOT IN ('pg_catalog','information_schema') AND c.table_schema NOT LIKE 'pg_toast%' \
                         ORDER BY c.table_schema, c.table_name, c.ordinal_position",
                    )
                    .map_err(pg_err)?;
                let mut out: Vec<TableInfo> = Vec::new();
                for m in rows {
                    if let SimpleQueryMessage::Row(r) = m {
                        let (s, t) = (r.get(0).unwrap_or("").to_string(), r.get(1).unwrap_or("").to_string());
                        if out.last().map(|x| x.schema != s || x.name != t).unwrap_or(true) {
                            let kind = if r.get(2) == Some("VIEW") { "view" } else { "table" };
                            out.push(TableInfo { schema: s.clone(), name: t.clone(), kind: kind.into(), columns: Vec::new() });
                        }
                        let col = r.get(3).unwrap_or("").to_string();
                        let pk = pkset.contains(&format!("{s}\u{1}{t}\u{1}{col}"));
                        out.last_mut().unwrap().columns.push(ColInfo {
                            name: col,
                            ty: r.get(4).unwrap_or("").to_string(),
                            nullable: r.get(5) == Some("YES"),
                            pk,
                        });
                    }
                }
                // functions and procedures (extension-owned ones are skipped)
                if let Ok(fr) = cl.simple_query(
                    "SELECT n.nspname, p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', p.prokind::text \
                     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace \
                     WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND p.prokind IN ('f','p') \
                       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e') \
                     ORDER BY 1, 2 LIMIT 5000",
                ) {
                    for m in fr {
                        if let SimpleQueryMessage::Row(r) = m {
                            let kind = if r.get(2) == Some("p") { "procedure" } else { "function" };
                            out.push(TableInfo { schema: r.get(0).unwrap_or("").to_string(), name: r.get(1).unwrap_or("").to_string(), kind: kind.into(), columns: Vec::new() });
                        }
                    }
                }
                Ok(out)
            }
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------- queries ----------
fn sqlite_cell(v: ValueRef) -> Option<String> {
    match v {
        ValueRef::Null => None,
        ValueRef::Integer(i) => Some(i.to_string()),
        ValueRef::Real(f) => Some(f.to_string()),
        ValueRef::Text(t) => Some(String::from_utf8_lossy(t).into_owned()),
        ValueRef::Blob(b) => Some(format!("<blob {} B>", b.len())),
    }
}

fn run_sqlite(c: &Connection, sql: &str, max_rows: usize) -> Result<QueryResult, String> {
    let mut res = QueryResult::default();
    let mut batch = rusqlite::Batch::new(c, sql);
    while let Some(mut st) = batch.next().map_err(|e| e.to_string())? {
        res.sets += 1;
        let n = st.column_count();
        if n > 0 {
            res.columns = st.column_names().iter().map(|s| s.to_string()).collect();
            res.rows.clear();
            res.truncated = false;
            res.affected = None;
            let mut rows = st.query([]).map_err(|e| e.to_string())?;
            while let Some(r) = rows.next().map_err(|e| e.to_string())? {
                if res.rows.len() >= max_rows { res.truncated = true; break; }
                res.rows.push((0..n).map(|i| r.get_ref(i).map(sqlite_cell).unwrap_or(None)).collect());
            }
        } else {
            let a = st.execute([]).map_err(|e| e.to_string())?;
            res.columns.clear();
            res.rows.clear();
            res.affected = Some(a as u64);
        }
    }
    Ok(res)
}

/// The statement as one plain SELECT/WITH/TABLE/VALUES text (no trailing `;`), or None when it is something else or several statements.
fn single_select(sql: &str) -> Option<String> {
    let mut t = sql.trim();
    loop {
        if t.starts_with("--") {
            t = t.split_once('\n').map(|x| x.1).unwrap_or("").trim_start();
        } else if t.starts_with("/*") {
            t = t[t.find("*/")? + 2..].trim_start();
        } else {
            break;
        }
    }
    let t = t.trim_end_matches(|c: char| c == ';' || c.is_whitespace());
    // a `;` inside means several statements (or a text containing one): not touched; a trailing `-- comment` would swallow the closing bracket
    if t.is_empty() || t.contains(';') || t.lines().last().map(|l| l.contains("--")).unwrap_or(false) {
        return None;
    }
    let first = t.split(|c: char| !c.is_ascii_alphabetic()).next().unwrap_or("").to_ascii_lowercase();
    matches!(first.as_str(), "select" | "with" | "table" | "values").then(|| t.to_string())
}

fn run_pg(cl: &mut Client, sql: &str, max_rows: usize) -> Result<QueryResult, String> {
    // simple_query keeps EVERY row in memory before max_rows is applied: a SELECT * of a big table could use gigabytes.
    // A plain SELECT is therefore asked for max_rows + 1 rows only; if the server refuses the wrapped form (FOR UPDATE, a data-modifying
    // WITH, ...) the statement runs as it was written.
    let wrapped = single_select(sql).and_then(|q| cl.simple_query(&format!("SELECT * FROM (\n{q}\n) AS _miniterm LIMIT {}", max_rows + 1)).ok());
    let msgs = match wrapped {
        Some(m) => m,
        None => cl.simple_query(sql).map_err(pg_err)?,
    };
    let mut res = QueryResult::default();
    let mut cur_cols: Vec<String> = Vec::new();
    let mut cur_rows: Vec<Vec<Option<String>>> = Vec::new();
    let mut cur_trunc = false;
    for m in msgs {
        match m {
            SimpleQueryMessage::Row(r) => {
                if cur_cols.is_empty() {
                    cur_cols = r.columns().iter().map(|c| c.name().to_string()).collect();
                }
                if cur_rows.len() >= max_rows { cur_trunc = true; continue; }
                cur_rows.push((0..r.len()).map(|i| r.get(i).map(|s| s.to_string())).collect());
            }
            SimpleQueryMessage::CommandComplete(n) => {
                res.sets += 1;
                if !cur_cols.is_empty() {
                    res.columns = std::mem::take(&mut cur_cols);
                    res.rows = std::mem::take(&mut cur_rows);
                    res.truncated = cur_trunc;
                    res.affected = None;
                } else {
                    res.columns.clear();
                    res.rows.clear();
                    res.affected = Some(n);
                }
                cur_trunc = false;
            }
            _ => {}
        }
    }
    Ok(res)
}

#[tauri::command]
pub async fn db_query(dbs: State<'_, Dbs>, id: String, sql: String, max_rows: Option<usize>) -> Result<QueryResult, String> {
    let conn = get_conn(&dbs, &id)?;
    let max = max_rows.unwrap_or(5000).clamp(1, 100_000);
    tauri::async_runtime::spawn_blocking(move || -> Result<QueryResult, String> {
        let t = Instant::now();
        let mut g = conn.lock().map_err(|e| e.to_string())?;
        let mut r = match &mut *g {
            Conn::Sqlite(c) => run_sqlite(c, &sql, max)?,
            Conn::Pg(cl) => run_pg(cl, &sql, max)?,
        };
        r.ms = t.elapsed().as_millis() as u64;
        Ok(r)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Runs the statements in ONE transaction: all or nothing. Returns the affected row count of each statement.
#[tauri::command]
pub async fn db_exec_tx(dbs: State<'_, Dbs>, id: String, statements: Vec<String>, expect: Option<u64>) -> Result<Vec<u64>, String> {
    let conn = get_conn(&dbs, &id)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<u64>, String> {
        let mut g = conn.lock().map_err(|e| e.to_string())?;
        let mut counts = Vec::new();
        match &mut *g {
            Conn::Sqlite(c) => {
                c.execute_batch("BEGIN").map_err(|e| e.to_string())?;
                for s in &statements {
                    match c.execute(s, []) {
                        Ok(n) if expect.map(|x| x != n as u64).unwrap_or(false) => {
                            let _ = c.execute_batch("ROLLBACK");
                            return Err(format!("Операция затронула {n} строк вместо {} — изменения отменены:
{s}", expect.unwrap()));
                        }
                        Ok(n) => counts.push(n as u64),
                        Err(e) => { let _ = c.execute_batch("ROLLBACK"); return Err(format!("{e}\n(изменения отменены)")); }
                    }
                }
                c.execute_batch("COMMIT").map_err(|e| e.to_string())?;
            }
            Conn::Pg(cl) => {
                cl.batch_execute("BEGIN").map_err(pg_err)?;
                for s in &statements {
                    match cl.simple_query(s) {
                        Ok(msgs) => {
                            let n = msgs.iter().rev().find_map(|m| if let SimpleQueryMessage::CommandComplete(n) = m { Some(*n) } else { None }).unwrap_or(0);
                            if expect.map(|x| x != n).unwrap_or(false) {
                                let _ = cl.batch_execute("ROLLBACK");
                                return Err(format!("Операция затронула {n} строк вместо {} — изменения отменены:
{s}", expect.unwrap()));
                            }
                            counts.push(n);
                        }
                        Err(e) => { let _ = cl.batch_execute("ROLLBACK"); return Err(format!("{}\n(изменения отменены)", pg_err(e))); }
                    }
                }
                cl.batch_execute("COMMIT").map_err(pg_err)?;
            }
        }
        Ok(counts)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Saves text into the Downloads folder under a free name; returns the full path.
#[tauri::command]
pub fn write_downloads(name: String, text: String) -> Result<String, String> {
    let home = std::env::var("USERPROFILE").map_err(|e| e.to_string())?;
    let dir = std::path::PathBuf::from(home).join("Downloads");
    let safe: String = name.chars().map(|c| if "\\/:*?\"<>|".contains(c) { '_' } else { c }).collect();
    let (stem, ext) = match safe.rsplit_once('.') { Some((a, b)) => (a.to_string(), format!(".{b}")), None => (safe.clone(), String::new()) };
    let mut p = dir.join(&safe);
    let mut i = 1;
    while p.exists() {
        p = dir.join(format!("{stem} ({i}){ext}"));
        i += 1;
    }
    // BOM so Excel opens UTF-8 CSV correctly
    let mut bytes = vec![0xEF, 0xBB, 0xBF];
    bytes.extend_from_slice(text.as_bytes());
    std::fs::write(&p, bytes).map_err(|e| e.to_string())?;
    Ok(p.to_string_lossy().into_owned())
}

/// Raw bytes of a small file (DBeaver's encrypted credentials-config.json).
#[tauri::command]
pub fn read_file_bytes(path: String) -> Result<Vec<u8>, String> {
    let meta = std::fs::metadata(&path).map_err(|e| e.to_string())?;
    if meta.len() > 5 * 1024 * 1024 { return Err("file is larger than 5 MB".into()); }
    std::fs::read(&path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn hex_roundtrip() {
        let d = [0u8, 1, 15, 16, 255];
        assert_eq!(unhex(&hex(&d)).unwrap(), d);
        assert!(unhex("abc").is_none());
        assert!(unhex("zz").is_none());
    }
    #[test]
    fn single_select_cases() {
        assert_eq!(single_select("select 1;").as_deref(), Some("select 1"));
        assert_eq!(single_select("-- c\n  WITH a AS (select 1) select * from a ; ").as_deref(), Some("WITH a AS (select 1) select * from a"));
        assert_eq!(single_select("/* x */ table t").as_deref(), Some("table t"));
        assert!(single_select("select 1; select 2").is_none());
        assert!(single_select("delete from t").is_none());
        assert!(single_select("select 1 -- tail").is_none());
        assert!(single_select("").is_none());
        assert!(single_select("   ;").is_none());
    }
}
