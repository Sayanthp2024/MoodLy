import { MAX_LYRICS_TEXT_BYTES } from '../constants/ipc-channels'
import type { LyricsImportTextInput } from '../types/lyrics'
import { MOOD_IDS, type AudioFeatureSnapshot, type MoodId } from '../types/mood'
import type { SpotifyConfigInput } from '../types/spotify'
import type {
  LocalPlaybackSyncPayload,
  PlaybackControlPayload,
  PlaybackStatus
} from '../types/track'
import {
  VISUAL_EFFECT_MODES,
  type TypographyOverrides,
  type VisualEffectMode
} from '../types/typography'
import { PRESENTATION_MODES, type FloatingOverlayConfig, type PresentationMode } from '../types/window'
import type { WindowAction } from '../types/ipc'

const MOOD_SET = new Set<string>(MOOD_IDS)
const MODE_SET = new Set<string>(PRESENTATION_MODES)
const VISUAL_EFFECT_SET = new Set<string>(VISUAL_EFFECT_MODES)
const WINDOW_ACTIONS = new Set<string>(['minimize', 'toggle-maximize', 'close'])

export class IpcValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'IpcValidationError'
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function assertAllowedKeys(
  obj: Record<string, unknown>,
  allowed: readonly string[],
  label: string
): void {
  const allowedSet = new Set(allowed)
  for (const key of Object.keys(obj)) {
    if (!allowedSet.has(key)) {
      throw new IpcValidationError(`Unexpected field "${key}" in ${label}`)
    }
  }
}

function assertFiniteNumberInRange(
  value: unknown,
  min: number,
  max: number,
  fieldName: string
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new IpcValidationError(`Field "${fieldName}" must be a finite number`)
  }
  if (value < min || value > max) {
    throw new IpcValidationError(`Field "${fieldName}" must be between ${min} and ${max}`)
  }
  return value
}

export function validateMoodId(value: unknown): MoodId {
  if (typeof value !== 'string' || !MOOD_SET.has(value)) {
    throw new IpcValidationError(`Invalid mood identifier: ${String(value)}`)
  }
  return value as MoodId
}

export function validateNullableMoodId(value: unknown): MoodId | null {
  if (value === null) {
    return null
  }
  return validateMoodId(value)
}

export function validateAutoMoodCandidatePayload(value: unknown): {
  moodId: MoodId | null
  confidence: number
} {
  if (!isPlainObject(value)) {
    throw new IpcValidationError('Auto mood candidate payload must be a plain object')
  }
  assertAllowedKeys(value, ['moodId', 'confidence'], 'AutoMoodCandidatePayload')
  return {
    moodId: validateNullableMoodId(value['moodId']),
    confidence: assertFiniteNumberInRange(value['confidence'], 0, 1, 'confidence')
  }
}

export function validatePresentationMode(value: unknown): PresentationMode {
  if (typeof value !== 'string' || !MODE_SET.has(value)) {
    throw new IpcValidationError(`Invalid presentation mode: ${String(value)}`)
  }
  return value as PresentationMode
}

export function validateWindowAction(value: unknown): WindowAction {
  if (typeof value !== 'string' || !WINDOW_ACTIONS.has(value)) {
    throw new IpcValidationError(`Invalid window action: ${String(value)}`)
  }
  return value as WindowAction
}

export function validateBoolean(value: unknown, fieldName: string): boolean {
  if (typeof value !== 'boolean') {
    throw new IpcValidationError(`Field "${fieldName}" must be a boolean`)
  }
  return value
}

export function validateTrackId(value: unknown): string {
  if (typeof value !== 'string') {
    throw new IpcValidationError('Track ID must be a string')
  }
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > 180) {
    throw new IpcValidationError('Track ID length must be between 1 and 180 characters')
  }
  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    throw new IpcValidationError('Track ID contains disallowed control characters')
  }
  return trimmed
}

export function validateTypographyPatch(value: unknown): Partial<TypographyOverrides> {
  if (!isPlainObject(value)) {
    throw new IpcValidationError('Typography patch must be a plain object')
  }
  assertAllowedKeys(
    value,
    [
      'weight',
      'trackingOffsetEm',
      'scale',
      'useExperimentalFace',
      'italic',
      'ambienceEnabled',
      'ambienceIntensity',
      'visualEffect'
    ],
    'TypographyPatch'
  )

  let weight: number | null | undefined
  let trackingOffsetEm: number | undefined
  let scale: number | undefined
  let useExperimentalFace: boolean | undefined
  let italic: boolean | undefined
  let ambienceEnabled: boolean | undefined
  let ambienceIntensity: number | undefined
  let visualEffect: VisualEffectMode | undefined

  if ('weight' in value) {
    if (value['weight'] === null) {
      weight = null
    } else {
      weight = Math.round(assertFiniteNumberInRange(value['weight'], 100, 900, 'weight'))
    }
  }
  if ('trackingOffsetEm' in value) {
    trackingOffsetEm = assertFiniteNumberInRange(
      value['trackingOffsetEm'],
      -0.08,
      0.24,
      'trackingOffsetEm'
    )
  }
  if ('scale' in value) {
    scale = assertFiniteNumberInRange(value['scale'], 0.75, 1.35, 'scale')
  }
  if ('useExperimentalFace' in value) {
    useExperimentalFace = validateBoolean(value['useExperimentalFace'], 'useExperimentalFace')
  }
  if ('italic' in value) {
    italic = validateBoolean(value['italic'], 'italic')
  }
  if ('ambienceEnabled' in value) {
    ambienceEnabled = validateBoolean(value['ambienceEnabled'], 'ambienceEnabled')
  }
  if ('ambienceIntensity' in value) {
    ambienceIntensity = assertFiniteNumberInRange(
      value['ambienceIntensity'],
      0.25,
      1,
      'ambienceIntensity'
    )
  }
  if ('visualEffect' in value) {
    const rawEffect = value['visualEffect']
    if (typeof rawEffect !== 'string' || !VISUAL_EFFECT_SET.has(rawEffect)) {
      throw new IpcValidationError(`Invalid visual effect mode: ${String(rawEffect)}`)
    }
    visualEffect = rawEffect as VisualEffectMode
  }

  return {
    ...(weight !== undefined ? { weight } : {}),
    ...(trackingOffsetEm !== undefined ? { trackingOffsetEm } : {}),
    ...(scale !== undefined ? { scale } : {}),
    ...(useExperimentalFace !== undefined ? { useExperimentalFace } : {}),
    ...(italic !== undefined ? { italic } : {}),
    ...(ambienceEnabled !== undefined ? { ambienceEnabled } : {}),
    ...(ambienceIntensity !== undefined ? { ambienceIntensity } : {}),
    ...(visualEffect !== undefined ? { visualEffect } : {})
  }
}

export function validateFloatingConfigPatch(value: unknown): Partial<FloatingOverlayConfig> {
  if (!isPlainObject(value)) {
    throw new IpcValidationError('Floating config patch must be a plain object')
  }
  assertAllowedKeys(
    value,
    ['visible', 'opacity', 'clickThrough', 'alwaysOnTop', 'scale'],
    'FloatingConfigPatch'
  )

  let visible: boolean | undefined
  let opacity: number | undefined
  let clickThrough: boolean | undefined
  let alwaysOnTop: boolean | undefined
  let scale: number | undefined

  if ('visible' in value) {
    visible = validateBoolean(value['visible'], 'visible')
  }
  if ('opacity' in value) {
    opacity = assertFiniteNumberInRange(value['opacity'], 0.25, 1, 'opacity')
  }
  if ('clickThrough' in value) {
    clickThrough = validateBoolean(value['clickThrough'], 'clickThrough')
  }
  if ('alwaysOnTop' in value) {
    alwaysOnTop = validateBoolean(value['alwaysOnTop'], 'alwaysOnTop')
  }
  if ('scale' in value) {
    scale = assertFiniteNumberInRange(value['scale'], 0.7, 1.5, 'scale')
  }

  return {
    ...(visible !== undefined ? { visible } : {}),
    ...(opacity !== undefined ? { opacity } : {}),
    ...(clickThrough !== undefined ? { clickThrough } : {}),
    ...(alwaysOnTop !== undefined ? { alwaysOnTop } : {}),
    ...(scale !== undefined ? { scale } : {})
  }
}

export function validateSetModeOpenPayload(value: unknown): {
  mode: PresentationMode
  open: boolean
} {
  if (!isPlainObject(value)) {
    throw new IpcValidationError('Mode open payload must be a plain object')
  }
  assertAllowedKeys(value, ['mode', 'open'], 'SetModeOpenPayload')
  return {
    mode: validatePresentationMode(value['mode']),
    open: validateBoolean(value['open'], 'open')
  }
}

export function validateWindowActionPayload(value: unknown): {
  mode: PresentationMode
  action: WindowAction
} {
  if (!isPlainObject(value)) {
    throw new IpcValidationError('Window action payload must be a plain object')
  }
  assertAllowedKeys(value, ['mode', 'action'], 'WindowActionPayload')
  return {
    mode: validatePresentationMode(value['mode']),
    action: validateWindowAction(value['action'])
  }
}

export function validateLyricsImportText(value: unknown): LyricsImportTextInput {
  if (!isPlainObject(value)) {
    throw new IpcValidationError('Lyrics import payload must be a plain object')
  }
  assertAllowedKeys(value, ['content', 'title', 'artist', 'source'], 'LyricsImportTextInput')

  const rawContent = value['content']
  if (typeof rawContent !== 'string') {
    throw new IpcValidationError('Field "content" must be a string')
  }
  if (rawContent.trim().length === 0) {
    throw new IpcValidationError('Lyrics content cannot be empty')
  }
  if (new TextEncoder().encode(rawContent).byteLength > MAX_LYRICS_TEXT_BYTES) {
    throw new IpcValidationError(`Lyrics content exceeds ${MAX_LYRICS_TEXT_BYTES} byte limit`)
  }

  const optionalString = (raw: unknown, field: string): string | null | undefined => {
    if (raw === undefined) {
      return undefined
    }
    if (raw === null) {
      return null
    }
    if (typeof raw !== 'string') {
      throw new IpcValidationError(`Field "${field}" must be a string or null`)
    }
    const trimmed = raw.trim()
    if (trimmed.length > 200) {
      throw new IpcValidationError(`Field "${field}" exceeds 200 character limit`)
    }
    return trimmed.length > 0 ? trimmed : null
  }

  const title = optionalString(value['title'], 'title')
  const artist = optionalString(value['artist'], 'artist')

  let source: 'imported' | 'local-file' | undefined
  if ('source' in value && value['source'] !== undefined) {
    if (value['source'] !== 'imported' && value['source'] !== 'local-file') {
      throw new IpcValidationError('Field "source" must be "imported" or "local-file"')
    }
    source = value['source']
  }

  return {
    content: rawContent,
    ...(title !== undefined ? { title } : {}),
    ...(artist !== undefined ? { artist } : {}),
    ...(source !== undefined ? { source } : {})
  }
}

export function validateLyricsOffsetPayload(value: unknown): {
  trackId: string
  offsetMs: number
} {
  if (!isPlainObject(value)) {
    throw new IpcValidationError('Lyrics offset payload must be a plain object')
  }
  assertAllowedKeys(value, ['trackId', 'offsetMs'], 'LyricsOffsetPayload')
  return {
    trackId: validateTrackId(value['trackId']),
    offsetMs: Math.round(assertFiniteNumberInRange(value['offsetMs'], -30000, 30000, 'offsetMs'))
  }
}

const PLAYBACK_STATUSES = new Set<string>(['idle', 'playing', 'paused', 'buffering'])

export function validatePlaybackControlPayload(value: unknown): PlaybackControlPayload {
  if (!isPlainObject(value)) {
    throw new IpcValidationError('Playback control payload must be a plain object')
  }
  assertAllowedKeys(value, ['action', 'positionMs', 'volume'], 'PlaybackControlPayload')

  const action = value['action']
  if (action === 'play' || action === 'pause' || action === 'reset') {
    if ('positionMs' in value && value['positionMs'] !== undefined) {
      throw new IpcValidationError(`Field "positionMs" is not allowed for action "${action}"`)
    }
    if ('volume' in value && value['volume'] !== undefined) {
      throw new IpcValidationError(`Field "volume" is not allowed for action "${action}"`)
    }
    return { action }
  }
  if (action === 'seek') {
    if ('volume' in value && value['volume'] !== undefined) {
      throw new IpcValidationError('Field "volume" is not allowed for action "seek"')
    }
    const positionMs = Math.round(
      assertFiniteNumberInRange(value['positionMs'], 0, 86_400_000, 'positionMs')
    )
    return { action: 'seek', positionMs }
  }
  if (action === 'volume') {
    if ('positionMs' in value && value['positionMs'] !== undefined) {
      throw new IpcValidationError('Field "positionMs" is not allowed for action "volume"')
    }
    const volume = assertFiniteNumberInRange(value['volume'], 0, 1, 'volume')
    return { action: 'volume', volume }
  }

  throw new IpcValidationError(`Invalid playback action: ${String(action)}`)
}

export function validateLocalPlaybackSyncPayload(value: unknown): LocalPlaybackSyncPayload {
  if (!isPlainObject(value)) {
    throw new IpcValidationError('Local playback sync payload must be a plain object')
  }
  assertAllowedKeys(
    value,
    ['trackId', 'status', 'positionMs', 'durationMs', 'volume'],
    'LocalPlaybackSyncPayload'
  )
  const rawStatus = value['status']
  if (typeof rawStatus !== 'string' || !PLAYBACK_STATUSES.has(rawStatus)) {
    throw new IpcValidationError(`Invalid playback status: ${String(rawStatus)}`)
  }
  return {
    trackId: validateTrackId(value['trackId']),
    status: rawStatus as PlaybackStatus,
    positionMs: Math.round(
      assertFiniteNumberInRange(value['positionMs'], 0, 86_400_000, 'positionMs')
    ),
    durationMs: Math.round(
      assertFiniteNumberInRange(value['durationMs'], 0, 86_400_000, 'durationMs')
    ),
    volume: assertFiniteNumberInRange(value['volume'], 0, 1, 'volume')
  }
}

export function validateLocalDurationPayload(value: unknown): {
  trackId: string
  durationMs: number
} {
  if (!isPlainObject(value)) {
    throw new IpcValidationError('Local duration payload must be a plain object')
  }
  assertAllowedKeys(value, ['trackId', 'durationMs'], 'LocalDurationPayload')
  return {
    trackId: validateTrackId(value['trackId']),
    durationMs: Math.round(
      assertFiniteNumberInRange(value['durationMs'], 0, 86_400_000, 'durationMs')
    )
  }
}

export function validateAudioFeatureSnapshot(value: unknown): AudioFeatureSnapshot {
  if (!isPlainObject(value)) {
    throw new IpcValidationError('Audio feature snapshot must be a plain object')
  }
  assertAllowedKeys(
    value,
    ['energy', 'valence', 'bpm', 'brightness', 'transientStrength', 'capturedAtMs'],
    'AudioFeatureSnapshot'
  )
  const rawBpm = value['bpm']
  let bpm: number | null = null
  if (rawBpm !== null) {
    bpm = Math.round(assertFiniteNumberInRange(rawBpm, 30, 260, 'bpm'))
  }
  return {
    energy: assertFiniteNumberInRange(value['energy'], 0, 1, 'energy'),
    valence: assertFiniteNumberInRange(value['valence'], 0, 1, 'valence'),
    bpm,
    brightness: assertFiniteNumberInRange(value['brightness'], 0, 1, 'brightness'),
    transientStrength: assertFiniteNumberInRange(
      value['transientStrength'],
      0,
      1,
      'transientStrength'
    ),
    capturedAtMs: Math.round(
      assertFiniteNumberInRange(value['capturedAtMs'], 0, Number.MAX_SAFE_INTEGER, 'capturedAtMs')
    )
  }
}

export function validateSpotifyConfigInput(value: unknown): SpotifyConfigInput {
  if (!isPlainObject(value)) {
    throw new IpcValidationError('Spotify configuration must be a plain object')
  }
  assertAllowedKeys(value, ['clientId', 'redirectPort'], 'SpotifyConfigInput')

  const rawClientId = value['clientId']
  if (typeof rawClientId !== 'string') {
    throw new IpcValidationError('Spotify Client ID must be a string')
  }
  const clientId = rawClientId.trim()
  if (clientId.length > 0 && !/^[A-Za-z0-9]{16,64}$/.test(clientId)) {
    throw new IpcValidationError('Spotify Client ID must be 16–64 alphanumeric characters')
  }

  let redirectPort: number | undefined
  if ('redirectPort' in value && value['redirectPort'] !== undefined) {
    redirectPort = Math.round(
      assertFiniteNumberInRange(value['redirectPort'], 1024, 65535, 'redirectPort')
    )
  }

  return {
    clientId,
    ...(redirectPort !== undefined ? { redirectPort } : {})
  }
}
