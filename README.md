# MiniTerm

A small, free and open-source terminal for Windows, built with **Tauri 2 + xterm.js + Rust**.
Warp-style layout (vertical tabs, mini file explorer), light on memory, easy to hack on.

## Features
- Vertical tabs with search, current folder and git branch
- Tabs and split panes restore on restart, each in its own folder
- Mini file explorer: browse, search, double-click to `cd` / insert a path
- Command history search overlay (`Ctrl+R`, reads PSReadLine history)
- Clipboard: text paste, and image paste for CLI tools (sends `Alt+V` when the clipboard holds only an image)
- Dark theme, own window controls

Docs: [User guide](docs/USER-GUIDE.md) (RU) · [Architecture](docs/ARCHITECTURE.md) (RU)

## Shortcuts
| Key | Action |
|---|---|
| Ctrl+T / Ctrl+W | new tab / close pane or tab |
| Ctrl+Tab, Ctrl+1..9 | switch tabs |
| Ctrl+Shift+D / Ctrl+Shift+E | split right / down |
| Alt+Arrows | move between panes |
| Ctrl+R | history search |
| Ctrl+B / Ctrl+Shift+B | toggle tabs / explorer |
| Ctrl+= / Ctrl+- / Ctrl+0 | font size |

## Build
Requirements: Node 20+, Rust (MSVC toolchain), WebView2 (included in Windows 11).

```
npm install
npm run tauri dev            # development
npx tauri build --no-bundle  # release exe in src-tauri/target/release
```

## How to run (project folder: `C:\Work\miniterm`)

```powershell
cd C:\Work\miniterm

# 1. Run the already built exe (fastest)
.\src-tauri\target\release\miniterm.exe

# 2. Rebuild, then run
taskkill /IM miniterm.exe /F          # close the running app first, otherwise "Access is denied"
npx tauri build --no-bundle           # ~2-3 min
.\src-tauri\target\release\miniterm.exe

# 3. Dev mode (hot reload of the frontend)
npx tauri dev
```

Installers (after a full `npx tauri build`): `src-tauri\target\release\bundle\nsis\*-setup.exe`, `bundle\msi\*.msi`.

## Working in the app while developing it

Two copies, so rebuilding never kills the one you work in:

| | exe | data |
|---|---|---|
| **stable** (daily use) | `C:\Work\miniterm-stable\miniterm.exe` | normal app data |
| **dev** (what gets rebuilt) | `src-tauri\target\release\miniterm.exe` | separate: `C:\Work\miniterm-dev-data` |

```powershell
cd C:\Work\miniterm
powershell -ExecutionPolicy Bypass -File scripts\stable-run.ps1     # start your everyday copy
powershell -ExecutionPolicy Bypass -File scripts\dev-run.ps1        # start the dev build (stops only the previous dev instance)
powershell -ExecutionPolicy Bypass -File scripts\stable-update.ps1  # promote the dev build to stable (works while stable is running; restart it afterwards)
```

Never use `taskkill /IM miniterm.exe`: it kills every copy, including the stable one.

### Updates from GitHub

The app checks GitHub releases (`vadimmorion-commits/miniterm`) on start (stable copy only) and via ⚙ → "Проверить обновления". If a newer version exists, a green `⬆ vX.Y.Z` button appears in the top bar: it closes the app normally, downloads `miniterm.exe` from the release, swaps the file and starts the new version. The dev build never self-updates.

To publish: bump `version` in `src-tauri/tauri.conf.json`, `npx tauri build --no-bundle`, then `powershell -ExecutionPolicy Bypass -File scripts/release.ps1 -Notes "..."`.

## Roadmap
- Design polish
- Themes, backgrounds, fonts
- Plugins ("mini toolbox"): JSON viewer and diff, Parquet viewer, Unix time converter
- Agent monitor: one window with every chat, its status, a click to jump to it (quick-reply buttons to be decided)
- Settings export and import, to move to another machine
- Git overview: branch, changed files, diff
- Shell choice: cmd, WSL, Git Bash besides PowerShell

## Plugins
Install any plugin at your own risk: it runs inside MiniTerm with full access to the program and the terminals.

## License
MIT

## E2E-тесты интерфейса (Playwright)
`npm run e2e` — настоящий фронтенд (vite) в Chromium, команды Tauri подменены (`e2e/mock.ts`: `invoke`/`listen`, состояние в sessionStorage).
Проверяют вкладки, переименование, поиск в выводе, настройки «Агенты», оповещения агента «ждёт ответа». Rust-часть проверяют `cargo test --release` в `src-tauri`.
Браузер Chromium общий с другими проектами (`%LOCALAPPDATA%\ms-playwright`), отдельно скачивать не нужно, если версия Playwright та же (1.61).
