export const IPC_CHANNELS = Object.freeze({
  APP_GET_INFO: 'moodly:app:get-info',
  STATE_GET: 'moodly:state:get',
  STATE_CHANGED: 'moodly:state:changed',
  MOOD_SET_MANUAL: 'moodly:mood:set-manual',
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
  PLAYBACK_CONTROL: 'moodly:playback:control',
  LOCAL_OPEN_FILE: 'moodly:local:open-file',
  LOCAL_LIST_RECENT: 'moodly:local:list-recent',
  LOCAL_LOAD_TRACK: 'moodly:local:load-track',
  LOCAL_REMOVE_TRACK: 'moodly:local:remove-track',
  LOCAL_CLEAR_TRACK: 'moodly:local:clear-track',
  LOCAL_SYNC_PLAYBACK: 'moodly:local:sync-playback',
  LOCAL_REPORT_DURATION: 'moodly:local:report-duration',
  AUDIO_PUBLISH_FEATURES: 'moodly:audio:publish-features',
  AUDIO_FEATURES_CHANGED: 'moodly:audio:features-changed'
} as const)

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]

export const ALLOWED_UNLOCK_SHORTCUT = 'CommandOrControl+Shift+M'
export const MAX_LYRICS_TEXT_BYTES = 512 * 1024
export const MOODLY_MEDIA_SCHEME = 'moodly-media'
export const LOCAL_AUDIO_EXTENSIONS = Object.freeze(['mp3', 'flac', 'wav', 'm4a', 'ogg'] as const)
