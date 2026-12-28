# MOODLY — Architecture Decisions (Stages 1–3)

This document records the architectural decisions, security boundaries, and explicit stage boundaries across **Stage 1 (Foundation & Application Shell)**, **Stage 2 (SQLite Persistence & Lyrics Engine)**, and **Stage 3 (Local Music Adapter)**.

## 1. Environment Baseline

- **OS:** Windows 11 (Build 26100, PowerShell 5.1)
- **Host Node.js:** `v22.17.1` / **npm:** `10.9.2`
- **Electron Runtime (verified):** Electron `45.8.2`, Chromium `156.0.8078.159`, embedded Node `24.24.0` (`win32` / `x64`, SQLite `3.54.1`)
- **Tooling notes:**
  - `python.exe` is inaccessible via its Windows alias. Built-in `node:sqlite` (`DatabaseSync`) eliminates all native addon compilation, Python, `node-gyp`, and ABI rebuild requirements.
  - Some terminals inherit `ELECTRON_RUN_AS_NODE=1`. Unset it (`Remove-Item Env:ELECTRON_RUN_AS_NODE`) before running Electron GUI commands if startup fails with `Cannot read properties of undefined (reading 'requestSingleInstanceLock')`.

## 2. Modular Architecture

```
src/
├── shared/
│   ├── types/                 Pure TS domain contracts (mood, typography, track, lyrics, window, state, ipc)
│   ├── constants/             Canonical mood registry + frozen IPC channel allowlist + media scheme
│   ├── lyrics/                Pure LRC/plain-text parser + binary-search sync engine & clock anchor math
│   └── validation/            Zero-dependency strict runtime validators for every IPC payload
├── main/
│   ├── index.ts               App lifecycle, single-instance lock, privileged scheme, SQLite bootstrap, recovery hotkey
│   ├── audio/                 `moodly-media://` Range streaming registry + sibling `.lrc` discovery + pure metadata/range utils
│   ├── security/              Pure CSP/URL guards (`csp.ts`), session hardening, sender validation
│   ├── persistence/           `node:sqlite` DatabaseSync wrapper, migrations, preferences/lyrics/mood/track repositories
│   ├── lyrics/                Secure file/text ingestion service + licensed provider interface (no scraping)
│   ├── state/                 Authoritative SharedStateStore mirrored to all open mode windows
│   ├── windows/               Hardened BrowserWindow builders & multi-mode WindowManager
│   └── ipc/                   Strictly validated ipcMain handlers (native OS file pickers for audio & lyrics)
├── preload/
│   └── index.ts               Frozen, minimal `window.moodly` API exposed via contextBridge (CJS)
└── renderer/src/
    ├── store/                 Zustand store synchronized with main-process SharedStateStore + audio telemetry
    ├── mood/                  Mood resolution enforcing manual-override precedence
    ├── typography/            Dynamic font axis / tracking / emphasis computation engine
    ├── lyrics/                `useSyncedLyrics` rAF hook driven by main-process playback anchors
    ├── integrations/
    │   └── local/             `LocalMusicAdapter` (HTMLAudioElement + Web Audio API), pure DSP extractor, controller hook
    ├── animation/             Stage 5 boundary (GSAP motion personality presets)
    ├── components/            Audio-reactive `StageAtmosphere`, `AudioTray`, `LyricsTray`
    └── modes/                 player/, floating/, wallpaper/ presentation windows
```

## 3. Local Music Streaming & Security Model (Stage 3)

- **Zero raw filesystem exposure:** The renderer never receives or passes local filesystem paths. Audio files (`MP3`, `FLAC`, `WAV`, `M4A`, `OGG`) are picked via native OS `dialog.showOpenDialog` in the main process (or reloaded by `trackId` from `tracks`).
- **Allowlisted Custom Protocol (`moodly-media://track/<token>`):**
  - Registered via `protocol.registerSchemesAsPrivileged` before `app.whenReady()` with `standard: true`, `secure: true`, `stream: true`, `corsEnabled: true`, and `bypassCSP: false`.
  - CSP explicitly allows only `media-src 'self' moodly-media:` (keeping `connect-src 'none'` in production).
  - Random 128-bit hex tokens map strictly to user-selected regular files in memory (`LocalMediaRegistry`); unknown hosts, malformed paths, or unregistered tokens return `403`/`404`.
  - Streams via Node `createReadStream` + `Readable.toWeb` with full **HTTP `Range` (`206 Partial Content`)** support for instantaneous seeking across large lossless FLAC/WAV files.
- **Web Audio API Analysis (`src/renderer/src/integrations/local/`):**
  - Only **Player Mode** mounts the single `<audio>` element and `AudioContext` (`AnalyserNode`, `fftSize = 1024`) to prevent multi-window echo.
  - Pure DSP helper (`audio-features.ts`) extracts normalized `energy`, spectral centroid `brightness`, `transientStrength`, acoustic `valence` proxy, and adaptive onset `bpm` estimate.
  - Throttled (~12 Hz) `AudioFeatureSnapshot` telemetry publishes via a validated one-way IPC channel (`moodly:audio:publish-features`) strictly while playing; main broadcasts to auxiliary windows (`floating`, `wallpaper`) without incrementing `SharedAppState.revision`.
- **Automatic Sibling `.lrc` Discovery:** When opening an audio file, the main process checks only the same directory for `<basename>.lrc` (regular file, `<= 512 KiB`). If present, it parses, caches linked to the track's deterministic `local:<hash>` ID, and loads it immediately alongside the audio.
- **Metadata note:** Stage 3 extracts `Artist - Title` cleanly from filenames and persists exact decoded track durations from `<audio>` `loadedmetadata`. Embedded ID3/Vorbis/MP4 artwork/tag parsing is intentionally deferred to avoid adding a binary/parser dependency before needed.

## 4. SQLite Persistence (Stages 2–3)

Database path: `path.join(app.getPath('userData'), 'moodly.sqlite')` (WAL mode, `foreign_keys = ON`, `busy_timeout = 5000`).

- `schema_migrations`: Transactional schema versioning.
- `user_preferences`: Last selected mood, typography overrides, floating overlay opacity/scale/lock settings, and active cached lyrics ID (re-validated on load).
- `tracks`: Local track metadata and main-process-only `local_path` (omitted from renderer `LocalTrackSummary` objects).
- `lyrics_cache`: Raw content, parsed lines JSON, metadata, attribution, timing offset (`offset_ms`), and optional `expires_at_ms` TTL.
- `mood_overrides`: Per-track manual mood override table prepared for Stage 5.

## 5. Lyrics Engine, Security & Bundled Fonts

- **Lyrics (`src/shared/lyrics/`):** Variable-precision LRC timestamps, multi-timestamp expansion, metadata/offset tags, instrumental break cues, plain-text fallback, and $O(\log n)$ binary-search sync. No Spotify internal lyrics scraping.
- **Hardened Windows:** Every `BrowserWindow` uses `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, `webviewTag: false`, CJS preload, strict CSP, deny-by-default permissions, popup/navigation blocking, and IPC sender origin checks.
- **Floating Mode:** Transparent frameless always-on-top DWM overlay (`#00000000`) with click-through lock recoverable via Player Mode or global `Ctrl+Shift+M`.
- **Typography:** Six self-hosted **`OFL-1.1`** Fontsource packages (`Anton`, `Bodoni Moda Variable`, `Instrument Serif`, `Syne Variable`, `Cormorant Garamond Variable`, `Archivo Black`). `Inter`, `Poppins`, and `Roboto` are excluded.

## 6. Stage Status

- **Stage 1 (Done):** Electron + React + TypeScript + Vite + Tailwind v4 shell, hardened multi-window manager, strict IPC bridge, bundled OFL fonts, typography engine.
- **Stage 2 (Done):** `node:sqlite` persistence & migrations, LRC/plain-text parser, binary-search sync engine, native file import & paste tray, SQLite cache management, preview playback clock across all three modes.
- **Stage 3 (Done):** Local Music Adapter (`MP3`/`FLAC`/`WAV`/`M4A`/`OGG`), allowlisted `moodly-media://` Range streaming protocol, `TrackRepository`, automatic sibling `.lrc` discovery, Web Audio API feature extraction, audio-reactive atmosphere, and unified multi-window playback transport.
- **Stage 4 (Next):** Spotify Adapter (OAuth PKCE, Windows `safeStorage` token storage, metadata/artwork/playback state sync).
- **Stage 5:** Automatic Mood Engine fusion (audio + lyric sentiment with manual override priority), GSAP timeline choreography, Three.js Wallpaper Mode shaders.
- **Stage 6:** `electron-builder` Windows packaging & installer verification.
