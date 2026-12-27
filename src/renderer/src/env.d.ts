/// <reference types="vite/client" />
import type { MoodlyApi } from '@shared/index'

declare global {
  interface Window {
    readonly moodly: MoodlyApi
  }
}

export {}
