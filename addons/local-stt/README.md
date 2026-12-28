# tinyasr-server

Optional local speech recognition for MiniTerm, built on [TinyASR](https://github.com/dkaraush/tinyasr).
Licence: GPL-3.0-or-later (see LICENSE). MiniTerm runs it as a separate program.

`tinyasr-server <model.tzf.gz> <silero_vad.onnx.gz>`, token in `TINYASR_TOKEN`. Prints `PORT <n>` and serves
`POST /v1/audio/transcriptions` (multipart: `file` = 16-bit mono 16 kHz WAV, `language`, `prompt` = comma-separated words).
It exits when its stdin closes (MiniTerm is gone) or after 10 minutes without requests.

Build: `powershell -File scripts\build-local-stt.ps1`.
