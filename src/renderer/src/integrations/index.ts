/**
 * Music Source Integrations module.
 *
 * - LocalMusicAdapter (Stage 3): MP3, FLAC, WAV, M4A, OGG playback via allowlisted
 *   `moodly-media://` custom protocol + Web Audio API feature extraction + sibling LRC discovery.
 * - SpotifyAdapter (Stage 4): Official Spotify Web API via OAuth PKCE with secure token storage.
 */
export { LocalMusicAdapter } from './local/local-music-adapter'
export { useLocalAudioController } from './local/useLocalAudioController'
export { useSystemAudioBeatListener } from './local/useSystemAudioBeatListener'
export { computeAudioFeaturesFromBuffers, createBeatTrackerState } from './local/audio-features'
