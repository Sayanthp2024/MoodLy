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
  PLAYBACK_CONTROL: 'moodly:playback:control'
} as const)

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]

export const ALLOWED_UNLOCK_SHORTCUT = 'CommandOrControl+Shift+M'
export const MAX_LYRICS_TEXT_BYTES = 512 * 1024
