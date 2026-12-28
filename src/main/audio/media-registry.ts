import { protocol } from 'electron'
import { randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { dirname, extname, join, basename } from 'node:path'
import { Readable } from 'node:stream'
import {
  MAX_LYRICS_TEXT_BYTES,
  MOODLY_MEDIA_SCHEME,
  type LocalAudioFormat,
  type UnifiedTrack
} from '@shared/index'
import {
  buildLocalTrackId,
  parseByteRangeHeader,
  parseTrackMetadataFromFilename,
  resolveLocalAudioFormat
} from './media-utils'

interface RegisteredMediaEntry {
  readonly token: string
  readonly trackId: string
  readonly filePath: string
  readonly format: LocalAudioFormat
  readonly mimeType: string
  readonly size: number
}

const TOKEN_PATH_REGEX = /^\/([0-9a-f]{32})$/

/**
 * In-memory allowlist + custom `moodly-media://track/<token>` streaming handler.
 * Guarantees the renderer NEVER receives or supplies raw arbitrary filesystem paths,
 * while enabling instant HTTP Range seeking and Web Audio API analysis across
 * MP3, FLAC, WAV, M4A, and OGG files.
 */
export class LocalMediaRegistry {
  private readonly byToken = new Map<string, RegisteredMediaEntry>()
  private readonly tokenByTrackId = new Map<string, string>()

  async registerFile(
    filePath: string,
    overrides?: {
      readonly trackId?: string
      readonly title?: string
      readonly artists?: readonly string[]
      readonly album?: string | null
      readonly durationMs?: number
    }
  ): Promise<{ readonly track: UnifiedTrack; readonly filePath: string; readonly format: LocalAudioFormat }> {
    const formatInfo = resolveLocalAudioFormat(filePath)
    if (!formatInfo) {
      throw new Error('Unsupported audio format. Supported formats: MP3, FLAC, WAV, M4A, OGG.')
    }

    const fileInfo = await stat(filePath)
    if (!fileInfo.isFile()) {
      throw new Error('Selected path is not a regular audio file.')
    }
    if (fileInfo.size <= 0) {
      throw new Error('Selected audio file is empty.')
    }

    const trackId = overrides?.trackId ?? buildLocalTrackId(filePath)
    const parsedMeta = parseTrackMetadataFromFilename(filePath)
    const existingToken = this.tokenByTrackId.get(trackId)
    if (existingToken) {
      this.byToken.delete(existingToken)
    }

    const token = randomBytes(16).toString('hex')
    const entry: RegisteredMediaEntry = {
      token,
      trackId,
      filePath,
      format: formatInfo.format,
      mimeType: formatInfo.mimeType,
      size: fileInfo.size
    }

    this.byToken.set(token, entry)
    this.tokenByTrackId.set(trackId, token)

    const track: UnifiedTrack = {
      id: trackId,
      source: 'local',
      title: overrides?.title ?? parsedMeta.title,
      artists: overrides?.artists ?? parsedMeta.artists,
      album: overrides?.album ?? null,
      durationMs: overrides?.durationMs ?? 0,
      artworkUrl: null,
      localFormat: formatInfo.format,
      streamUrl: `${MOODLY_MEDIA_SCHEME}://track/${token}`
    }

    return { track, filePath, format: formatInfo.format }
  }

  installProtocolHandler(): void {
    protocol.handle(MOODLY_MEDIA_SCHEME, async (request) => {
      let url: URL
      try {
        url = new URL(request.url)
      } catch {
        return new Response('Malformed media URL', { status: 400 })
      }

      if (url.hostname !== 'track') {
        return new Response('Forbidden media host', { status: 403 })
      }

      const match = TOKEN_PATH_REGEX.exec(url.pathname)
      if (!match) {
        return new Response('Forbidden media path', { status: 403 })
      }

      const token = match[1] ?? ''
      const entry = this.byToken.get(token)
      if (!entry) {
        return new Response('Media token not found', { status: 404 })
      }

      let size = entry.size
      try {
        const info = await stat(entry.filePath)
        if (!info.isFile()) {
          return new Response('Media file unavailable', { status: 404 })
        }
        size = info.size
      } catch {
        return new Response('Media file missing', { status: 404 })
      }

      const rangeResult = parseByteRangeHeader(request.headers.get('range'), size)
      if (rangeResult === 'invalid') {
        return new Response(null, {
          status: 416,
          headers: {
            'Content-Range': `bytes */${size}`,
            'Accept-Ranges': 'bytes',
            'Access-Control-Allow-Origin': '*'
          }
        })
      }

      const commonHeaders: Record<string, string> = {
        'Content-Type': entry.mimeType,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'X-Content-Type-Options': 'nosniff'
      }

      if (rangeResult === null) {
        const stream = Readable.toWeb(createReadStream(entry.filePath)) as ReadableStream<Uint8Array>
        return new Response(stream, {
          status: 200,
          headers: {
            ...commonHeaders,
            'Content-Length': String(size)
          }
        })
      }

      const { start, end } = rangeResult
      const chunkLength = end - start + 1
      const stream = Readable.toWeb(
        createReadStream(entry.filePath, { start, end })
      ) as ReadableStream<Uint8Array>

      return new Response(stream, {
        status: 206,
        headers: {
          ...commonHeaders,
          'Content-Range': `bytes ${start}-${end}/${size}`,
          'Content-Length': String(chunkLength)
        }
      })
    })
  }

  /**
   * Checks strictly within the same directory for a matching sibling `.lrc` file.
   * Never traverses parent directories or loads files over MAX_LYRICS_TEXT_BYTES.
   */
  async discoverSiblingLrcPath(audioFilePath: string): Promise<string | null> {
    const dir = dirname(audioFilePath)
    const stem = basename(audioFilePath, extname(audioFilePath))
    const candidates = [join(dir, `${stem}.lrc`), join(dir, `${stem}.LRC`)]

    for (const candidate of candidates) {
      try {
        const info = await stat(candidate)
        if (info.isFile() && info.size > 0 && info.size <= MAX_LYRICS_TEXT_BYTES) {
          return candidate
        }
      } catch {
        // Sibling file does not exist; ignore cleanly.
      }
    }
    return null
  }
}

export function registerMoodlyMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: MOODLY_MEDIA_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        corsEnabled: true,
        bypassCSP: false
      }
    }
  ])
}
