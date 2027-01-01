//! Read-only Git overview for the tools panel: branch, changed files and their diffs, history, what was pushed.
//! The only network call is `ls-remote` on the user's button (see `remote_check`).
//! Nothing here writes to the repository: optional locks are off (an agent working in the same folder is not disturbed),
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
    let mut cmd = Command::new("git");
    cmd.args(["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "core.quotepath=false", "-C", dir])
        .args(args)
        .env("GIT_OPTIONAL_LOCKS", "0")
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("LC_ALL", "C")
        .stdin(Stdio::null())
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
            None if start.elapsed() > TIMEOUT => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("git не ответил за 15 секунд".into());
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
        ["core.sshcommand", "core.gitproxy", "core.askpass"].contains(&k.as_str()) || k.starts_with("protocol.") || k.starts_with("credential.")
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
    fn password_is_removed_from_the_address() {
        assert_eq!(without_password("https://me:tok@github.com/o/r.git"), "https://github.com/o/r.git");
        assert_eq!(without_password("git@github.com:o/r.git"), "git@github.com:o/r.git");
    }
}
