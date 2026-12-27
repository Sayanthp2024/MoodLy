import type { LyricLine, LyricsDocument, LyricsProviderKind } from '../types/lyrics'

const TIMESTAMP_TAG_REGEX = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g
const METADATA_TAG_REGEX = /^\[(ti|ar|al|by|offset|length|la):(.*)\]$/i

export interface ParseLyricsOptions {
  readonly trackId: string
  readonly source: LyricsProviderKind
  readonly fallbackTitle?: string | null
  readonly fallbackArtist?: string | null
  readonly fallbackDurationMs?: number | null
  readonly cachedAtMs?: number | null
  readonly expiresAtMs?: number | null
}

function stripBomAndNormalizeNewlines(raw: string): string {
  return raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
}

export function parseLrcTimestamp(
  minutesStr: string,
  secondsStr: string,
  fractionStr?: string
): number | null {
  const minutes = Number.parseInt(minutesStr, 10)
  const seconds = Number.parseInt(secondsStr, 10)
  if (!Number.isFinite(minutes) || !Number.isFinite(seconds) || minutes < 0 || seconds >= 60) {
    return null
  }

  let ms = 0
  if (fractionStr !== undefined && fractionStr.length > 0) {
    if (fractionStr.length === 1) {
      ms = Number.parseInt(fractionStr, 10) * 100
    } else if (fractionStr.length === 2) {
      ms = Number.parseInt(fractionStr, 10) * 10
    } else {
      ms = Number.parseInt(fractionStr.slice(0, 3), 10)
    }
  }

  return (minutes * 60 + seconds) * 1000 + ms
}

function parseLengthTagMs(raw: string): number | null {
  const match = /^(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?$/.exec(raw.trim())
  if (!match) {
    return null
  }
  return parseLrcTimestamp(match[1] ?? '0', match[2] ?? '0', match[3])
}

function buildEndTimes(lines: LyricLine[], durationMs: number | null): LyricLine[] {
  return lines.map((line, idx) => {
    const next = lines[idx + 1]
    let endTimeMs: number | null = null
    if (line.timeMs !== null) {
      if (next && next.timeMs !== null) {
        endTimeMs = next.timeMs
      } else if (durationMs !== null && durationMs > line.timeMs) {
        endTimeMs = durationMs
      }
    }
    return {
      ...line,
      index: idx,
      id: `${line.id}`,
      endTimeMs
    }
  })
}

export function parseLrcContent(rawContent: string, options: ParseLyricsOptions): LyricsDocument {
  const normalized = stripBomAndNormalizeNewlines(rawContent)
  const rawLines = normalized.split('\n')

  let title: string | null = options.fallbackTitle ?? null
  let artist: string | null = options.fallbackArtist ?? null
  let album: string | null = null
  let attribution: string | null = null
  let language: string | null = null
  let offsetMs = 0
  let lengthMs: number | null = options.fallbackDurationMs ?? null

  const entries: Array<{ timeMs: number; text: string; order: number }> = []
  let order = 0

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      continue
    }

    const timestamps: number[] = []
    TIMESTAMP_TAG_REGEX.lastIndex = 0
    let match: RegExpExecArray | null = TIMESTAMP_TAG_REGEX.exec(trimmed)
    let lastMatchEnd = 0

    while (match !== null) {
      const parsed = parseLrcTimestamp(match[1] ?? '0', match[2] ?? '0', match[3])
      if (parsed !== null) {
        timestamps.push(parsed)
      }
      lastMatchEnd = match.index + match[0].length
      match = TIMESTAMP_TAG_REGEX.exec(trimmed)
    }

    if (timestamps.length > 0) {
      const text = trimmed.slice(lastMatchEnd).trim()
      for (const timeMs of timestamps) {
        entries.push({ timeMs, text, order: order++ })
      }
      continue
    }

    const meta = METADATA_TAG_REGEX.exec(trimmed)
    if (meta) {
      const key = (meta[1] ?? '').toLowerCase()
      const value = (meta[2] ?? '').trim()
      if (!value) {
        continue
      }
      switch (key) {
        case 'ti':
          title = value
          break
        case 'ar':
          artist = value
          break
        case 'al':
          album = value
          break
        case 'by':
          attribution = value
          break
        case 'la':
          language = value
          break
        case 'offset': {
          const parsedOffset = Number.parseInt(value, 10)
          if (Number.isFinite(parsedOffset)) {
            offsetMs = Math.max(-30000, Math.min(30000, parsedOffset))
          }
          break
        }
        case 'length': {
          const parsedLength = parseLengthTagMs(value)
          if (parsedLength !== null && parsedLength > 0) {
            lengthMs = parsedLength
          }
          break
        }
      }
    }
  }

  entries.sort((a, b) => a.timeMs - b.timeMs || a.order - b.order)

  const lastEntry = entries[entries.length - 1]
  const derivedDurationMs =
    lengthMs ??
    (lastEntry !== undefined ? Math.max(lastEntry.timeMs + 6000, 10000) : null)

  const baseLines: LyricLine[] = entries.map((entry, idx) => ({
    id: `${options.trackId}:lrc:${idx}:${entry.timeMs}`,
    index: idx,
    timeMs: entry.timeMs,
    endTimeMs: null,
    text: entry.text
  }))

  return {
    trackId: options.trackId,
    title,
    artist,
    album,
    format: 'lrc',
    source: options.source,
    language,
    lines: buildEndTimes(baseLines, derivedDurationMs),
    offsetMs,
    durationMs: derivedDurationMs,
    attribution,
    cachedAtMs: options.cachedAtMs ?? null,
    expiresAtMs: options.expiresAtMs ?? null
  }
}

export function parsePlainTextContent(
  rawContent: string,
  options: ParseLyricsOptions
): LyricsDocument {
  const normalized = stripBomAndNormalizeNewlines(rawContent)
  const rawLines = normalized.split('\n')

  const lines: LyricLine[] = []
  for (const rawLine of rawLines) {
    const text = rawLine.trim()
    if (!text) {
      continue
    }
    const idx = lines.length
    lines.push({
      id: `${options.trackId}:plain:${idx}`,
      index: idx,
      timeMs: null,
      endTimeMs: null,
      text
    })
  }

  return {
    trackId: options.trackId,
    title: options.fallbackTitle ?? null,
    artist: options.fallbackArtist ?? null,
    album: null,
    format: 'plain',
    source: options.source,
    language: null,
    lines,
    offsetMs: 0,
    durationMs: options.fallbackDurationMs ?? null,
    attribution: null,
    cachedAtMs: options.cachedAtMs ?? null,
    expiresAtMs: options.expiresAtMs ?? null
  }
}

export function hasLrcTimestamps(rawContent: string): boolean {
  const normalized = stripBomAndNormalizeNewlines(rawContent)
  TIMESTAMP_TAG_REGEX.lastIndex = 0
  return TIMESTAMP_TAG_REGEX.test(normalized)
}

export function parseLyricsAuto(rawContent: string, options: ParseLyricsOptions): LyricsDocument {
  if (hasLrcTimestamps(rawContent)) {
    const parsed = parseLrcContent(rawContent, options)
    if (parsed.lines.length > 0) {
      return parsed
    }
  }
  return parsePlainTextContent(rawContent, options)
}
