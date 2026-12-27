/**
 * Music Source Integrations module boundary (Stage 3–4).
 *
 * Separate adapters implement the shared `MusicSourceAdapter` contract from `@shared/types/track`:
 * - LocalMusicAdapter: MP3, FLAC, WAV, M4A, OGG playback + Web Audio API analysis + external LRC loading.
 * - SpotifyAdapter: Official Spotify Web API via OAuth PKCE with secure token storage.
 */
export const INTEGRATIONS_STAGE = 'pending-stage-3' as const
