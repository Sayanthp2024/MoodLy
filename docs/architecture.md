# MOODLY — Architecture Decisions (Stages 1–2)

This document records the architectural decisions, security boundaries, and explicit stage boundaries across **Stage 1 (Foundation & Application Shell)** and **Stage 2 (SQLite Persistence & Lyrics Engine)**.

## 1. Environment Baseline

- **OS:** Windows 11 (Build 26100, PowerShell 5.1)
- **Host Node.js:** `v22.17.1` / **npm:** `10.9.2`
- **Electron Runtime (verified):** Electron `45.8.2`, Chromium `156.0.8078.159`, embedded Node `24.24.0` (`win32` / `x64`)
- **Tooling notes:**
  - `python.exe` is currently inaccessible on this host (Windows alias). Because both Electron `45` (Node `24.24.0`) and Host Node `22.17.1` ship **built-in `node:sqlite` (`DatabaseSync`)**, MOODLY uses `node:sqlite` directly — zero Python, zero `node-gyp`, zero native ABI rebuilds, and zero extra npm dependencies.
  - Some Electron-based terminals set `ELECTRON_RUN_AS_NODE=1`. If launching Electron fails with `Cannot read properties of undefined (reading 'requestSingleInstanceLock')`, unset `ELECTRON_RUN_AS_NODE` before running `npm run dev` or `npm run preview`.

## 2. Modular Architecture

```
src/
├── shared/
│   ├── types/                 Pure TS domain contracts (mood, typography, track, lyrics, window, state, ipc)
│   ├── constants/             Canonical mood registry + frozen IPC channel allowlist
│   ├── lyrics/                Pure LRC/plain-text parser + binary-search sync engine & clock anchor math
│   └── validation/            Zero-dependency strict runtime validators for every IPC payload
├── main/
│   ├── index.ts               App lifecycle, single-instance lock, SQLite bootstrap, global recovery shortcut
│   ├── security/              Pure CSP/URL guards (`csp.ts`), session hardening, sender validation
│   ├── persistence/           `node:sqlite` DatabaseSync wrapper, versioned migrations, typed repositories
│   ├── lyrics/                Secure file/text ingestion service + licensed provider interface (no scraping)
│   ├── state/                 Authoritative SharedStateStore mirrored to all open mode windows
│   ├── windows/               Hardened BrowserWindow builders & multi-mode WindowManager
│   └── ipc/                   Strictly validated ipcMain handlers (native OS file picker for local imports)
├── preload/
│   └── index.ts               Frozen, minimal `window.moodly` API exposed via contextBridge (CJS)
└── renderer/src/
    ├── store/                 Zustand store synchronized with main-process SharedStateStore
    ├── mood/                  Mood resolution enforcing manual-override precedence
    ├── typography/            Dynamic font axis / tracking / emphasis computation engine
    ├── lyrics/                `useSyncedLyrics` rAF hook driven by main-process playback anchors
    ├── integrations/          Stage 3–4 boundary (Local Audio & Spotify PKCE adapters)
    ├── animation/             Stage 5 boundary (GSAP motion personality presets)
    ├── components/            `StageAtmosphere` + editorial `LyricsTray`
    └── modes/                 player/, floating/, wallpaper/ presentation windows
```

## 3. SQLite Schema & Persistence (Stage 2)

Database path: `path.join(app.getPath('userData'), 'moodly.sqlite')` (WAL mode, `foreign_keys = ON`, `busy_timeout = 5000`).

Versioned tables managed in `src/main/persistence/schema.ts`:
- `schema_migrations`: Tracks applied schema versions transactionally.
- `user_preferences`: Persists last selected mood, typography overrides, floating overlay opacity/scale/lock settings (never auto-forcing `visible: true` on launch), and active cached lyrics track ID. Loaded rows are re-validated before hydrating state.
- `tracks`: Unified track metadata table prepared for Stages 3–4.
- `lyrics_cache`: Stores raw content, parsed lines JSON, metadata, attribution, timing offset (`offset_ms`), and optional `expires_at_ms` TTL. Expired licensed-provider entries are purged automatically; user-imported files remain cached until deleted.
- `mood_overrides`: Per-track manual mood override table prepared for Stages 3–5.

All SQL uses parameterized prepared statements exclusively.

## 4. Lyrics Engine & Synchronization Architecture

- **Parser (`src/shared/lyrics/lrc-parser.ts`):**
  - Supports variable-precision timestamps (`[mm:ss.x]`, `[mm:ss.xx]`, `[mm:ss.xxx]`, minutes > 99).
  - Expands multi-timestamp chorus lines chronologically, strips UTF-8 BOM, handles CRLF/LF.
  - Preserves metadata (`[ti:]`, `[ar:]`, `[al:]`, `[by:]`, `[offset:]`, `[length:]`) and empty-text instrumental break cues.
  - Automatically falls back to unsynchronized plain text (`format: 'plain'`) when no timestamps exist.
- **Sync Controller (`src/shared/lyrics/sync-engine.ts` + `useSyncedLyrics.ts`):**
  - Main process stores a lightweight monotonic anchor (`status`, `positionMs`, `durationMs`, `updatedAtMs`).
  - Each open presentation window (`Player`, `Floating`, `Wallpaper`) derives 60fps position locally via `requestAnimationFrame` while playing and stops rAF immediately when paused/idle — zero 60fps IPC spam, lockstep sync across all three modes.
  - Binary search ($O(\log n)$) handles forward/backward seeking, intro, instrumental breaks, outro, and per-track `offsetMs`.
- **Stage 2 Preview Clock:** Until Local Audio (Stage 3) and Spotify (Stage 4) adapters are connected, imported LRC files can be auditioned honestly using the labeled **LRC Preview Clock** (`PLAY`/`PAUSE`/`RESET`/seek/`OFFSET` ±250ms/`Space` shortcut).
- **Security & Licensing Policy:**
  - Local `.lrc`/`.txt` imports open a native OS file picker in the main process (`dialog.showOpenDialog`); the renderer never passes arbitrary filesystem paths.
  - Inputs are capped at `512 KiB`.
  - `src/main/lyrics/provider.ts` defines a `LyricsProviderAdapter` requiring explicit attribution and cache TTL declarations. MOODLY never scrapes Spotify's internal lyrics interface.

## 5. Electron Security & Bundled Fonts

- Every `BrowserWindow` runs with `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, `webviewTag: false`, CJS preload, strict CSP (`script-src 'self'`, `font-src 'self'`, `connect-src 'none'` in prod), deny-by-default permissions, popup/navigation blocking, and IPC sender origin checks.
- Floating Mode uses transparent frameless always-on-top DWM rendering (`#00000000`) with click-through lock recoverable via Player Mode or global `Ctrl+Shift+M`.
- All six typefaces are self-hosted **`OFL-1.1`** Fontsource packages (`Anton`, `Bodoni Moda Variable`, `Instrument Serif`, `Syne Variable`, `Cormorant Garamond Variable`, `Archivo Black`). Default UI fonts (`Inter`, `Poppins`, `Roboto`) are excluded.

## 6. Stage Status

- **Stage 1 (Done):** Electron + React + TypeScript + Vite + Tailwind v4 shell, hardened multi-window manager, strict IPC bridge, bundled OFL fonts, typography engine.
- **Stage 2 (Done):** `node:sqlite` persistence & migrations, LRC/plain-text parser, binary-search sync engine, native file import & paste tray, SQLite cache management, preview playback clock synced across all three modes, preference persistence across restarts.
- **Stage 3 (Next):** Local Music Adapter (`MP3`/`FLAC`/`WAV`/`M4A`/`OGG` playback, Web Audio API feature extraction, automatic external `.lrc` discovery/loading).
- **Stage 4:** Spotify Adapter (OAuth PKCE, Windows `safeStorage` token storage, metadata/artwork/playback state sync).
- **Stage 5:** Automatic Mood Engine fusion (audio + lyric sentiment with manual override priority), GSAP timeline choreography, Three.js Wallpaper Mode shaders.
- **Stage 6:** `electron-builder` Windows packaging & installer verification.
