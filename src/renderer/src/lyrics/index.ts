/**
 * Lyrics Engine renderer entry point.
 * LRC parsing, plain text fallback, and binary-search synchronization live in `@shared/lyrics`.
 */
export { useSyncedLyrics } from './useSyncedLyrics'
export type { SyncedLyricsState } from './useSyncedLyrics'
