import { useEffect, useRef } from 'react'
import { useMoodlyStore } from '../../store/useMoodlyStore'
import { computeAudioFeaturesFromBuffers, createBeatTrackerState } from './audio-features'

const LOOPBACK_INTERVAL_MS = 45

const SILENT_FEATURES = Object.freeze({
  energy: 0,
  valence: 0.5,
  bpm: null,
  brightness: 0,
  transientStrength: 0,
  capturedAtMs: 0
})

/**
 * Opt-in Windows system audio loopback beat analyzer hosted in Player Mode
 * (which runs with `backgroundThrottling: false`). Enables real-time beat sync
 * for Spotify Free / Windows SMTC and any other desktop audio source.
 * Audio stays strictly in memory inside an AnalyserNode with zero speaker output.
 */
export function useSystemAudioBeatListener(): void {
  const enabled = useMoodlyStore((s) => s.shared.systemAudioBeatSync)
  const setAudioFeatures = useMoodlyStore((s) => s.setAudioFeatures)
  const setSystemAudioBeatSync = useMoodlyStore((s) => s.setSystemAudioBeatSync)
  const setIpcError = useMoodlyStore((s) => s.setIpcError)

  const streamRef = useRef<MediaStream | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    const cleanup = (): void => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current)
        timerRef.current = null
      }
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop()
        }
        streamRef.current = null
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close()
        audioCtxRef.current = null
      }
    }

    if (!enabled) {
      cleanup()
      const pb = useMoodlyStore.getState().shared.playback
      if (!(pb.source === 'local' && pb.status === 'playing')) {
        const snapshot = { ...SILENT_FEATURES, capturedAtMs: Date.now() }
        setAudioFeatures(snapshot)
        window.moodly.publishAudioFeatures(snapshot)
      }
      return cleanup
    }

    let cancelled = false

    const start = async (): Promise<void> => {
      try {
        if (!navigator.mediaDevices?.getDisplayMedia) {
          throw new Error('System audio loopback is unavailable in this runtime.')
        }
        const stream = await navigator.mediaDevices.getDisplayMedia({
          audio: true,
          video: false
        })

        // Immediately stop any placeholder video track — only audio samples are analyzed.
        for (const videoTrack of stream.getVideoTracks()) {
          videoTrack.stop()
          stream.removeTrack(videoTrack)
        }

        if (cancelled) {
          for (const track of stream.getTracks()) {
            track.stop()
          }
          return
        }

        const audioTracks = stream.getAudioTracks()
        if (audioTracks.length === 0) {
          for (const track of stream.getTracks()) {
            track.stop()
          }
          throw new Error('No loopback audio track was provided.')
        }

        const ctx = new AudioContext()
        if (ctx.state === 'suspended') {
          await ctx.resume()
        }
        const source = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 1024
        analyser.smoothingTimeConstant = 0.65
        // Do NOT connect to ctx.destination — prevents acoustic feedback / echo.
        source.connect(analyser)

        const timeBuf = new Uint8Array(new ArrayBuffer(analyser.fftSize))
        const freqBuf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount))
        const tracker = createBeatTrackerState()

        streamRef.current = stream
        audioCtxRef.current = ctx

        for (const track of audioTracks) {
          track.addEventListener('ended', () => {
            if (!cancelled) {
              void setSystemAudioBeatSync(false)
            }
          })
        }

        timerRef.current = window.setInterval(() => {
          const pb = useMoodlyStore.getState().shared.playback
          // Yield to LocalMusicAdapter whenever a local file is actively playing.
          if (pb.source === 'local' && pb.status === 'playing') {
            return
          }
          analyser.getByteTimeDomainData(timeBuf)
          analyser.getByteFrequencyData(freqBuf)
          const snapshot = computeAudioFeaturesFromBuffers(
            timeBuf,
            freqBuf,
            ctx.sampleRate,
            tracker,
            Date.now()
          )
          setAudioFeatures(snapshot)
          window.moodly.publishAudioFeatures(snapshot)
        }, LOOPBACK_INTERVAL_MS)
      } catch (err) {
        if (!cancelled) {
          const detail = err instanceof Error ? err.message : 'Unable to start live beat sync.'
          await setSystemAudioBeatSync(false)
          setIpcError(detail)
        }
      }
    }

    void start()

    return () => {
      cancelled = true
      cleanup()
    }
  }, [enabled, setAudioFeatures, setSystemAudioBeatSync, setIpcError])
}
