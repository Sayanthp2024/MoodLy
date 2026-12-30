# MOODLY — Architecture Decisions (Stages 1–6)

This document records the architectural decisions, security boundaries, and stage progress across **Stage 1 (Shell)** through **Stage 6 (Windows Packaging)**.

## 1. Environment Baseline

- **OS:** Windows 11 (Build 26100, PowerShell 5.1)
- **Host Node.js:** `v22.17.1` / **npm:** `10.9.2`
- **Electron Runtime (verified):** Electron `45.8.2`, Chromium `156.0.8078.159`, embedded Node `24.24.0` (`win32` / `x64`, SQLite `3.54.1`)
- **Tooling notes:**
  - `python.exe` is inaccessible via its Windows alias; built-in `node:sqlite` eliminates native addon compilation.
  - Clear `ELECTRON_RUN_AS_NODE` if a terminal inherits it before running Electron GUI commands.

## 2. Modular Architecture

```
src/
├── shared/
│   ├── types/                 Pure TS contracts (mood, typography, track, lyrics, spotify, window, state, ipc)
│   ├── constants/             Canonical mood registry, frozen IPC allowlist, media scheme, Spotify defaults
│   ├── mood/                  Offline lexical sentiment scorer, audio+lyric fusion, lyrical emphasis classifier
│   ├── lyrics/                Pure LRC/plain-text parser + binary-search sync engine & monotonic anchor math
│   └── validation/            Zero-dependency strict runtime validators for every IPC payload
├── main/
│   ├── index.ts               Lifecycle, single-instance lock, privileged scheme, SQLite/Spotify/SMTC bootstrap, hotkey
│   ├── audio/                 `moodly-media://` Range streaming registry + sibling `.lrc` discovery + pure utils
│   ├── system-media/          Zero-setup Windows SMTC WinRT worker (`WindowsMediaSessionService`) + pure parsers
│   ├── spotify/               PKCE/payload helpers + main-process `SpotifyService` (OAuth, refresh, artwork proxy)
│   ├── security/              CSP/URL guards, sender validation, DPAPI `SpotifyTokenVault` (`safeStorage`)
│   ├── persistence/           `node:sqlite` DatabaseSync wrapper, migrations, preferences/lyrics/mood/track repos
│   ├── lyrics/                Secure file/text ingestion, `LrcLibLyricsProvider` (public REST API, 30d TTL), `AutoLyricsService`
│   ├── state/                 Authoritative SharedStateStore mirrored to all open mode windows
│   ├── windows/               Hardened BrowserWindow builders & multi-mode WindowManager
│   └── ipc/                   Strictly validated ipcMain handlers
├── preload/
│   └── index.ts               Frozen, minimal `window.moodly` API exposed via contextBridge (CJS)
└── renderer/src/
    ├── store/                 Zustand store synchronized with main-process state + audio/Spotify telemetry
    ├── mood/                  Manual-priority resolver + `useAutoMoodEngine` fused classifier hook
    ├── typography/            Dynamic font axis / tracking / emphasis computation engine
    ├── lyrics/                `useSyncedLyrics` rAF hook driven by main-process playback anchors
    ├── integrations/local/    `LocalMusicAdapter` (HTMLAudioElement + post-analyzer GainNode + Web Audio DSP)
    ├── animation/             GSAP kinetic typography choreography engine (6 distinct mood personalities)
    ├── components/            Audio-reactive `StageAtmosphere`, `MoodAmbienceCanvas`, `AudioTray`, `SpotifyTray`, `LyricsTray`
    └── modes/                 player/, floating/, wallpaper/ (`MoodShaderCanvas` Three.js GLSL backdrop)
```

## 3. Stage 5 — Mood Engine, GSAP Choreography & Three.js Shaders

- **Mood Engine (`src/shared/mood/` + `useAutoMoodEngine.ts`):**
  - Combines deterministic offline lexical lyric sentiment (`sentiment.ts`, zero API keys or external network calls) with real-time Web Audio acoustic features (`fusion.ts`: `0.55` lyrics + `0.45` audio when both present).
  - Manual mood overrides always take priority over automatic classification and persist both globally (`user_preferences`) and per-track (`mood_overrides`).
  - Clicking **`AUTO`** in the mood rail sets `manualOverride = null`, activating live fused classification across Player, Floating, and Wallpaper windows simultaneously.
- **Lyrical Emphasis (`emphasis.ts`):** Classifies each active cue as `whisper`, `steady`, `accent`, or `climax` from punctuation, casing, phrase brevity, and acoustic energy — driving dynamic typography scale, tracking, opacity, and animation intensity.
- **GSAP Choreography (`src/renderer/src/animation/gsap-choreography.ts`):**
  - Six bespoke entrance personalities (`romantic` Velvet Drift, `melancholic` Still Water, `energetic` Cut To Beat, `happy` Solar Bounce, `dreamy` Tidal Vapor, `intense` Shutter Strike using `clipPath` reveal).
  - Uses `gsap.context()` cleanup on every cue change and respects `prefers-reduced-motion`.
- **Three.js Wallpaper Shaders (`src/renderer/src/modes/wallpaper/MoodShaderCanvas.tsx`):**
  - Single fullscreen quad running a custom GLSL domain-warped FBM pigment shader with integrated film grain and optical vignette.
  - Smoothly lerps mood palette colors and reacts to live `energy`, `brightness`, and `transientStrength`.
  - Caps DPR at `1.75`, disposes geometry/material/renderer cleanly on unmount, and falls back to `StageAtmosphere` if WebGL is unavailable or context is lost.

## 4. Security & Typography Summary

- **Strict Electron hardening:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, `webviewTag: false`, CJS preload, production CSP (`script-src 'self'`, `font-src 'self'`, `img-src 'self' data:`, `media-src 'self' moodly-media:`, `connect-src 'none'`), zero raw path/token exposure to renderer, DPAPI `safeStorage` token vault, explicit `127.0.0.1` loopback PKCE, and global `Ctrl+Shift+M` click-through lock recovery.
- **Bundled OFL-1.1 typefaces:** `Anton`, `Bodoni Moda Variable`, `Instrument Serif`, `Syne Variable`, `Cormorant Garamond Variable`, `Archivo Black` (no `Inter`, `Poppins`, or `Roboto`).

## 5. Stage Status

- **Stage 1 (Done):** Electron + React + TypeScript + Vite + Tailwind v4 shell, hardened multi-window manager, strict IPC bridge, bundled OFL fonts, typography engine.
- **Stage 2 (Done):** `node:sqlite` persistence & migrations, LRC/plain-text parser, binary-search sync engine, import & cache tray, preview clock.
- **Stage 3 (Done):** Local Music Adapter (`MP3`/`FLAC`/`WAV`/`M4A`/`OGG`), `moodly-media://` Range streaming, sibling `.lrc` discovery, Web Audio DSP with post-analyzer `GainNode`, `backgroundThrottling: false` on Player.
- **Stage 4 (Done):** Spotify OAuth PKCE adapter (`127.0.0.1` loopback), DPAPI `safeStorage` vault, main-process artwork proxy, playback sync, `SpotifyTray`.
- **Stage 4b (Done):** Zero-setup **Windows Media Session (SMTC)** companion adapter via official WinRT `GlobalSystemMediaTransportControls` (persistent hidden PowerShell worker with static script, zero scraping, instant Spotify Free detection, thumbnails as bounded `data:` URIs, OS play/pause/seek, deterministic `smtc:<hash>` IDs for caching lyrics & mood overrides).
- **Stage 4c (Done):** Automatic runtime lyrics fetching via **LRCLIB** (`src/main/lyrics/lrclib-provider.ts` + `auto-lyrics-service.ts`): main-process only (renderer keeps `connect-src 'none'`), proper `User-Agent`, exact + cleaned-title/strict-duration fallback matching, `LRCLIB (lrclib.net)` attribution, 30-day SQLite TTL cache, 10-minute negative cache, stale-track race guard, and `AUTO-FETCH ON/OFF` + manual `FETCH` controls. Never scrapes Spotify's internal lyrics.
- **Stage 5 (Done):** Fused automatic Mood Engine (audio + lexical lyric sentiment with manual override priority), `AUTO` rail mode, per-track override persistence, GSAP kinetic choreography, Three.js Wallpaper Mode GLSL shaders, dedicated **`EFFECTS`** tray (`CINEMA`, **`GAMER`** neon grid/RGB/HUD diamonds, **`CARTOON`** speed lines/halftone/cel-shaded starbursts), `AMBIENCE` toggle, and opt-in audio-only Windows WASAPI loopback **`BEATS`** sync.
- **Stage 6 (Done):** `electron-builder` Windows x64 (`MOODLY-Setup-0.2.0-x64.exe`, `MOODLY-Portable-0.2.0-x64.exe`) and Linux x64 (`MOODLY-0.2.0-linux-x86_64.AppImage`, `MOODLY-0.2.0-linux-amd64.deb`) packaging (`electron-builder.yml`, procedural multi-resolution `build/icon.ico` + `build/icon.png`, bundled `resources/THIRD_PARTY_FONT_LICENSES.txt`, ASAR archive), plus `.github/workflows/release.yml` CI matrix (`windows-latest` + `ubuntu-latest`) with a dedicated `release` job that publishes all assets atomically.
- **Linux Port & Ambience v2 (Done):** `LinuxMprisMediaSessionService` (`playerctl` D-Bus adapter behind `SystemMediaSessionAdapter` sharing `smtc:<hash>` track IDs and bounded main-process artwork fetching), `--enable-transparent-visuals` on Linux X11, safe Wayland `setAlwaysOnTop`/`setIgnoreMouseEvents` handling, platform-neutral `safeStorage` keyring copy, default Electron `deb` dependencies with `recommends: [playerctl]`, offscreen-cached multi-layer ambience v2 with `ambienceIntensity` control, clean glowing embers in `intense`, and auto-hiding Floating/Wallpaper control strips. *(Note: live MPRIS, Wayland, and `.AppImage`/`.deb` runtime checks require a Linux host.)*
