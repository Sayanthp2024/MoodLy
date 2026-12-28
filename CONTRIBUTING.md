# Contributing to MOODLY

Thank you for your interest in contributing to **MOODLY**!

## Development Setup

### Prerequisites
- **Windows 10/11** (Windows Media Session / SMTC and WASAPI loopback audio require Windows; local playback, LRC preview, mood engine, and shaders run in Electron on other desktop platforms as well)
- **Node.js 22+** and **npm 10+**

### Install & Run
```bash
git clone https://github.com/Sayanthp2024/MoodLy.git
cd MoodLy
npm install
npm run dev
```

> If your terminal inherits `ELECTRON_RUN_AS_NODE=1`, clear it before launching Electron:
> ```powershell
> Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
> ```

### Quality Gate

Before opening a pull request, please make sure the full verification script passes:

```bash
npm run verify
```

This runs:
1. `npm run typecheck:node` — TypeScript check for main, preload, shared, and tests
2. `npm run typecheck:web` — TypeScript check for the renderer
3. `npm run test` — Vitest unit test suite
4. `npm run build` — Production `electron-vite` bundle

## Architecture & Security Guidelines

Please preserve MOODLY's core design and security boundaries in all PRs:

- **Hardened Electron renderer:** Keep `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, and `connect-src 'none'` in production CSP.
- **No direct Node access or token leaks:** Route all filesystem, SQLite, OS media, OAuth, and external network calls strictly through the main process with validated IPC schemas (`src/shared/validation/ipc-schemas.ts`).
- **No Spotify lyrics scraping:** Never scrape Spotify's internal lyrics API. Use authorized providers (such as LRCLIB) or user-imported `.lrc`/plain-text files.
- **Zero default UI fonts for lyrics:** Keep primary lyric typography bound to the bundled SIL OFL 1.1 display faces (`Anton`, `Bodoni Moda Variable`, `Instrument Serif`, `Syne Variable`, `Cormorant Garamond Variable`, `Archivo Black`).
- **Editorial aesthetic:** Favor clean typography, hairline chrome, and mood-driven lighting over generic sidebars, card grids, or heavy glassmorphism.
- **Manual mood priority:** Manual user mood overrides must always supersede automatic mood detection.

## Submitting Changes

1. Fork the repository and create a feature branch from `main`.
2. Keep changes focused and add/update unit tests in `tests/` for new logic.
3. Update `docs/architecture.md` when introducing new services or IPC channels.
4. Run `npm run verify` and confirm everything passes with zero errors.
5. Open a pull request describing what changed, why, and include screenshots for visual changes.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE). Bundled fonts remain licensed under their respective SIL Open Font License 1.1 terms (`resources/THIRD_PARTY_FONT_LICENSES.txt`).
