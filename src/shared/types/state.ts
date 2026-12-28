import type { LyricsDocument } from './lyrics'
import type { EffectiveMoodState } from './mood'
import type { PlaybackState } from './track'
import type { TypographyOverrides } from './typography'
import type { FloatingOverlayConfig, WindowStatusSnapshot } from './window'

/**
 * Authoritative state mirrored across Player, Floating, and Wallpaper windows
 * via the Electron main process.
 */
export interface SharedAppState {
  readonly revision: number
  readonly stage: 'stage-5-motion'
  readonly mood: EffectiveMoodState
  readonly typography: TypographyOverrides
  readonly floating: FloatingOverlayConfig
  readonly playback: PlaybackState
  readonly lyrics: LyricsDocument | null
  readonly persistenceReady: boolean
  readonly systemAudioBeatSync: boolean
  readonly windows: WindowStatusSnapshot
}

export interface AppRuntimeInfo {
  readonly appName: string
  readonly version: string
  readonly electronVersion: string
  readonly chromeVersion: string
  readonly nodeVersion: string
  readonly platform: string
  readonly arch: string
  readonly unlockShortcut: string
}
