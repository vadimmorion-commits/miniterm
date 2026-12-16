// Experiment: what does ConPTY + PSReadLine do with a typed long line when the terminal is
// narrowed and widened again? Prints the emulated screen after each step.
// Run: cargo run --example conpty_resize
use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};
use std::time::Duration;

struct Screen { w: usize, h: usize, rows: Vec<Vec<char>>, x: usize, y: usize }
impl Screen {
    fn new(w: usize, h: usize) -> Self { Screen { w, h, rows: vec![vec![' '; w]; h], x: 0, y: 0 } }
    fn resize(&mut self, w: usize) { self.w = w; for r in &mut self.rows { r.resize(w, ' '); } if self.x >= w { self.x = w - 1; } }
    fn feed(&mut self, s: &str) {
        let cs: Vec<char> = s.chars().collect();
        let mut i = 0;
        while i < cs.len() {
            let c = cs[i];
            if c == '\x1b' && i + 1 < cs.len() {
                if cs[i + 1] == '[' {
                    let mut j = i + 2; let mut p = String::new();
                    while j < cs.len() && !(cs[j].is_ascii_alphabetic() || cs[j] == '~') { p.push(cs[j]); j += 1; }
                    let f = if j < cs.len() { cs[j] } else { ' ' };
                    let nums: Vec<usize> = p.trim_start_matches('?').split(';').map(|x| x.parse().unwrap_or(0)).collect();
                    let n = |k: usize, d: usize| { let v = nums.get(k).copied().unwrap_or(0); if v == 0 { d } else { v } };
                    if !p.starts_with('?') { match f {
                        'H' | 'f' => { self.y = (n(0, 1) - 1).min(self.h - 1); self.x = (n(1, 1) - 1).min(self.w - 1); }
                        'A' => self.y = self.y.saturating_sub(n(0, 1)),
                        'B' => self.y = (self.y + n(0, 1)).min(self.h - 1),
                        'C' => self.x = (self.x + n(0, 1)).min(self.w - 1),
                        'D' => self.x = self.x.saturating_sub(n(0, 1)),
                        'G' => self.x = (n(0, 1) - 1).min(self.w - 1),
                        'd' => self.y = (n(0, 1) - 1).min(self.h - 1),
                        'K' => { let m = nums.get(0).copied().unwrap_or(0); let (a, b) = match m { 0 => (self.x, self.w), 1 => (0, self.x + 1), _ => (0, self.w) }; for k in a..b { self.rows[self.y][k] = ' '; } }
                        'J' => { let m = nums.get(0).copied().unwrap_or(0); if m == 2 || m == 3 { for r in &mut self.rows { for c in r.iter_mut() { *c = ' '; } } } else if m == 0 { for k in self.x..self.w { self.rows[self.y][k] = ' '; } for r in self.y + 1..self.h { for c in self.rows[r].iter_mut() { *c = ' '; } } } }
                        'X' => { for k in self.x..(self.x + n(0, 1)).min(self.w) { self.rows[self.y][k] = ' '; } }
                        _ => {}
                    } }
                    i = j + 1; continue;
                } else if cs[i + 1] == ']' {
                    let mut j = i + 2;
                    while j < cs.len() && cs[j] != '\x07' && !(cs[j] == '\x1b' && j + 1 < cs.len() && cs[j + 1] == '\\') { j += 1; }
                    i = if j < cs.len() && cs[j] == '\x07' { j + 1 } else { j + 2 }; continue;
                } else { i += 2; continue; }
            }
            match c {
                '\r' => self.x = 0,
                '\n' => { if self.y + 1 < self.h { self.y += 1; } else { self.rows.remove(0); self.rows.push(vec![' '; self.w]); } }
                '\x08' => self.x = self.x.saturating_sub(1),
                '\x07' => {}
                c if c >= ' ' => {
                    if self.x >= self.w { self.x = 0; if self.y + 1 < self.h { self.y += 1; } else { self.rows.remove(0); self.rows.push(vec![' '; self.w]); } }
                    self.rows[self.y][self.x] = c; self.x += 1;
                }
                _ => {}
            }
            i += 1;
        }
    }
    fn dump(&self, title: &str) {
        println!("--- {title} (cols={}, cursor={},{}) ---", self.w, self.x, self.y);
        let last = self.rows.iter().rposition(|r| r.iter().any(|c| *c != ' ')).unwrap_or(0);
        for r in &self.rows[..=last] { println!("|{}", r.iter().collect::<String>().trim_end()); }
    }
}

fn scenario(name: &str, after: &[&str]) {
    let pair = native_pty_system().openpty(PtySize { rows: 20, cols: 50, pixel_width: 0, pixel_height: 0 }).unwrap();
    let mut cmd = CommandBuilder::new("pwsh.exe");
    cmd.arg("-NoLogo");
    cmd.arg("-NoProfile");
    cmd.cwd("C:\\Work\\miniterm");
    let mut child = pair.slave.spawn_command(cmd).unwrap();
    let mut reader = pair.master.try_clone_reader().unwrap();
    let writer = Arc::new(Mutex::new(pair.master.take_writer().unwrap()));
    let buf: Arc<Mutex<Vec<u8>>> = Arc::new(Mutex::new(Vec::new()));
    let b2 = buf.clone();
    let w2 = writer.clone();
    std::thread::spawn(move || {
        let mut t = [0u8; 4096];
        while let Ok(n) = reader.read(&mut t) {
            if n == 0 { break; }
            // ConPTY asks for the cursor position (ESC[6n) and waits for an answer
            if t[..n].windows(4).any(|w| w == b"[6n") { { let mut g = w2.lock().unwrap(); let _ = g.write_all(b"[1;1R"); let _ = g.flush(); } }
            b2.lock().unwrap().extend_from_slice(&t[..n]);
        }
    });
    let mut scr = Screen::new(50, 20);
    let drain = |scr: &mut Screen| { let mut g = buf.lock().unwrap(); let s = String::from_utf8_lossy(&g).into_owned(); g.clear(); if std::env::var_os("RAW").is_some() && !s.is_empty() { println!("RAW> {:?}", s); } scr.feed(&s); };
    std::thread::sleep(Duration::from_millis(2500));
    drain(&mut scr);
    { let mut g = writer.lock().unwrap(); g.write_all(b"alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november oscar papa").unwrap(); g.flush().unwrap(); }
    std::thread::sleep(Duration::from_millis(800));
    drain(&mut scr);
    println!("\n==================== {name} ====================");
    scr.dump("typed at 50 cols");
    pair.master.resize(PtySize { rows: 20, cols: 120, pixel_width: 0, pixel_height: 0 }).unwrap();
    scr.resize(120);
    std::thread::sleep(Duration::from_millis(800));
    drain(&mut scr);
    scr.dump("after widening to 120 cols (no key sent)");
    for k in after {
        { let mut g = writer.lock().unwrap(); g.write_all(k.as_bytes()).unwrap(); g.flush().unwrap(); }
        std::thread::sleep(Duration::from_millis(400));
    }
    if !after.is_empty() { drain(&mut scr); scr.dump("after nudge keys"); }
    let _ = child.kill();
}

fn main() {
    scenario("A: nothing", &[]);
    scenario("B: Left, Right", &["\x1b[D", "\x1b[C"]);
    scenario("C: End", &["\x1b[F"]);
    scenario("D: Ctrl+Left, Ctrl+Right", &["\x1b[1;5D", "\x1b[1;5C"]);
}
