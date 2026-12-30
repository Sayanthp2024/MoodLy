import type { MoodId, MoodProfile } from '../types/mood'
import type { ExperimentalFontSpec, TypographyOverrides } from '../types/typography'
import type { FloatingOverlayConfig } from '../types/window'

export const EXPERIMENTAL_FONT: ExperimentalFontSpec = Object.freeze({
  family: 'Syne Variable',
  cssFamily: "'Syne Variable', Georgia, serif",
  license: 'SIL OFL 1.1',
  packageName: '@fontsource-variable/syne',
  weightRange: [400, 800] as const,
  defaultWeight: 700
})

export const DEFAULT_TYPOGRAPHY_OVERRIDES: TypographyOverrides = Object.freeze({
  weight: null,
  trackingOffsetEm: 0,
  scale: 1,
  useExperimentalFace: false,
  italic: false,
  ambienceEnabled: true,
  ambienceIntensity: 0.78,
  visualEffect: 'cinema'
})

export const DEFAULT_FLOATING_CONFIG: FloatingOverlayConfig = Object.freeze({
  visible: false,
  opacity: 0.92,
  clickThrough: false,
  alwaysOnTop: true,
  scale: 1
})

export const DEFAULT_MOOD_ID: MoodId = 'romantic'

/**
 * Six canonical moods with licensed bundled OFL typefaces, film-grade matte palettes,
 * and motion personality parameters (Stage 1 drives CSS transitions; Stage 5 connects GSAP).
 */
export const MOOD_PROFILES: Readonly<Record<MoodId, MoodProfile>> = Object.freeze({
  romantic: {
    id: 'romantic',
    index: '01',
    label: 'Romantic',
    descriptor: 'High-contrast serif intimacy',
    font: {
      family: 'Bodoni Moda Variable',
      cssFamily: "'Bodoni Moda Variable', Georgia, serif",
      license: 'SIL OFL 1.1',
      packageName: '@fontsource-variable/bodoni-moda',
      supportsVariableWeight: true,
      weightRange: [400, 900],
      defaultWeight: 500,
      supportsOpticalSize: true,
      defaultOpticalSize: 72,
      supportsItalic: true,
      defaultItalic: false,
      defaultTrackingEm: -0.025,
      defaultLineHeight: 0.96,
      uppercaseByDefault: false
    },
    palette: {
      background: '#090708',
      surface: '#120C0F',
      ink: '#F4EAE6',
      mutedInk: '#A38B8E',
      accent: '#C94B5E',
      atmosphereCore: 'rgba(155, 38, 56, 0.24)',
      atmosphereEdge: 'rgba(18, 8, 12, 0)'
    },
    motion: {
      name: 'Velvet Drift',
      tempoFeeling: 'slow',
      enterDurationMs: 900,
      exitDurationMs: 650,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      emphasisScaleDelta: 0.04
    },
    specimen: {
      leadLine: 'Stay inside the hush',
      echoLine: 'until the room forgets the clock',
      caption: 'TYPOGRAPHY SPECIMEN · BODONI MODA VARIABLE · OPENS IN STAGE 02 LRC SYNC'
    }
  },
  melancholic: {
    id: 'melancholic',
    index: '02',
    label: 'Melancholic',
    descriptor: 'Tall austere nocturnal serif',
    font: {
      family: 'Instrument Serif',
      cssFamily: "'Instrument Serif', Georgia, serif",
      license: 'SIL OFL 1.1',
      packageName: '@fontsource/instrument-serif',
      supportsVariableWeight: false,
      weightRange: [400, 400],
      defaultWeight: 400,
      supportsOpticalSize: false,
      supportsItalic: true,
      defaultItalic: true,
      defaultTrackingEm: 0.005,
      defaultLineHeight: 1.0,
      uppercaseByDefault: false
    },
    palette: {
      background: '#07090D',
      surface: '#0E131B',
      ink: '#E2E9F2',
      mutedInk: '#7E8FA3',
      accent: '#6E93B5',
      atmosphereCore: 'rgba(72, 108, 145, 0.20)',
      atmosphereEdge: 'rgba(7, 9, 13, 0)'
    },
    motion: {
      name: 'Still Water',
      tempoFeeling: 'measured',
      enterDurationMs: 1100,
      exitDurationMs: 850,
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      emphasisScaleDelta: 0.025
    },
    specimen: {
      leadLine: 'Rain across the pane',
      echoLine: 'keeps every name we stopped saying',
      caption: 'TYPOGRAPHY SPECIMEN · INSTRUMENT SERIF · OPENS IN STAGE 02 LRC SYNC'
    }
  },
  energetic: {
    id: 'energetic',
    index: '03',
    label: 'Energetic',
    descriptor: 'Compressed kinetic grotesque',
    font: {
      family: 'Anton',
      cssFamily: "'Anton', Impact, sans-serif",
      license: 'SIL OFL 1.1',
      packageName: '@fontsource/anton',
      supportsVariableWeight: false,
      weightRange: [400, 400],
      defaultWeight: 400,
      supportsOpticalSize: false,
      supportsItalic: false,
      defaultItalic: false,
      defaultTrackingEm: 0.015,
      defaultLineHeight: 1.02,
      uppercaseByDefault: true
    },
    palette: {
      background: '#0A0806',
      surface: '#16100B',
      ink: '#F6F0E6',
      mutedInk: '#A8907C',
      accent: '#F05A28',
      atmosphereCore: 'rgba(240, 90, 40, 0.22)',
      atmosphereEdge: 'rgba(10, 8, 6, 0)'
    },
    motion: {
      name: 'Cut To Beat',
      tempoFeeling: 'driven',
      enterDurationMs: 360,
      exitDurationMs: 260,
      easing: 'cubic-bezier(0.19, 1, 0.22, 1)',
      emphasisScaleDelta: 0.09
    },
    specimen: {
      leadLine: 'Turn the static loud',
      echoLine: 'hit the floor before the measure breaks',
      caption: 'TYPOGRAPHY SPECIMEN · ANTON · OPENS IN STAGE 02 LRC SYNC'
    }
  },
  happy: {
    id: 'happy',
    index: '04',
    label: 'Happy',
    descriptor: 'Broad sunlit heavy display',
    font: {
      family: 'Archivo Black',
      cssFamily: "'Archivo Black', sans-serif",
      license: 'SIL OFL 1.1',
      packageName: '@fontsource/archivo-black',
      supportsVariableWeight: false,
      weightRange: [400, 400],
      defaultWeight: 400,
      supportsOpticalSize: false,
      supportsItalic: false,
      defaultItalic: false,
      defaultTrackingEm: -0.02,
      defaultLineHeight: 0.95,
      uppercaseByDefault: false
    },
    palette: {
      background: '#0D0B06',
      surface: '#19140B',
      ink: '#FAF3DF',
      mutedInk: '#B3A27A',
      accent: '#E8B93C',
      atmosphereCore: 'rgba(232, 185, 60, 0.19)',
      atmosphereEdge: 'rgba(13, 11, 6, 0)'
    },
    motion: {
      name: 'Solar Bounce',
      tempoFeeling: 'buoyant',
      enterDurationMs: 520,
      exitDurationMs: 380,
      easing: 'cubic-bezier(0.25, 1.1, 0.5, 1)',
      emphasisScaleDelta: 0.065
    },
    specimen: {
      leadLine: 'Gold on every roof',
      echoLine: 'we took the long way back on purpose',
      caption: 'TYPOGRAPHY SPECIMEN · ARCHIVO BLACK · OPENS IN STAGE 02 LRC SYNC'
    }
  },
  dreamy: {
    id: 'dreamy',
    index: '05',
    label: 'Dreamy',
    descriptor: 'Weightless luminous Garamond',
    font: {
      family: 'Cormorant Garamond Variable',
      cssFamily: "'Cormorant Garamond Variable', Georgia, serif",
      license: 'SIL OFL 1.1',
      packageName: '@fontsource-variable/cormorant-garamond',
      supportsVariableWeight: true,
      weightRange: [300, 700],
      defaultWeight: 300,
      supportsOpticalSize: false,
      supportsItalic: true,
      defaultItalic: true,
      defaultTrackingEm: 0.02,
      defaultLineHeight: 1.02,
      uppercaseByDefault: false
    },
    palette: {
      background: '#07070F',
      surface: '#101020',
      ink: '#ECEAF8',
      mutedInk: '#928EB3',
      accent: '#A19DE0',
      atmosphereCore: 'rgba(132, 128, 206, 0.21)',
      atmosphereEdge: 'rgba(7, 7, 15, 0)'
    },
    motion: {
      name: 'Tidal Vapor',
      tempoFeeling: 'suspended',
      enterDurationMs: 1250,
      exitDurationMs: 950,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      emphasisScaleDelta: 0.035
    },
    specimen: {
      leadLine: 'Halfway into light',
      echoLine: 'every border softens into blue air',
      caption: 'TYPOGRAPHY SPECIMEN · CORMORANT GARAMOND VARIABLE · OPENS IN STAGE 02 LRC SYNC'
    }
  },
  intense: {
    id: 'intense',
    index: '06',
    label: 'Intense',
    descriptor: 'Monolithic high-tension impact',
    font: {
      family: 'Anton',
      cssFamily: "'Anton', Impact, sans-serif",
      license: 'SIL OFL 1.1',
      packageName: '@fontsource/anton',
      supportsVariableWeight: false,
      weightRange: [400, 400],
      defaultWeight: 400,
      supportsOpticalSize: false,
      supportsItalic: false,
      defaultItalic: false,
      defaultTrackingEm: -0.015,
      defaultLineHeight: 1.0,
      uppercaseByDefault: true
    },
    palette: {
      background: '#050505',
      surface: '#11090A',
      ink: '#F5EFEF',
      mutedInk: '#9E7E80',
      accent: '#E02430',
      atmosphereCore: 'rgba(205, 22, 34, 0.26)',
      atmosphereEdge: 'rgba(5, 5, 5, 0)'
    },
    motion: {
      name: 'Shutter Strike',
      tempoFeeling: 'volatile',
      enterDurationMs: 280,
      exitDurationMs: 200,
      easing: 'cubic-bezier(0.08, 0.96, 0.18, 1)',
      emphasisScaleDelta: 0.11
    },
    specimen: {
      leadLine: 'Hold the ember still',
      echoLine: 'nothing quiet survives the final chord',
      caption: 'TYPOGRAPHY SPECIMEN · ANTON · OPENS IN STAGE 02 LRC SYNC'
    }
  }
})

export const MOOD_LIST: readonly MoodProfile[] = Object.freeze([
  MOOD_PROFILES.romantic,
  MOOD_PROFILES.melancholic,
  MOOD_PROFILES.energetic,
  MOOD_PROFILES.happy,
  MOOD_PROFILES.dreamy,
  MOOD_PROFILES.intense
])
