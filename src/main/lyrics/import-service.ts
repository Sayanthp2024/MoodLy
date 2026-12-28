import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import {
  MAX_LYRICS_TEXT_BYTES,
  parseLyricsAuto,
  type CachedLyricsSummary,
  type LyricsDocument,
  type LyricsImportTextInput
} from '@shared/index'
import type { LyricsCacheRepository } from '../persistence/repositories'

export function buildImportedTrackId(
  source: 'local-file' | 'imported',
  rawContent: string,
  titleHint: string | null
): string {
  const hash = createHash('sha256')
    .update(source)
    .update('\0')
    .update(titleHint ?? '')
    .update('\0')
    .update(rawContent.trim())
    .digest('hex')
    .slice(0, 16)
  return `${source === 'local-file' ? 'lrc' : 'imp'}:${hash}`
}

export function ingestLyricsContent(
  cache: LyricsCacheRepository,
  input: LyricsImportTextInput
): { readonly document: LyricsDocument; readonly summary: CachedLyricsSummary } {
  const byteLength = Buffer.byteLength(input.content, 'utf8')
  if (byteLength === 0) {
    throw new Error('Lyrics content is empty.')
  }
  if (byteLength > MAX_LYRICS_TEXT_BYTES) {
    throw new Error(`Lyrics file exceeds maximum allowed size (${MAX_LYRICS_TEXT_BYTES} bytes).`)
  }

  const source = input.source ?? 'imported'
  const fallbackTitle = input.title ?? null
  const fallbackArtist = input.artist ?? null
  const trackId = buildImportedTrackId(source, input.content, fallbackTitle)

  const parsed = parseLyricsAuto(input.content, {
    trackId,
    source,
    fallbackTitle,
    fallbackArtist,
    cachedAtMs: Date.now(),
    expiresAtMs: null
  })

  if (parsed.lines.length === 0) {
    throw new Error('No lyric lines found in the provided content.')
  }

  const summary = cache.saveDocument(parsed, input.content)
  return { document: parsed, summary }
}

export async function ingestLyricsFromFilePath(
  cache: LyricsCacheRepository,
  filePath: string,
  options?: {
    readonly trackId?: string
    readonly fallbackTitle?: string | null
    readonly fallbackArtist?: string | null
  }
): Promise<{ readonly document: LyricsDocument; readonly summary: CachedLyricsSummary }> {
  const fileInfo = await stat(filePath)
  if (!fileInfo.isFile()) {
    throw new Error('Selected path is not a regular file.')
  }
  if (fileInfo.size === 0) {
    throw new Error('Selected lyrics file is empty.')
  }
  if (fileInfo.size > MAX_LYRICS_TEXT_BYTES) {
    throw new Error(`Lyrics file exceeds maximum allowed size (${MAX_LYRICS_TEXT_BYTES} bytes).`)
  }

  const ext = extname(filePath).toLowerCase()
  if (ext !== '.lrc' && ext !== '.txt') {
    throw new Error('Only .lrc and .txt lyrics files are supported.')
  }

  const rawContent = await readFile(filePath, 'utf8')
  const fileTitle = options?.fallbackTitle ?? (basename(filePath, ext).trim() || null)

  if (options?.trackId) {
    const parsed = parseLyricsAuto(rawContent, {
      trackId: options.trackId,
      source: 'local-file',
      fallbackTitle: fileTitle,
      fallbackArtist: options.fallbackArtist ?? null,
      cachedAtMs: Date.now(),
      expiresAtMs: null
    })
    if (parsed.lines.length === 0) {
      throw new Error('No lyric lines found in sibling LRC file.')
    }
    const summary = cache.saveDocument(parsed, rawContent)
    return { document: parsed, summary }
  }

  return ingestLyricsContent(cache, {
    content: rawContent,
    title: fileTitle,
    artist: options?.fallbackArtist ?? null,
    source: 'local-file'
  })
}
