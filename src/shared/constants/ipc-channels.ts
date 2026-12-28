export const IPC_CHANNELS = Object.freeze({
  APP_GET_INFO: 'moodly:app:get-info',
  STATE_GET: 'moodly:state:get',
  STATE_CHANGED: 'moodly:state:changed',
  MOOD_SET_MANUAL: 'moodly:mood:set-manual',
  MOOD_SET_AUTO_CANDIDATE: 'moodly:mood:set-auto-candidate',
  TYPOGRAPHY_UPDATE: 'moodly:typography:update',
  TYPOGRAPHY_RESET: 'moodly:typography:reset',
  FLOATING_UPDATE_CONFIG: 'moodly:floating:update-config',
  WINDOW_SET_MODE_OPEN: 'moodly:window:set-mode-open',
  WINDOW_ACTION: 'moodly:window:action',
  LYRICS_IMPORT_FILE: 'moodly:lyrics:import-file',
  LYRICS_IMPORT_TEXT: 'moodly:lyrics:import-text',
  LYRICS_LIST_CACHED: 'moodly:lyrics:list-cached',
  LYRICS_LOAD_CACHED: 'moodly:lyrics:load-cached',
  LYRICS_DELETE_CACHED: 'moodly:lyrics:delete-cached',
  LYRICS_SET_OFFSET: 'moodly:lyrics:set-offset',
  LYRICS_CLEAR_ACTIVE: 'moodly:lyrics:clear-active',
  LYRICS_GET_LOOKUP_STATUS: 'moodly:lyrics:get-lookup-status',
  LYRICS_SET_AUTO_FETCH: 'moodly:lyrics:set-auto-fetch',
  LYRICS_FETCH_ONLINE: 'moodly:lyrics:fetch-online',
  LYRICS_LOOKUP_STATUS_CHANGED: 'moodly:lyrics:lookup-status-changed',
  PLAYBACK_CONTROL: 'moodly:playback:control',
  LOCAL_OPEN_FILE: 'moodly:local:open-file',
  LOCAL_LIST_RECENT: 'moodly:local:list-recent',
  LOCAL_LOAD_TRACK: 'moodly:local:load-track',
  LOCAL_REMOVE_TRACK: 'moodly:local:remove-track',
  LOCAL_CLEAR_TRACK: 'moodly:local:clear-track',
  LOCAL_SYNC_PLAYBACK: 'moodly:local:sync-playback',
  LOCAL_REPORT_DURATION: 'moodly:local:report-duration',
  AUDIO_PUBLISH_FEATURES: 'moodly:audio:publish-features',
  AUDIO_FEATURES_CHANGED: 'moodly:audio:features-changed',
  SYSTEM_AUDIO_SET_BEAT_SYNC: 'moodly:system-audio:set-beat-sync',
  SPOTIFY_GET_STATUS: 'moodly:spotify:get-status',
  SPOTIFY_CONFIGURE: 'moodly:spotify:configure',
  SPOTIFY_CONNECT: 'moodly:spotify:connect',
  SPOTIFY_CANCEL_CONNECT: 'moodly:spotify:cancel-connect',
  SPOTIFY_DISCONNECT: 'moodly:spotify:disconnect',
  SPOTIFY_POLL_NOW: 'moodly:spotify:poll-now',
  SPOTIFY_STATUS_CHANGED: 'moodly:spotify:status-changed',
  SMTC_GET_STATUS: 'moodly:smtc:get-status',
  SMTC_SET_ENABLED: 'moodly:smtc:set-enabled',
  SMTC_POLL_NOW: 'moodly:smtc:poll-now',
  SMTC_STATUS_CHANGED: 'moodly:smtc:status-changed'
} as const)

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]

export const ALLOWED_UNLOCK_SHORTCUT = 'CommandOrControl+Shift+M'
export const MAX_LYRICS_TEXT_BYTES = 512 * 1024
export const MOODLY_MEDIA_SCHEME = 'moodly-media'
export const LOCAL_AUDIO_EXTENSIONS = Object.freeze(['mp3', 'flac', 'wav', 'm4a', 'ogg'] as const)
export const DEFAULT_SPOTIFY_REDIRECT_PORT = 43817
export const SPOTIFY_REDIRECT_PATH = '/callback'
