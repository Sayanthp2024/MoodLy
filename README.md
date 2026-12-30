<p align="center">
  <img src="build/icon.png" alt="MOODLY icon" width="112" height="112" />
</p>

<h1 align="center">MOODLY</h1>

<p align="center">
  <strong>Mood-aware, typography-driven cinematic desktop lyrics for Windows & Linux.</strong>
</p>

<p align="center">
  <a href="https://github.com/Sayanthp2024/MoodLy/releases/latest"><img alt="Download Windows x64" src="https://img.shields.io/badge/Download-.exe%20(Windows%20x64)-C94B5E?style=for-the-badge" /></a>
  <a href="https://github.com/Sayanthp2024/MoodLy/releases/latest"><img alt="Download Linux x64" src="https://img.shields.io/badge/Download-.AppImage%20%7C%20.deb%20(Linux%20x64)-2F3E46?style=for-the-badge" /></a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-C94B5E?style=flat-square" /></a>
  <img alt="Platform: Windows & Linux x64" src="https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20x64-1F2937?style=flat-square" />
  <img alt="Electron 45" src="https://img.shields.io/badge/Electron-45.8-47848F?style=flat-square" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19.3-61DAFB?style=flat-square&logoColor=000" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-7.1-3178C6?style=flat-square" />
  <img alt="Fonts: SIL OFL 1.1" src="https://img.shields.io/badge/Fonts-SIL%20OFL%201.1-A19DE0?style=flat-square" />
</p>

<p align="center">
  <a href="#screenshots">Screenshots</a> ·
  <a href="#features">Features</a> ·
  <a href="#moods--typography">Moods & Typography</a> ·
  <a href="#getting-started">Getting Started</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#security--privacy">Security</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

---

**MOODLY** turns synchronized lyrics into living typography. Instead of a conventional dashboard with sidebars and card grids, it pairs six distinct **SIL OFL 1.1** display typefaces, **GSAP** kinetic entrances, **Three.js** GLSL shaders, bespoke **Canvas 2D** atmospheric effects, and smooth **Web Audio / Windows loopback** reactivity across three synchronized window modes: **Player**, **Floating**, and **Wallpaper**.

<p align="center">
  <img src="docs/screenshots/player-romantic.png" alt="MOODLY Player Mode in Romantic mood with Bodoni Moda typography and warm bokeh embers" width="100%" />
</p>

---

## Screenshots

### Player Mode — Ambience & Effects

| Cinema · Happy (`Archivo Black` + Golden-Hour Shafts) | Effects · Gamer Mode (Neon Grid + RGB Split) | Effects · Cartoon (Cel Outlines + Speed Lines) |
| :---: | :---: | :---: |
| <img src="docs/screenshots/player-happy.png" alt="Player Mode Happy mood with golden shafts" width="100%" /> | <img src="docs/screenshots/player-gamer.png" alt="Player Mode Gamer effect with neon grid and EFFECTS tray" width="100%" /> | <img src="docs/screenshots/player-cartoon.png" alt="Player Mode Cartoon effect with cel-shaded comic type" width="100%" /> |

### Floating Mode — Transparent Overlay & 9-Bar Harmonic Ribbon

Elliptically feathered edges dissolve every particle, halo, and shockwave to zero alpha before the window border—no hard rectangular box over your desktop.

| Cinema (`Romantic`) | Gamer (`Energetic`) | Cartoon (`Happy`) |
| :---: | :---: | :---: |
| <img src="docs/screenshots/floating-cinema.png" alt="Floating Mode Cinema overlay with harmonic ribbon" width="100%" /> | <img src="docs/screenshots/floating-gamer.png" alt="Floating Mode Gamer overlay with diamond HUD ripple" width="100%" /> | <img src="docs/screenshots/floating-cartoon.png" alt="Floating Mode Cartoon overlay with starburst pop" width="100%" /> |

### Wallpaper Mode — Fullscreen Three.js GLSL Visualizer

| Dreamy (`Cormorant Garamond` + Domain-Warped FBM Shader) | Gamer (`Anton` + Synth-Night Neon Horizon) |
| :---: | :---: |
| <img src="docs/screenshots/wallpaper-dreamy.png" alt="Wallpaper Mode Dreamy shader visualizer" width="100%" /> | <img src="docs/screenshots/wallpaper-gamer.png" alt="Wallpaper Mode Gamer neon visualizer" width="100%" /> |

---

## Features

- **Three synchronized presentation modes** sharing live playback position, lyrics, mood, typography, and effects from a single main-process state mirror:
  - **Player Mode** — Frameless editorial desktop app with mutually exclusive bottom trays (`AUDIO`, `SPOTIFY`, `LYRICS`, `EFFECTS`, `TYPE`).
  - **Floating Mode** — Transparent, borderless, always-on-top desktop overlay with drag, opacity, scale, click-through lock, feathered ambience, and a smooth **9-bar symmetrical harmonic ribbon**.
  - **Wallpaper Mode** — Fullscreen **Three.js** GLSL shader stage with mood-reactive color fields and kinetic typography.
- **Zero-setup OS Media Session (Windows SMTC & Linux MPRIS)** — Detects **Spotify Free**, VLC, browsers, and desktop players automatically via WinRT `GlobalSystemMediaTransportControls` on Windows and **`playerctl` MPRIS D-Bus** on Linux (metadata, album art, play/pause/seek) with **zero OAuth setup** and **zero scraping**.
- **Spotify Web API (OAuth PKCE)** — Optional official API integration using explicit IPv4 loopback (`http://127.0.0.1:43817/callback`) and Windows DPAPI encryption (`safeStorage`). Bring your own Spotify Developer App Client ID.
- **Local music playback & analysis** — Streams `MP3`, `FLAC`, `WAV`, `M4A`, and `OGG` through a custom allowlisted `moodly-media://` protocol with HTTP Byte Range seeking, automatic sibling `.lrc` discovery, and post-analyzer `GainNode` volume control so Web Audio analysis keeps working even at low volume or behind Wallpaper Mode.
- **Automatic runtime lyrics (LRCLIB)** — Fetches synced LRC (and plain-text fallback) from the public [LRCLIB](https://lrclib.net) REST API strictly inside the main process, with `LRCLIB (lrclib.net)` attribution, 30-day SQLite TTL caching, negative caching, stale-track race guards, and manual `.lrc`/text import. **Never scrapes Spotify's internal lyrics interface.**
- **Automatic mood engine** — Fuses offline lexical lyric sentiment (`0.55`) with real-time Web Audio acoustic features (`0.45`) in **`AUTO`** mode. Manual mood selection always takes priority and persists globally and per track.
- **Smooth music-reactive motion (zero text jitter)** — Dual-stage low-pass smoothing on **sustained energy**, **tonal brightness**, and **softened rhythmic crests** drives calm breathing drift, particle flow, shader ripples, and the 9-bar harmonic ribbon without snapping font sizes or restarting GSAP entrances mid-line.
- **Opt-in Windows audio-only loopback (`REACTIVE`)** — Enables live music-reactive visuals for Spotify Free and desktop apps without a microphone, video, or screen capture. Captured audio stays in memory inside an `AnalyserNode` with zero speaker output.
- **Visual effects (`EFFECTS` tray)** — Switch live between **`CINEMA`**, **`GAMER`** (neon synth grid, CRT scanlines, RGB chromatic split, diamond HUD pulses), and **`CARTOON`** (cel-shaded ink outlines, halftone dots, manga speed lines, starburst pops, outlined sparkles).
- **Local SQLite persistence** — Uses built-in `node:sqlite` (`DatabaseSync`)—no Python, no `node-gyp`, no native ABI rebuilds.

---

## Moods & Typography

MOODLY ships with **zero** default UI fonts (`Inter`, `Poppins`, `Roboto`) for lyrics. Every typeface is bundled locally under **SIL Open Font License 1.1** (`resources/THIRD_PARTY_FONT_LICENSES.txt`).

| # | Mood | Typeface | Motion Personality | Ambience Effect |
| :---: | :--- | :--- | :--- | :--- |
| `01` | **Romantic** | `Bodoni Moda Variable` | Velvet Drift | Warm rose-gold floating bokeh embers |
| `02` | **Melancholic** | `Instrument Serif` | Still Water | Fine diagonal nocturnal rain streaks |
| `03` | **Energetic** | `Anton` | Cut To Beat | Brisk diagonal kinetic light needles |
| `04` | **Happy** | `Archivo Black` | Solar Bounce | Feathered golden-hour sun shafts & dust motes |
| `05` | **Dreamy** | `Cormorant Garamond Variable` | Tidal Vapor | Silver-lavender lunar mist orbs & starlight |
| `06` | **Intense** | `Anton` | Shutter Strike | Rising crimson-tailed tungsten sparks & edge pulse |

> Toggle **`SYNE`** in the `TYPE` tray at any time to override the active mood typeface with bundled **`Syne Variable`** (experimental/electronic display).

---

## Getting Started

### Prerequisites
- **Windows 10/11 (x64)** or **Linux (x64)**
  - **Windows:** supports SMTC, DPAPI `safeStorage`, and WASAPI loopback `REACTIVE` audio out of the box.
  - **Linux:** install `playerctl` for automatic Spotify/VLC/browser MPRIS detection and `libsecret` / GNOME Keyring (or KWallet) if using Spotify OAuth PKCE. On **Wayland**, Floating Mode transparency/click-through varies by compositor (use `--ozone-platform=x11` if needed). Chromium `REACTIVE` system loopback is currently Windows-only; local audio files still provide full Web Audio reactivity on Linux.
- **Node.js 22+** and **npm 10+**

### Download Prebuilt Installers (Windows & Linux)

Download the latest release directly from [**GitHub Releases**](https://github.com/Sayanthp2024/MoodLy/releases/latest):

**Windows (x64)**
- **`MOODLY-Setup-0.2.0-x64.exe`** — NSIS installer (desktop & Start Menu shortcuts, selectable install directory)
- **`MOODLY-Portable-0.2.0-x64.exe`** — Single-file portable executable (no install required)

**Linux (x64)**
- **`MOODLY-0.2.0-linux-x86_64.AppImage`** — Portable AppImage (`chmod +x` and run)
- **`MOODLY-0.2.0-linux-amd64.deb`** — Debian/Ubuntu package (`sudo apt install ./MOODLY-0.2.0-linux-amd64.deb`; recommends `playerctl` for automatic MPRIS detection)

> Windows builds are currently **unsigned** (no code-signing certificate configured), so SmartScreen may prompt *More info → Run anyway* on first launch. Linux artifacts are built in CI; live `playerctl`/Wayland testing on your target distro is recommended.

### Run from Source

```bash
git clone https://github.com/Sayanthp2024/MoodLy.git
cd MoodLy
npm install
npm run dev
```

> If your shell inherits `ELECTRON_RUN_AS_NODE=1`, clear it first in PowerShell:
> ```powershell
> Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
> ```

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start MOODLY in development mode with HMR |
| `npm run preview` | Preview the built production bundle |
| `npm run typecheck` | Run TypeScript checks (`tsconfig.node.json` & `tsconfig.web.json`) |
| `npm run test` | Run the Vitest unit test suite (49 tests across 11 files) |
| `npm run verify` | Run `typecheck`, `test`, and `electron-vite build` |
| `npm run dist:dir` | Build unpacked Windows app under `release/win-unpacked/` |
| `npm run dist:win` | Build Windows NSIS Setup & Portable `.exe` under `release/` |
| `npm run dist:linux` | Build Linux `AppImage` & `.deb` under `release/` (run on Linux or via CI) |

### Automated Releases (Windows + Linux)

Pushing a `v*` tag (or running the **Build & Release** workflow manually on GitHub Actions) builds both **Windows** (`.exe` Setup + Portable) and **Linux** (`.AppImage` + `.deb`) artifacts in parallel via [`.github/workflows/release.yml`](.github/workflows/release.yml), then publishes them together in a single GitHub Release.

---

## Controls & Shortcuts

| Control / Shortcut | Action |
| :--- | :--- |
| `Space` | Play / Pause (Local Audio, Spotify, SMTC, or LRC preview clock) |
| `Esc` | Exit fullscreen **Wallpaper Mode** |
| `Ctrl+Shift+M` | Global recovery shortcut — unlocks click-through **Floating Mode** (or focuses Player) |
| `AUTO` (mood rail) | Switch to automatic mood classification (manual overrides always take precedence) |
| `EFFECTS` tray | Switch **`CINEMA`** / **`GAMER`** / **`CARTOON`**, toggle **`AMBIENCE`**, toggle **`REACTIVE`** |
| `TYPE` tray | Scale, tracking, variable weight, italic, `SYNE` override, Floating opacity, lock overlay |

---

## Architecture

```text
src/
├── shared/
│   ├── types/          Pure TS contracts (mood, typography, track, lyrics, spotify, state, ipc)
│   ├── constants/      Canonical mood registry, frozen IPC allowlist, media scheme, defaults
│   ├── mood/           Offline lexical sentiment scorer, audio+lyric fusion, emphasis classifier
│   ├── lyrics/         Pure LRC/plain-text parser & binary-search sync engine
│   └── validation/     Zero-dependency runtime validators for every IPC payload
├── main/
│   ├── index.ts        Lifecycle, single-instance lock, protocol scheme, global shortcut
│   ├── audio/          Allowlisted `moodly-media://` Range server & sibling `.lrc` discovery
│   ├── system-media/   Windows SMTC WinRT worker (zero-setup Spotify Free support)
│   ├── spotify/        OAuth PKCE flow, token refresh, main-process artwork proxy
│   ├── security/       CSP/URL guards, IPC sender validation, DPAPI token vault, loopback gate
│   ├── persistence/    `node:sqlite` DatabaseSync wrapper, migrations & repositories
│   ├── lyrics/         File/text ingestion, LRCLIB provider (30d TTL), auto-lyrics service
│   ├── state/          Authoritative SharedStateStore mirrored to all windows
│   ├── windows/        Hardened BrowserWindow builders & multi-mode WindowManager
│   └── ipc/            Strictly validated ipcMain handlers
├── preload/
│   └── index.ts        Frozen, minimal `window.moodly` contextBridge API (CJS)
└── renderer/src/
    ├── store/          Zustand store synced with main-process state & audio telemetry
    ├── mood/           Manual-priority resolver & `useAutoMoodEngine` hook
    ├── typography/     Dynamic font axis / tracking / scale engine
    ├── lyrics/         `useSyncedLyrics` rAF hook anchored to main-process playback
    ├── integrations/   `LocalMusicAdapter` (Web Audio DSP) & opt-in `useSystemAudioBeatListener`
    ├── animation/      GSAP kinetic typography choreography (6 mood personalities)
    ├── components/     `StageAtmosphere`, `MoodAmbienceCanvas`, Audio/Spotify/Lyrics trays
    └── modes/          player/, floating/, wallpaper/ (`MoodShaderCanvas` Three.js GLSL)
```

For full design decisions and stage history, see [docs/architecture.md](docs/architecture.md).

---

## Security & Privacy

- **Hardened Electron windows:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, `webviewTag: false`, CJS preload.
- **Strict production CSP:** `script-src 'self'`, `font-src 'self'`, `img-src 'self' data:`, `media-src 'self' moodly-media:`, `connect-src 'none'`. All external API calls (Spotify, LRCLIB) happen strictly in the main process.
- **Zero raw path or token leaks:** Local file paths stay inside the main-process media registry; Spotify tokens are encrypted with OS **DPAPI** (`safeStorage`) and never exposed to the renderer.
- **Scoped opt-in loopback:** Windows system audio capture (`REACTIVE`) starts **OFF** on every launch, uses a one-shot 10-second arm from a validated IPC handler, strictly enforces **`audio: true, video: false`** (zero screen/video/mic access), and never routes audio to speakers.

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) for setup, guidelines, and the `npm run verify` quality gate.

## License

- **Source code:** [MIT License](LICENSE) © 2026 Sayanthp2024
- **Bundled fonts:** SIL Open Font License 1.1 — full license texts in [`resources/THIRD_PARTY_FONT_LICENSES.txt`](resources/THIRD_PARTY_FONT_LICENSES.txt)
- **Runtime lyrics provider:** Public [LRCLIB](https://lrclib.net) API (attributed in-app as `LRCLIB (lrclib.net)`)
