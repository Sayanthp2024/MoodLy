import type {
  AudioFeatureSnapshot,
  MusicSourceAdapter,
  PlaybackState,
  PlaybackStatus,
  UnifiedTrack
} from '@shared/index'
import {
  computeAudioFeaturesFromBuffers,
  createBeatTrackerState,
  type BeatTrackerState
} from './audio-features'

export interface LocalAdapterCallbacks {
  readonly onPlaybackEvent: (event: {
    readonly trackId: string
    readonly status: PlaybackStatus
    readonly positionMs: number
    readonly durationMs: number
    readonly volume: number
  }) => void
  readonly onDurationKnown: (trackId: string, durationMs: number) => void
  readonly onAudioFeatures: (features: AudioFeatureSnapshot) => void
  readonly onError: (message: string) => void
}

const FEATURE_PUBLISH_INTERVAL_MS = 45

/**
 * Local music playback adapter backed by HTMLAudioElement + Web Audio API AnalyserNode.
 * Streams strictly from allowlisted `moodly-media://track/<token>` URLs served by main process.
 */
export class LocalMusicAdapter implements MusicSourceAdapter {
  readonly kind = 'local' as const

  private readonly audio: HTMLAudioElement
  private audioContext: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private gainNode: GainNode | null = null
  private sourceNode: MediaElementAudioSourceNode | null = null
  private targetVolume = 1
  private timeDomainBuffer: Uint8Array<ArrayBuffer> | null = null
  private frequencyBuffer: Uint8Array<ArrayBuffer> | null = null
  private beatTracker: BeatTrackerState = createBeatTrackerState()

  private currentTrack: UnifiedTrack | null = null
  private analysisTimerId: number | null = null
  private disposed = false

  constructor(private readonly callbacks: LocalAdapterCallbacks) {
    this.audio = new Audio()
    this.audio.preload = 'auto'
    this.audio.crossOrigin = 'anonymous'
    this.attachAudioListeners()
  }

  isConnected(): boolean {
    return this.currentTrack !== null && !this.disposed
  }

  getActiveTrack(): UnifiedTrack | null {
    return this.currentTrack
  }

  async loadTrack(track: UnifiedTrack): Promise<void> {
    if (this.disposed) {
      return
    }
    if (track.source !== 'local' || !track.streamUrl) {
      throw new Error('LocalMusicAdapter requires a local track with an allowlisted streamUrl.')
    }
    if (this.currentTrack?.id === track.id && this.audio.src === track.streamUrl) {
      return
    }

    this.stopAnalysisLoop()
    this.audio.pause()
    this.beatTracker = createBeatTrackerState()
    this.currentTrack = track
    this.audio.src = track.streamUrl
    this.audio.load()
  }

  unload(): void {
    this.stopAnalysisLoop()
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
    this.currentTrack = null
    this.beatTracker = createBeatTrackerState()
  }

  setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume))
    this.targetVolume = clamped
    if (this.gainNode && this.audioContext) {
      // Keep HTMLAudioElement at unity gain so AnalyserNode always sees full signal dynamics
      // regardless of user listening volume (even when muted).
      this.audio.volume = 1
      this.gainNode.gain.setTargetAtTime(clamped, this.audioContext.currentTime, 0.015)
    } else {
      this.audio.volume = clamped
    }
  }

  getCurrentPositionMs(): number {
    return Math.max(0, Math.round(this.audio.currentTime * 1000))
  }

  getDurationMs(): number {
    return Number.isFinite(this.audio.duration) && this.audio.duration > 0
      ? Math.round(this.audio.duration * 1000)
      : this.currentTrack?.durationMs ?? 0
  }

  async getPlaybackState(): Promise<PlaybackState> {
    return {
      status: this.audio.paused ? (this.currentTrack ? 'paused' : 'idle') : 'playing',
      source: this.currentTrack ? 'local' : null,
      track: this.currentTrack,
      positionMs: this.getCurrentPositionMs(),
      durationMs: this.getDurationMs(),
      volume: this.targetVolume,
      updatedAtMs: Date.now()
    }
  }

  async play(): Promise<void> {
    if (!this.currentTrack || this.disposed) {
      return
    }
    this.ensureAudioGraph()
    if (this.audioContext && this.audioContext.state === 'suspended') {
      await this.audioContext.resume()
    }
    await this.audio.play()
  }

  async pause(): Promise<void> {
    if (this.disposed) {
      return
    }
    this.audio.pause()
    this.stopAnalysisLoop()
  }

  async seek(positionMs: number): Promise<void> {
    if (!this.currentTrack || this.disposed) {
      return
    }
    const maxSec = Number.isFinite(this.audio.duration) ? this.audio.duration : positionMs / 1000
    const clampedSec = Math.max(0, Math.min(positionMs / 1000, maxSec))
    this.audio.currentTime = clampedSec
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    this.stopAnalysisLoop()
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
    this.sourceNode?.disconnect()
    this.analyser?.disconnect()
    this.gainNode?.disconnect()
    void this.audioContext?.close()
    this.sourceNode = null
    this.analyser = null
    this.gainNode = null
    this.audioContext = null
  }

  private ensureAudioGraph(): void {
    if (this.audioContext) {
      return
    }
    const AudioCtx = window.AudioContext
    if (!AudioCtx) {
      return
    }

    const ctx = new AudioCtx()
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    analyser.smoothingTimeConstant = 0.72

    const gain = ctx.createGain()
    gain.gain.value = this.targetVolume

    const source = ctx.createMediaElementSource(this.audio)
    this.audio.volume = 1
    source.connect(analyser)
    analyser.connect(gain)
    gain.connect(ctx.destination)

    this.audioContext = ctx
    this.analyser = analyser
    this.gainNode = gain
    this.sourceNode = source
    this.timeDomainBuffer = new Uint8Array(new ArrayBuffer(analyser.fftSize))
    this.frequencyBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount))
  }

  private startAnalysisLoop(): void {
    if (this.analysisTimerId !== null || this.disposed) {
      return
    }
    this.analysisTimerId = window.setInterval(() => {
      if (this.disposed || this.audio.paused) {
        this.stopAnalysisLoop()
        return
      }
      if (!this.analyser || !this.timeDomainBuffer || !this.frequencyBuffer || !this.audioContext) {
        return
      }
      this.analyser.getByteTimeDomainData(this.timeDomainBuffer)
      this.analyser.getByteFrequencyData(this.frequencyBuffer)
      const snapshot = computeAudioFeaturesFromBuffers(
        this.timeDomainBuffer,
        this.frequencyBuffer,
        this.audioContext.sampleRate,
        this.beatTracker,
        Date.now()
      )
      this.callbacks.onAudioFeatures(snapshot)
    }, FEATURE_PUBLISH_INTERVAL_MS)
  }

  private stopAnalysisLoop(): void {
    if (this.analysisTimerId !== null) {
      window.clearInterval(this.analysisTimerId)
      this.analysisTimerId = null
    }
    this.callbacks.onAudioFeatures({
      energy: 0,
      valence: 0.5,
      bpm: null,
      brightness: 0,
      transientStrength: 0,
      capturedAtMs: Date.now()
    })
  }

  private emitSync(status: PlaybackStatus): void {
    if (!this.currentTrack || this.disposed) {
      return
    }
    this.callbacks.onPlaybackEvent({
      trackId: this.currentTrack.id,
      status,
      positionMs: this.getCurrentPositionMs(),
      durationMs: this.getDurationMs(),
      volume: this.targetVolume
    })
  }

  private attachAudioListeners(): void {
    this.audio.addEventListener('loadedmetadata', () => {
      if (!this.currentTrack) {
        return
      }
      const durationMs = this.getDurationMs()
      if (durationMs > 0) {
        this.callbacks.onDurationKnown(this.currentTrack.id, durationMs)
      }
    })

    this.audio.addEventListener('play', () => {
      this.startAnalysisLoop()
      this.emitSync('playing')
    })

    this.audio.addEventListener('pause', () => {
      this.stopAnalysisLoop()
      this.emitSync('paused')
    })

    this.audio.addEventListener('ended', () => {
      this.stopAnalysisLoop()
      this.emitSync('paused')
    })

    this.audio.addEventListener('seeked', () => {
      this.emitSync(this.audio.paused ? 'paused' : 'playing')
    })

    this.audio.addEventListener('error', () => {
      this.stopAnalysisLoop()
      const err = this.audio.error
      const detail = err ? `Audio decode error (code ${err.code}).` : 'Unable to play audio file.'
      this.callbacks.onError(detail)
    })
  }
}
