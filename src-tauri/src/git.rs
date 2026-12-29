//! Read-only Git overview for the tools panel: branch, changed files, the diff of one file.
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
        o.files.push(GitFile { x: x.into(), y: y.into(), path: entry[3..].into(), orig });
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
    Ok(o)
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
}
