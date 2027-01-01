//! Git tool: branch, changed files and their diffs, history, what was pushed; commit and push.
//! The network is used only on the user's buttons (`remote_check`, `push`), the repository is written only by
//! `commit` and `push`. Looking never writes: optional locks are off (an agent working in the same folder is not disturbed),
//! and what a repository's own config could make git run for `status`/`diff` (fsmonitor, external diff, textconv) is off too.
use std::io::Read;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

const STATUS_CAP: usize = 1_000_000;
const DIFF_CAP: usize = 300_000;
const MAX_FILES: usize = 1000;
const TIMEOUT: Duration = Duration::from_secs(15);

#[derive(serde::Serialize, Debug)]
pub struct GitFile {
    /// Status in the index and in the working tree, as `git status --porcelain` prints them.
    x: String,
    y: String,
    path: String,
    orig: Option<String>,
    /// Lines added / removed against HEAD; None for new and binary files.
    add: Option<u32>,
    del: Option<u32>,
}

#[derive(serde::Serialize, Debug, Default)]
pub struct GitOverview {
    /// None = the folder is not inside a repository.
    root: Option<String>,
    branch: String,
    ahead: u32,
    behind: u32,
    files: Vec<GitFile>,
    truncated: bool,
    /// e.g. `origin/main`; None = the branch tracks nothing.
    upstream: Option<String>,
    /// Address of the remote that the branch is pushed to (without a password in it).
    remote_url: Option<String>,
    /// Commits of HEAD that are on no remote branch; None = there is no remote.
    unpushed: Option<u32>,
    /// The commit the server had at the last contact (the upstream branch).
    pushed_head: Option<String>,
    /// The last `git push` from this computer, from the reflog of the upstream branch.
    last_push: Option<GitPush>,
}

#[derive(serde::Serialize, Debug)]
pub struct GitPush {
    hash: String,
    /// Unix seconds.
    time: u64,
}

#[derive(serde::Serialize, Debug)]
pub struct GitCommit {
    hash: String,
    author: String,
    time: u64,
    subject: String,
    /// None = there is no remote to compare with.
    pushed: Option<bool>,
}

#[derive(serde::Serialize, Debug)]
pub struct GitStat {
    path: String,
    orig: Option<String>,
    add: Option<u32>,
    del: Option<u32>,
}

#[derive(serde::Serialize, Debug)]
pub struct GitDiff {
    text: String,
    truncated: bool,
}

struct Out {
    code: Option<i32>,
    out: Vec<u8>,
    err: String,
    truncated: bool,
}

fn run(dir: &str, args: &[&str], cap: usize) -> Result<Out, String> {
    exec(dir, args, cap, None, TIMEOUT)
}

fn exec(dir: &str, args: &[&str], cap: usize, input: Option<Vec<u8>>, timeout: Duration) -> Result<Out, String> {
    let mut cmd = Command::new("git");
    cmd.args(["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "core.quotepath=false", "-C", dir])
        .args(args)
        .env("GIT_OPTIONAL_LOCKS", "0")
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("LC_ALL", "C")
        .stdin(if input.is_some() { Stdio::piped() } else { Stdio::null() })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // no console window
    }
    let mut child = cmd.spawn().map_err(|e| match e.kind() {
        std::io::ErrorKind::NotFound => "Git не установлен или не найден в PATH".to_string(),
        _ => format!("не удалось запустить git: {e}"),
    })?;
    if let (Some(data), Some(mut pipe)) = (input, child.stdin.take()) {
        std::thread::spawn(move || { let _ = std::io::Write::write_all(&mut pipe, &data); });
    }
    let drain = |mut r: Box<dyn Read + Send>, cap: usize| {
        std::thread::spawn(move || {
            let (mut keep, mut over, mut buf) = (Vec::new(), false, [0u8; 8192]);
            while let Ok(n) = r.read(&mut buf) {
                if n == 0 { break; }
                let room = cap - keep.len();
                keep.extend_from_slice(&buf[..n.min(room)]);
                over |= n > room; // the rest is read and dropped, so git can finish
            }
            (keep, over)
        })
    };
    let o = drain(Box::new(child.stdout.take().unwrap()), cap);
    let e = drain(Box::new(child.stderr.take().unwrap()), 4000);
    let start = Instant::now();
    let code = loop {
        match child.try_wait().map_err(|e| e.to_string())? {
            Some(st) => break st.code(),
            None if start.elapsed() > timeout => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(if timeout == TIMEOUT { "git не ответил за 15 секунд" } else { "git не закончил за 5 минут и остановлен" }.into());
            }
            None => std::thread::sleep(Duration::from_millis(20)),
        }
    };
    let (out, truncated) = o.join().map_err(|_| "git: read failed".to_string())?;
    let (err, _) = e.join().map_err(|_| "git: read failed".to_string())?;
    Ok(Out { code, out, err: String::from_utf8_lossy(&err).trim().to_string(), truncated })
}

/// `## main...origin/main [ahead 1, behind 2]`
fn parse_head(line: &str, o: &mut GitOverview) {
    let line = line.strip_prefix("## ").unwrap_or(line);
    let (name, counts) = match line.split_once(" [") { Some((a, b)) => (a, b.trim_end_matches(']')), None => (line, "") };
    let name = name.strip_prefix("No commits yet on ").unwrap_or(name);
    o.branch = name.split("...").next().unwrap_or(name).to_string();
    for part in counts.split(", ") {
        if let Some(n) = part.strip_prefix("ahead ") { o.ahead = n.parse().unwrap_or(0); }
        if let Some(n) = part.strip_prefix("behind ") { o.behind = n.parse().unwrap_or(0); }
    }
}

/// Output of `git status --porcelain=v1 -z --branch`; a rename is followed by one more field with the old name.
fn parse_status(out: &[u8], o: &mut GitOverview) {
    let text = String::from_utf8_lossy(out);
    let mut it = text.split('\0');
    while let Some(entry) = it.next() {
        if entry.starts_with("## ") { parse_head(entry, o); continue; }
        if entry.len() < 4 || !entry.is_char_boundary(3) { continue; }
        let (x, y) = (&entry[0..1], &entry[1..2]);
        let orig = if x == "R" || x == "C" || y == "R" || y == "C" { it.next().map(str::to_string) } else { None };
        if o.files.len() >= MAX_FILES { o.truncated = true; break; }
        o.files.push(GitFile { x: x.into(), y: y.into(), path: entry[3..].into(), orig, add: None, del: None });
    }
}

fn overview(cwd: &str) -> Result<GitOverview, String> {
    if !std::path::Path::new(cwd).is_dir() { return Ok(GitOverview::default()); }
    let top = run(cwd, &["rev-parse", "--show-toplevel"], 4000)?;
    if top.code != Some(0) {
        return if top.err.contains("not a git repository") || top.err.contains("must be run in a work tree") { Ok(GitOverview::default()) } else { Err(top.err) };
    }
    let root = String::from_utf8_lossy(&top.out).trim().to_string();
    let st = run(&root, &["status", "--porcelain=v1", "-z", "--branch", "--untracked-files=all"], STATUS_CAP)?;
    if st.code != Some(0) { return Err(st.err); }
    let mut o = GitOverview { root: Some(root), truncated: st.truncated, ..Default::default() };
    parse_status(&st.out, &mut o);
    add_remote_info(&mut o);
    add_line_counts(&mut o);
    Ok(o)
}

/// One line of git output, None if the command failed or printed nothing.
fn line(dir: &str, args: &[&str]) -> Option<String> {
    let r = run(dir, args, 4000).ok()?;
    let s = String::from_utf8_lossy(&r.out).trim().to_string();
    (r.code == Some(0) && !s.is_empty()).then_some(s)
}

/// `--numstat -z` output: `add TAB del TAB path NUL`, for a rename `add TAB del TAB NUL old NUL new NUL`.
fn parse_numstat(out: &[u8]) -> Vec<GitStat> {
    let text = String::from_utf8_lossy(out);
    let mut it = text.split('\0');
    let mut all = Vec::new();
    while let Some(entry) = it.next() {
        let mut f = entry.trim_start_matches('\n').splitn(3, '\t');
        let (Some(a), Some(d), Some(p)) = (f.next(), f.next(), f.next()) else { continue };
        let (orig, path) = if p.is_empty() { (it.next().map(str::to_string), it.next().unwrap_or("").to_string()) } else { (None, p.to_string()) };
        all.push(GitStat { path, orig, add: a.parse().ok(), del: d.parse().ok() });
        if all.len() >= MAX_FILES { break; }
    }
    all
}

fn add_line_counts(o: &mut GitOverview) {
    let Some(root) = o.root.as_deref() else { return };
    let Ok(r) = run(root, &["diff", "--no-ext-diff", "--no-textconv", "--numstat", "-z", "-M", "HEAD", "--"], STATUS_CAP) else { return };
    if r.code != Some(0) { return; } // no commits yet
    let stats: std::collections::HashMap<String, GitStat> = parse_numstat(&r.out).into_iter().map(|s| (s.path.clone(), s)).collect();
    for f in &mut o.files {
        if let Some(s) = stats.get(&f.path) { f.add = s.add; f.del = s.del; }
    }
}

/// `https://user:token@host/…` without the user and the token.
fn without_password(url: &str) -> String {
    match url.split_once("://") {
        Some((scheme, rest)) => {
            let host_end = rest.find('/').unwrap_or(rest.len());
            match rest[..host_end].rfind('@') { Some(at) => format!("{scheme}://{}", &rest[at + 1..]), None => url.to_string() }
        }
        None => url.to_string(),
    }
}

/// (remote name, branch ref on the server, local copy of it) of the current branch: what it tracks, or else the
/// branch of the same name on a remote (pushed without `-u`).
fn tracked(root: &str, branch: &str) -> Option<(String, String, String)> {
    let cfg = |key: &str| line(root, &["config", "--get", &format!("branch.{branch}.{key}")]);
    if let (Some(remote), Some(merge)) = (cfg("remote"), cfg("merge")) {
        return Some((remote, merge, line(root, &["rev-parse", "--symbolic-full-name", "@{upstream}"])?));
    }
    let mut remotes: Vec<String> = line(root, &["remote"])?.lines().map(str::to_string).collect();
    remotes.sort_by_key(|r| r != "origin");
    remotes.into_iter().find_map(|r| {
        let local = format!("refs/remotes/{r}/{branch}");
        line(root, &["rev-parse", "--verify", "-q", &local])?;
        Some((r, format!("refs/heads/{branch}"), local))
    })
}

fn add_remote_info(o: &mut GitOverview) {
    let Some(root) = o.root.clone() else { return };
    let remotes = line(&root, &["remote"]).unwrap_or_default();
    if remotes.is_empty() { return; }
    o.unpushed = line(&root, &["rev-list", "--count", "HEAD", "--not", "--remotes"]).and_then(|s| s.parse().ok());
    let found = tracked(&root, &o.branch);
    let remote = found.as_ref().map(|t| t.0.clone()).or_else(|| remotes.lines().next().map(str::to_string));
    o.remote_url = remote.and_then(|r| line(&root, &["remote", "get-url", "--", &r])).map(|u| without_password(&u));
    let Some((_, _, full)) = found else { return };
    o.upstream = Some(full.trim_start_matches("refs/remotes/").to_string());
    o.pushed_head = line(&root, &["rev-parse", "--verify", "-q", &full]);
    if let Ok(r) = run(&root, &["log", "-g", "--no-show-signature", "--date=unix", "--format=%H%x09%gd%x09%gs", "-n", "200", &full, "--"], 100_000) {
        o.last_push = String::from_utf8_lossy(&r.out).lines().find_map(|l| {
            let mut f = l.splitn(3, '\t');
            let (hash, sel, what) = (f.next()?, f.next()?, f.next()?);
            if !what.starts_with("update by push") { return None; }
            let time = sel.rsplit_once("@{")?.1.trim_end_matches('}').parse().ok()?;
            Some(GitPush { hash: hash.to_string(), time })
        });
    }
}

const HISTORY: &str = "200";

fn history(root: &str) -> Result<Vec<GitCommit>, String> {
    let r = run(root, &["log", "--no-show-signature", "-n", HISTORY, "--format=%H%x00%an%x00%ct%x00%s", "HEAD", "--"], STATUS_CAP)?;
    if r.code != Some(0) { return if r.err.contains("bad revision") || r.err.contains("unknown revision") { Ok(Vec::new()) } else { Err(r.err) }; }
    let local: Option<std::collections::HashSet<String>> = if line(root, &["remote"]).is_some() {
        let l = run(root, &["rev-list", "HEAD", "--not", "--remotes"], STATUS_CAP)?;
        Some(String::from_utf8_lossy(&l.out).lines().map(str::to_string).collect())
    } else { None };
    Ok(String::from_utf8_lossy(&r.out).lines().filter_map(|l| {
        let mut f = l.splitn(4, '\0');
        let (hash, author, time, subject) = (f.next()?, f.next()?, f.next()?, f.next()?);
        Some(GitCommit { pushed: local.as_ref().map(|s| !s.contains(hash)), hash: hash.into(), author: author.into(), time: time.parse().unwrap_or(0), subject: subject.into() })
    }).collect())
}

fn commit_hash(h: &str) -> Result<(), String> {
    if (7..=64).contains(&h.len()) && h.bytes().all(|b| b.is_ascii_hexdigit()) { Ok(()) } else { Err(format!("недопустимый коммит: {h}")) }
}

/// Files of one commit (a merge is compared with its first parent).
fn commit_files(root: &str, hash: &str) -> Result<Vec<GitStat>, String> {
    commit_hash(hash)?;
    let r = run(root, &["show", "--no-show-signature", "--no-ext-diff", "--no-textconv", "--diff-merges=first-parent", "--format=", "--numstat", "-z", "-M", hash, "--"], STATUS_CAP)?;
    if r.code != Some(0) { return Err(r.err); }
    Ok(parse_numstat(&r.out))
}

fn commit_diff(root: &str, hash: &str, path: &str, orig: Option<&str>) -> Result<GitDiff, String> {
    commit_hash(hash)?;
    let spec = format!(":(literal){path}");
    let old = orig.map(|p| format!(":(literal){p}"));
    let mut args = vec!["show", "--no-show-signature", "--no-ext-diff", "--no-textconv", "--no-color", "--diff-merges=first-parent", "--format=", "-p", "-M", hash, "--", &spec];
    if let Some(o) = &old { args.push(o); }
    let d = run(root, &args, DIFF_CAP)?;
    if d.code != Some(0) { return Err(d.err); }
    Ok(GitDiff { text: String::from_utf8_lossy(&d.out).into_owned(), truncated: d.truncated })
}

#[derive(serde::Serialize, Debug)]
pub struct GitRemote {
    /// The commit the server has on the tracked branch right now; None = the branch is not there.
    server: Option<String>,
    /// HEAD is that commit, or the server's branch already contains it.
    has_head: bool,
}

/// A repository's own settings that make git start a program while it talks to a server. With any of them nothing is sent.
fn runs_programs(root: &str) -> Result<bool, String> {
    let r = run(root, &["config", "--local", "--includes", "--name-only", "--list"], STATUS_CAP)?;
    Ok(String::from_utf8_lossy(&r.out).lines().any(|k| {
        let k = k.to_ascii_lowercase();
        ["core.sshcommand", "core.gitproxy", "core.askpass"].contains(&k.as_str()) || k.starts_with("protocol.") || (k.starts_with("credential.") && !k.ends_with(".username"))
            || (k.starts_with("remote.") && (k.ends_with(".uploadpack") || k.ends_with(".vcs")))
    }))
}

fn remote_check(root: &str) -> Result<GitRemote, String> {
    let branch = line(root, &["symbolic-ref", "--short", "-q", "HEAD"]).ok_or("ветка ничего не отслеживает на сервере")?;
    let (remote, merge, _) = tracked(root, &branch).ok_or("ветка ничего не отслеживает на сервере")?;
    if runs_programs(root)? { return Err("настройки этого репозитория запускают свои программы: проверьте в терминале".into()); }
    let r = run(root, &["-c", "protocol.ext.allow=never", "-c", "credential.interactive=false", "ls-remote", "--", &remote, &merge], 4000)?;
    if r.code != Some(0) { return Err(format!("не удалось связаться с сервером: {}", r.err.lines().last().unwrap_or(""))); }
    let server = String::from_utf8_lossy(&r.out).lines().find_map(|l| l.split_once('\t').filter(|(_, n)| *n == merge).map(|(h, _)| h.to_string()));
    let has_head = match &server {
        // an unknown server commit (someone else pushed, not fetched yet) makes merge-base fail: then we cannot say yes
        Some(s) => run(root, &["merge-base", "--is-ancestor", "HEAD", s], 100)?.code == Some(0),
        None => false,
    };
    Ok(GitRemote { server, has_head })
}

/// A new file has no diff yet: show its text as added lines. The path must stay inside the repository.
fn new_file(root: &str, path: &str) -> Result<GitDiff, String> {
    let base = std::fs::canonicalize(root).map_err(|e| e.to_string())?;
    let file = std::fs::canonicalize(base.join(path)).map_err(|e| e.to_string())?;
    if !file.starts_with(&base) || !file.is_file() { return Err(format!("недопустимый путь: {path}")); }
    let mut bytes = Vec::new();
    std::fs::File::open(&file).map_err(|e| e.to_string())?.take(DIFF_CAP as u64 + 1).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
    let truncated = bytes.len() > DIFF_CAP;
    bytes.truncate(DIFF_CAP);
    if bytes.contains(&0) { return Ok(GitDiff { text: "Binary file".into(), truncated: false }); }
    let text = String::from_utf8_lossy(&bytes).lines().map(|l| format!("+{l}")).collect::<Vec<_>>().join("\n");
    Ok(GitDiff { text, truncated })
}

fn file_diff(root: &str, path: &str, orig: Option<&str>, staged: bool, untracked: bool) -> Result<GitDiff, String> {
    if untracked { return new_file(root, path); }
    let spec = format!(":(literal){path}");
    let old = orig.map(|p| format!(":(literal){p}"));
    let mut args = vec!["diff", "--no-ext-diff", "--no-textconv", "--no-color", "-M"];
    if staged { args.push("--cached"); }
    args.push("--");
    args.push(&spec);
    if let Some(o) = &old { args.push(o); }
    let d = run(root, &args, DIFF_CAP)?;
    if d.code != Some(0) { return Err(d.err); }
    Ok(GitDiff { text: String::from_utf8_lossy(&d.out).into_owned(), truncated: d.truncated })
}

#[tauri::command]
pub async fn git_overview(cwd: String) -> Result<GitOverview, String> {
    tauri::async_runtime::spawn_blocking(move || overview(&cwd)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn git_file_diff(root: String, path: String, orig: Option<String>, staged: bool, untracked: bool) -> Result<GitDiff, String> {
    tauri::async_runtime::spawn_blocking(move || file_diff(&root, &path, orig.as_deref(), staged, untracked)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn git_history(root: String) -> Result<Vec<GitCommit>, String> {
    tauri::async_runtime::spawn_blocking(move || history(&root)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn git_commit_files(root: String, hash: String) -> Result<Vec<GitStat>, String> {
    tauri::async_runtime::spawn_blocking(move || commit_files(&root, &hash)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn git_commit_diff(root: String, hash: String, path: String, orig: Option<String>) -> Result<GitDiff, String> {
    tauri::async_runtime::spawn_blocking(move || commit_diff(&root, &hash, &path, orig.as_deref())).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn git_remote_check(root: String) -> Result<GitRemote, String> {
    tauri::async_runtime::spawn_blocking(move || remote_check(&root)).await.map_err(|e| e.to_string())?
}

// ---------- commit and push: the only writes, and only on the user's button ----------

/// Hooks and a slow network take much longer than a status request.
const WRITE_TIMEOUT: Duration = Duration::from_secs(300);
const MAX_MESSAGE: usize = 10_000;

/// A command that changes something; on failure the error is what git (or a hook) said, last lines only.
fn write(root: &str, args: &[&str], input: Option<Vec<u8>>) -> Result<(), String> {
    let r = exec(root, args, STATUS_CAP, input, WRITE_TIMEOUT)?;
    if r.code == Some(0) { return Ok(()); }
    let all = format!("{}\n{}", String::from_utf8_lossy(&r.out), r.err);
    let lines: Vec<&str> = all.lines().filter(|l| !l.trim().is_empty()).collect();
    Err(lines[lines.len().saturating_sub(12)..].join("\n"))
}

/// A `-z` list of paths from git, complete or an error.
fn path_list(root: &str, args: &[&str]) -> Result<Vec<String>, String> {
    let r = run(root, args, STATUS_CAP)?;
    if r.code != Some(0) { return Err(r.err); }
    if r.truncated { return Err("слишком много файлов: сделайте коммит в терминале".into()); }
    Ok(String::from_utf8_lossy(&r.out).split('\0').filter(|p| !p.is_empty()).map(str::to_string).collect())
}

/// Paths are passed on stdin: a long list does not fit into a Windows command line.
fn with_paths(root: &str, command: &[&str], paths: &[&String]) -> Result<(), String> {
    if paths.is_empty() { return Ok(()); }
    let mut input = Vec::new();
    for p in paths { input.extend_from_slice(p.as_bytes()); input.push(0); }
    let mut args = vec!["--literal-pathspecs"];
    args.extend_from_slice(command);
    args.extend_from_slice(&["--pathspec-from-file=-", "--pathspec-file-nul"]);
    write(root, &args, Some(input))
}

/// Commits exactly the chosen files (a rename: both names). Anything else that was staged is unstaged, the files
/// themselves stay as they are. It is an ordinary `git commit`, so the repository's hooks behave as in a terminal.
fn commit(root: &str, paths: &[String], message: &str) -> Result<(), String> {
    let message = message.trim();
    if message.is_empty() || message.len() > MAX_MESSAGE { return Err("напишите сообщение коммита".into()); }
    let busy = ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "REBASE_HEAD"].iter().any(|h| line(root, &["rev-parse", "-q", "--verify", h]).is_some());
    if busy { return Err("идёт слияние или перенос коммитов: завершите его в терминале".into()); }
    let chosen: std::collections::HashSet<&str> = paths.iter().map(String::as_str).collect();
    let staged = path_list(root, &["diff", "--cached", "--name-only", "--no-renames", "-z"])?;
    let mut unstaged = path_list(root, &["diff", "--no-ext-diff", "--name-only", "--no-renames", "-z"])?;
    unstaged.extend(path_list(root, &["ls-files", "--others", "--exclude-standard", "-z"])?);
    // only files that git itself lists as changed are ever named to it
    let add: Vec<&String> = unstaged.iter().filter(|p| chosen.contains(p.as_str())).collect();
    let drop: Vec<&String> = staged.iter().filter(|p| !chosen.contains(p.as_str())).collect();
    if add.is_empty() && drop.len() == staged.len() { return Err("не выбрано ни одного изменённого файла".into()); }
    with_paths(root, &["reset", "-q"], &drop)?;
    with_paths(root, &["add", "-A"], &add)?;
    write(root, &["commit", "-q", "-m", message], None)
}

/// Where a push of the current branch goes: (remote, branch on it, the branch is not bound to it yet).
fn push_target(root: &str) -> Result<(String, String, bool), String> {
    let branch = line(root, &["symbolic-ref", "--short", "-q", "HEAD"]).ok_or("сейчас нет текущей ветки (detached HEAD): отправьте из терминала")?;
    let bound = line(root, &["config", "--get", &format!("branch.{branch}.merge")]).is_some();
    if let Some((remote, merge, _)) = tracked(root, &branch) {
        if merge != format!("refs/heads/{branch}") { return Err("ветка отслеживает ветку с другим именем: отправьте из терминала".into()); }
        return Ok((remote, branch, !bound));
    }
    if bound { return Err("ветка настроена на сервер, но её там не видно: сделайте git fetch".into()); }
    let remotes = line(root, &["remote"]).ok_or("нет удалённого репозитория")?;
    let remote = remotes.lines().find(|r| *r == "origin").or_else(|| remotes.lines().next()).unwrap_or_default();
    Ok((remote.to_string(), branch, true))
}

/// An ordinary push of the current branch: never forced, no tags, no other branches.
/// Signing in is git's own business (Git Credential Manager may show its window); MiniTerm sees no password.
fn push(root: &str) -> Result<String, String> {
    let (remote, branch, unbound) = push_target(root)?;
    let spec = format!("HEAD:refs/heads/{branch}");
    let mut args = vec!["-c", "protocol.ext.allow=never", "push", "--porcelain"];
    if unbound { args.push("-u"); }
    args.extend_from_slice(&["--", &remote, &spec]);
    write(root, &args, None).map_err(|e| {
        if e.contains("fetch first") || e.contains("non-fast-forward") { "на сервере есть новые коммиты: сделайте git pull в терминале и отправьте снова".into() }
        else if e.contains("Authentication failed") || e.contains("could not read Username") || e.contains("Repository not found") || e.contains("returned error: 403") {
            format!("сервер не пустил: проверьте вход (кнопка «Как настроить»)\n{e}")
        } else { e }
    })?;
    Ok(format!("{remote}/{branch}"))
}

#[tauri::command]
pub async fn git_commit(root: String, paths: Vec<String>, message: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || commit(&root, &paths, &message)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn git_push(root: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || push(&root)).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn head_line_variants() {
        let mut o = GitOverview::default();
        parse_head("## main...origin/main [ahead 2, behind 3]", &mut o);
        assert_eq!((o.branch.as_str(), o.ahead, o.behind), ("main", 2, 3));
        let mut o = GitOverview::default();
        parse_head("## No commits yet on trunk", &mut o);
        assert_eq!(o.branch, "trunk");
    }

    #[test]
    fn real_repository_status_and_diff() {
        let dir = std::env::temp_dir().join(format!("miniterm-git-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("sub")).unwrap();
        let d = dir.to_string_lossy().into_owned();
        assert!(overview(&d).unwrap().root.is_none());
        let git = |a: &[&str]| assert_eq!(run(&d, a, 4000).unwrap().code, Some(0), "{a:?}");
        git(&["init", "-q"]);
        git(&["config", "user.email", "t@example.invalid"]);
        git(&["config", "user.name", "t"]);
        git(&["config", "core.autocrlf", "false"]);
        std::fs::write(dir.join("a b.txt"), "one\n").unwrap();
        std::fs::write(dir.join("old.txt"), "same text\nsecond line\n").unwrap();
        git(&["add", "-A"]);
        git(&["commit", "-qm", "first"]);
        std::fs::write(dir.join("a b.txt"), "two\n").unwrap();
        git(&["mv", "old.txt", "new.txt"]);
        std::fs::write(dir.join("sub/файл.txt"), "привет\n").unwrap();
        let o = overview(&dir.join("sub").to_string_lossy()).unwrap();
        let root = o.root.clone().unwrap();
        let find = |p: &str| o.files.iter().find(|f| f.path == p).unwrap_or_else(|| panic!("{p} in {:?}", o.files));
        assert_eq!(find("a b.txt").y, "M");
        assert_eq!(find("new.txt").orig.as_deref(), Some("old.txt"));
        assert_eq!(find("sub/файл.txt").x, "?");
        assert!(file_diff(&root, "a b.txt", None, false, false).unwrap().text.contains("+two"));
        assert!(file_diff(&root, "new.txt", Some("old.txt"), true, false).unwrap().text.contains("rename from old.txt"));
        assert_eq!(file_diff(&root, "sub/файл.txt", None, false, true).unwrap().text, "+привет");
        assert!(file_diff(&root, "../outside.txt", None, false, true).is_err());
        std::fs::remove_dir_all(&dir).ok(); // read-only object files may stay behind on Windows
    }

    #[test]
    fn history_push_and_server_check() {
        let base = std::env::temp_dir().join(format!("miniterm-git-push-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(base.join("work")).unwrap();
        std::fs::create_dir_all(base.join("server")).unwrap();
        let w = base.join("work").to_string_lossy().into_owned();
        let s = base.join("server").to_string_lossy().into_owned();
        let git = |d: &str, a: &[&str]| assert_eq!(run(d, a, 4000).unwrap().code, Some(0), "{a:?}");
        git(&s, &["init", "-q", "--bare"]);
        git(&w, &["init", "-q", "-b", "main"]);
        git(&w, &["config", "user.email", "t@example.invalid"]);
        git(&w, &["config", "user.name", "t"]);
        git(&w, &["config", "core.autocrlf", "false"]);
        std::fs::write(base.join("work/a.txt"), "one\n").unwrap();
        git(&w, &["add", "-A"]);
        git(&w, &["commit", "-qm", "first"]);
        let o = overview(&w).unwrap();
        assert!(o.unpushed.is_none() && o.upstream.is_none() && o.last_push.is_none());
        assert_eq!(history(&w).unwrap()[0].pushed, None);
        git(&w, &["remote", "add", "origin", &s]);
        git(&w, &["push", "-q", "-u", "origin", "main"]);
        std::fs::write(base.join("work/a.txt"), "one\ntwo\n").unwrap();
        let o = overview(&w).unwrap();
        assert_eq!((o.unpushed, o.upstream.as_deref()), (Some(0), Some("origin/main")));
        assert!(o.last_push.unwrap().time > 0);
        assert_eq!((o.files[0].add, o.files[0].del), (Some(1), Some(0)));
        assert!(remote_check(&w).unwrap().has_head);
        // pushed without `-u`: the branch of the same name on the remote is still found
        git(&w, &["branch", "--unset-upstream"]);
        let o = overview(&w).unwrap();
        assert_eq!(o.upstream.as_deref(), Some("origin/main"));
        assert!(o.last_push.is_some() && o.pushed_head.is_some());
        assert!(remote_check(&w).unwrap().has_head);
        git(&w, &["commit", "-qam", "second"]);
        let h = history(&w).unwrap();
        assert_eq!((h[0].subject.as_str(), h[0].pushed, h[1].pushed), ("second", Some(false), Some(true)));
        assert!(!remote_check(&w).unwrap().has_head);
        let f = commit_files(&w, &h[0].hash).unwrap();
        assert_eq!((f[0].path.as_str(), f[0].add), ("a.txt", Some(1)));
        assert!(commit_diff(&w, &h[0].hash, "a.txt", None).unwrap().text.contains("+two"));
        assert!(commit_files(&w, "--output=x").is_err());
        git(&w, &["config", "core.sshCommand", "calc"]);
        assert!(remote_check(&w).is_err());
        std::fs::remove_dir_all(&base).ok();
    }

    #[test]
    fn commit_and_push_chosen_files() {
        let base = std::env::temp_dir().join(format!("miniterm-git-commit-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(base.join("work/docs")).unwrap();
        std::fs::create_dir_all(base.join("server")).unwrap();
        let w = base.join("work").to_string_lossy().into_owned();
        let s = base.join("server").to_string_lossy().into_owned();
        let git = |d: &str, a: &[&str]| assert_eq!(run(d, a, 4000).unwrap().code, Some(0), "{a:?}");
        git(&s, &["init", "-q", "--bare"]);
        git(&w, &["init", "-q", "-b", "main"]);
        git(&w, &["config", "user.email", "t@example.invalid"]);
        git(&w, &["config", "user.name", "t"]);
        git(&w, &["config", "core.autocrlf", "false"]);
        let put = |p: &str, text: &str| std::fs::write(base.join("work").join(p), text).unwrap();
        let names = || { let mut n: Vec<String> = overview(&w).unwrap().files.into_iter().map(|f| f.path).collect(); n.sort(); n };
        let owned = |p: &[&str]| p.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        put("a.txt", "one\n"); put("b.txt", "one\n"); put("gone.txt", "x\n"); put("old.txt", "same text\nsecond line\n");
        // the very first commit: only what was chosen, [brackets] are not a pattern
        put("docs/[1].md", "d\n");
        commit(&w, &owned(&["a.txt", "b.txt", "gone.txt", "old.txt"]), "first").unwrap();
        assert_eq!(names(), owned(&["docs/[1].md"]));
        put("a.txt", "two\n"); put("b.txt", "two\n");
        git(&w, &["add", "b.txt"]); // staged, but not chosen below
        std::fs::remove_file(base.join("work/gone.txt")).unwrap();
        git(&w, &["mv", "old.txt", "new.txt"]);
        assert!(commit(&w, &owned(&["a.txt"]), "  ").is_err());
        assert!(commit(&w, &owned(&["../outside", "."]), "nothing").is_err());
        commit(&w, &owned(&["a.txt", "gone.txt", "new.txt", "old.txt", "docs/[1].md"]), "-second: ok").unwrap();
        assert_eq!(names(), owned(&["b.txt"]));
        assert_eq!(history(&w).unwrap()[0].subject, "-second: ok");
        assert_eq!(std::fs::read_to_string(base.join("work/b.txt")).unwrap(), "two\n");
        // a hook that refuses is reported with its own words
        std::fs::write(base.join("work/.git/hooks/pre-commit"), "#!/bin/sh\necho 'not today' >&2\nexit 1\n").unwrap();
        assert!(commit(&w, &owned(&["b.txt"]), "third").unwrap_err().contains("not today"));
        std::fs::remove_file(base.join("work/.git/hooks/pre-commit")).unwrap();
        assert!(push(&w).is_err()); // no remote yet
        git(&w, &["remote", "add", "origin", &s]);
        assert_eq!(push(&w).unwrap(), "origin/main"); // the first push binds the branch
        assert_eq!(overview(&w).unwrap().unpushed, Some(0));
        // someone else pushed: our push is refused, never forced
        let other = base.join("other").to_string_lossy().into_owned();
        git(&w, &["clone", "-q", "-b", "main", &s, &other]);
        git(&other, &["-c", "user.email=o@example.invalid", "-c", "user.name=o", "commit", "-q", "--allow-empty", "-m", "theirs"]);
        git(&other, &["push", "-q", "origin", "main"]);
        commit(&w, &owned(&["b.txt"]), "third").unwrap();
        assert!(push(&w).unwrap_err().contains("git pull"));
        // a branch that tracks a branch of another name is not pushed into it
        git(&w, &["checkout", "-q", "-b", "feature", "--track", "origin/main"]);
        assert!(push(&w).unwrap_err().contains("другим именем"));
        std::fs::remove_dir_all(&base).ok();
    }

    #[test]
    fn password_is_removed_from_the_address() {
        assert_eq!(without_password("https://me:tok@github.com/o/r.git"), "https://github.com/o/r.git");
        assert_eq!(without_password("git@github.com:o/r.git"), "git@github.com:o/r.git");
    }
}
