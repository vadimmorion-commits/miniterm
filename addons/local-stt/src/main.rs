// SPDX-License-Identifier: GPL-3.0-or-later
//! A tiny local recognition server for MiniTerm (OpenAI-compatible transcription request, 127.0.0.1 only).
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const MAX_BODY: usize = 40 * 1024 * 1024; // about 20 minutes of 16 kHz mono
const IDLE_EXIT_S: u64 = 600;

static LAST_USE: AtomicU64 = AtomicU64::new(0);
fn now_s() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn unpack(path: &str) -> Result<Vec<u8>, String> {
    let raw = std::fs::read(path).map_err(|e| format!("{path}: {e}"))?;
    if !raw.starts_with(&[0x1f, 0x8b]) {
        return Ok(raw);
    }
    let mut out = Vec::new();
    flate2::read::GzDecoder::new(&raw[..]).read_to_end(&mut out).map_err(|e| format!("{path}: {e}"))?;
    Ok(out)
}

fn find(h: &[u8], n: &[u8]) -> Option<usize> {
    h.windows(n.len()).position(|w| w == n)
}

/// The parts of a multipart body: (name, content).
fn parts<'a>(body: &'a [u8], boundary: &str) -> Vec<(String, &'a [u8])> {
    let mark = format!("--{boundary}");
    let mut out = Vec::new();
    let mut rest = body;
    while let Some(i) = find(rest, mark.as_bytes()) {
        rest = &rest[i + mark.len()..];
        let Some(h) = find(rest, b"\r\n\r\n") else { break };
        let head = String::from_utf8_lossy(&rest[..h]).into_owned();
        rest = &rest[h + 4..];
        let end = find(rest, format!("\r\n{mark}").as_bytes()).unwrap_or(rest.len());
        if let Some(name) = head.split("name=\"").nth(1).and_then(|s| s.split('"').next()) {
            out.push((name.to_string(), &rest[..end]));
        }
        rest = &rest[end..];
    }
    out
}

/// Samples of a 16-bit mono 16 kHz WAV file.
fn pcm(b: &[u8]) -> Result<Vec<f32>, String> {
    if b.len() < 12 || &b[..4] != b"RIFF" || &b[8..12] != b"WAVE" {
        return Err("not a WAV file".into());
    }
    let mut i = 12;
    let mut format_ok = false;
    while i + 8 <= b.len() {
        let n = u32::from_le_bytes([b[i + 4], b[i + 5], b[i + 6], b[i + 7]]) as usize;
        let data = &b[i + 8..(i + 8).saturating_add(n).min(b.len())];
        if &b[i..i + 4] == b"fmt " && data.len() >= 16 {
            format_ok = data[..2] == [1, 0] && data[2..4] == [1, 0] && data[4..8] == 16000u32.to_le_bytes() && data[14..16] == [16, 0];
        }
        if &b[i..i + 4] == b"data" {
            if !format_ok {
                return Err("only 16-bit mono 16 kHz WAV".into());
            }
            return Ok(data.chunks_exact(2).map(|s| i16::from_le_bytes([s[0], s[1]]) as f32 / 32768.0).collect());
        }
        i = i.saturating_add(8 + n + (n & 1));
    }
    Err("no sound in the WAV file".into())
}

fn json_str(s: &str) -> String {
    let mut o = String::from("\"");
    for c in s.chars() {
        match c {
            '"' => o.push_str("\\\""),
            '\\' => o.push_str("\\\\"),
            c if (c as u32) < 0x20 => o.push_str(&format!("\\u{:04x}", c as u32)),
            c => o.push(c),
        }
    }
    o.push('"');
    o
}

fn transcribe(m: &tinyasr::Models, wav: &[u8], lang: &str, hint: &str) -> Result<String, String> {
    let x = pcm(wav)?;
    let mut t = tinyasr::Transcription::new(m, lang, 4)?;
    let words: Vec<&str> = hint.split(',').map(str::trim).filter(|w| !w.is_empty()).collect();
    if !words.is_empty() {
        t.set_context_phrases(&words, 0.0);
    }
    t.push(&x);
    t.finish();
    let mut out = String::new();
    for piece in &mut t {
        for w in piece {
            // `join`: the word continues the previous one (no space between them)
            if !out.is_empty() && !w.join && !out.ends_with('\n') && !w.text.starts_with('\n') {
                out.push(' ');
            }
            out.push_str(&w.text);
        }
    }
    Ok(out)
}

fn reply(mut s: &TcpStream, status: &str, body: &str) {
    let _ = write!(s, "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len());
    let _ = s.flush();
}

fn serve(m: &tinyasr::Models, token: &str, s: &TcpStream) {
    let _ = s.set_read_timeout(Some(Duration::from_secs(10)));
    let mut r = BufReader::new(s);
    let mut line = String::new();
    if r.by_ref().take(4096).read_line(&mut line).is_err() {
        return;
    }
    let request = line.trim().to_string();
    let (mut len, mut boundary, mut auth) = (0usize, String::new(), String::new());
    for _ in 0..64 {
        let mut h = String::new();
        if r.by_ref().take(4096).read_line(&mut h).is_err() || h.trim().is_empty() {
            break;
        }
        let Some((k, v)) = h.trim().split_once(':') else { continue };
        let v = v.trim();
        match k.to_ascii_lowercase().as_str() {
            "content-length" => len = v.parse().unwrap_or(0),
            "content-type" => boundary = v.split("boundary=").nth(1).unwrap_or("").trim_matches('"').to_string(),
            "authorization" => auth = v.to_string(),
            _ => {}
        }
    }
    // a refusal is sent only after the body is taken: closing with unread data would reset the connection instead
    let refuse = if !token.is_empty() && auth != format!("Bearer {token}") {
        Some(("401 Unauthorized", "wrong token"))
    } else if !request.starts_with("POST ") || !request.contains("/audio/transcriptions") {
        Some(("404 Not Found", "unknown address"))
    } else if len == 0 || len > MAX_BODY || boundary.is_empty() {
        Some(("400 Bad Request", "bad request size or type"))
    } else {
        None
    };
    if let Some((status, why)) = refuse {
        let _ = std::io::copy(&mut r.by_ref().take(len.min(MAX_BODY) as u64), &mut std::io::sink());
        return reply(s, status, &format!("{{\"error\":{}}}", json_str(why)));
    }
    let mut body = vec![0u8; len];
    if r.read_exact(&mut body).is_err() {
        return;
    }
    let p = parts(&body, &boundary);
    let get = |n: &str| p.iter().find(|(k, _)| k == n).map(|(_, v)| *v);
    let text = |n: &str| get(n).map(|v| String::from_utf8_lossy(v).into_owned()).unwrap_or_default();
    let lang = text("language");
    match get("file").ok_or_else(|| "no file".to_string()).and_then(|f| transcribe(m, f, &lang, &text("prompt"))) {
        Ok(t) => reply(s, "200 OK", &format!("{{\"text\":{},\"language\":{}}}", json_str(&t), json_str(&lang))),
        Err(e) => reply(s, "400 Bad Request", &format!("{{\"error\":{}}}", json_str(&e))),
    }
}

fn run() -> Result<(), String> {
    let a: Vec<String> = std::env::args().skip(1).collect();
    if a.len() != 2 {
        return Err("usage: tinyasr-server <model.tzf.gz> <silero_vad.onnx.gz>".into());
    }
    let (asr, vad) = (unpack(&a[0])?, unpack(&a[1])?);
    let mut m = tinyasr::Models::load(tinyasr::Files { asr: &asr, vad: &vad }).map_err(String::from)?;
    drop((asr, vad));
    m.set_threads(std::thread::available_parallelism().map(|n| (n.get() / 2).clamp(1, 4)).unwrap_or(2));
    let token = std::env::var("TINYASR_TOKEN").unwrap_or_default();
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    println!("PORT {}", listener.local_addr().map_err(|e| e.to_string())?.port());
    let _ = std::io::stdout().flush();

    LAST_USE.store(now_s(), Ordering::SeqCst);
    // MiniTerm holds our stdin: when it closes, nobody needs us any more
    std::thread::spawn(|| {
        let mut buf = [0u8; 64];
        while matches!(std::io::stdin().read(&mut buf), Ok(n) if n > 0) {}
        std::process::exit(0);
    });
    std::thread::spawn(|| loop {
        std::thread::sleep(Duration::from_secs(30));
        if now_s().saturating_sub(LAST_USE.load(Ordering::SeqCst)) > IDLE_EXIT_S {
            std::process::exit(0);
        }
    });
    for s in listener.incoming().flatten() {
        LAST_USE.store(now_s(), Ordering::SeqCst);
        serve(&m, &token, &s);
        LAST_USE.store(now_s(), Ordering::SeqCst);
    }
    Ok(())
}

fn main() {
    if let Err(e) = run() {
        eprintln!("{e}");
        std::process::exit(1);
    }
}
