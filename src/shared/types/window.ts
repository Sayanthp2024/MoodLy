export const PRESENTATION_MODES = ['player', 'floating', 'wallpaper'] as const

export type PresentationMode = (typeof PRESENTATION_MODES)[number]

export interface FloatingOverlayConfig {
  readonly visible: boolean
  /** Overall overlay text opacity [0.25, 1]. */
  readonly opacity: number
  /** When true, pointer events pass through the transparent overlay to windows beneath. */
  readonly clickThrough: boolean
  /** Always-on-top level toggle. */
  readonly alwaysOnTop: boolean
  /** Scale multiplier for floating overlay typography [0.7, 1.5]. */
  readonly scale: number
}

export interface WindowStatusSnapshot {
  readonly playerOpen: boolean
  readonly playerMaximized: boolean
  readonly floatingOpen: boolean
  readonly wallpaperOpen: boolean
}
