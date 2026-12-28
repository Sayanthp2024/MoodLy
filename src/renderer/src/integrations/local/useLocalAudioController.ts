import { useEffect, useRef } from 'react'
import { computePlaybackPositionMs } from '@shared/index'
import { useMoodlyStore } from '../../store/useMoodlyStore'
import { LocalMusicAdapter } from './local-music-adapter'

/**
 * Mounts the single authoritative HTMLAudioElement + Web Audio analyzer inside Player Mode.
 * Floating and Wallpaper modes mirror playback state and receive throttled audio features via IPC.
 */
export function useLocalAudioController(): void {
  const playback = useMoodlyStore((s) => s.shared.playback)
  const syncLocalPlayback = useMoodlyStore((s) => s.syncLocalPlayback)
  const reportLocalDuration = useMoodlyStore((s) => s.reportLocalDuration)
  const setAudioFeatures = useMoodlyStore((s) => s.setAudioFeatures)
  const setIpcError = useMoodlyStore((s) => s.setIpcError)

  const adapterRef = useRef<LocalMusicAdapter | null>(null)
  const syncingFromAudioRef = useRef(false)

  useEffect(() => {
    const adapter = new LocalMusicAdapter({
      onPlaybackEvent: (event) => {
        syncingFromAudioRef.current = true
        void syncLocalPlayback(event).finally(() => {
          syncingFromAudioRef.current = false
        })
      },
      onDurationKnown: (trackId, durationMs) => {
        void reportLocalDuration(trackId, durationMs)
      },
      onAudioFeatures: (features) => {
        setAudioFeatures(features)
        window.moodly.publishAudioFeatures(features)
      },
      onError: (message) => {
        setIpcError(message)
      }
    })
    adapterRef.current = adapter

    return () => {
      adapter.dispose()
      adapterRef.current = null
    }
  }, [syncLocalPlayback, reportLocalDuration, setAudioFeatures, setIpcError])

  useEffect(() => {
    const adapter = adapterRef.current
    if (!adapter) {
      return
    }

    if (playback.source !== 'local' || !playback.track) {
      if (adapter.getActiveTrack() !== null) {
        adapter.unload()
      }
      return
    }

    const activeTrack = playback.track
    let cancelled = false

    const applyState = async (): Promise<void> => {
      adapter.setVolume(playback.volume)

      const isNewTrack = adapter.getActiveTrack()?.id !== activeTrack.id
      if (isNewTrack) {
        await adapter.loadTrack(activeTrack)
        if (cancelled) {
          return
        }
      }

      if (syncingFromAudioRef.current) {
        return
      }

      const desiredPos = computePlaybackPositionMs(playback, Date.now())
      const currentPos = adapter.getCurrentPositionMs()
      if (Math.abs(currentPos - desiredPos) > 400) {
        await adapter.seek(desiredPos)
      }

      if (playback.status === 'playing') {
        try {
          await adapter.play()
        } catch (err) {
          setIpcError(err instanceof Error ? err.message : 'Unable to start audio playback.')
        }
      } else {
        await adapter.pause()
      }
    }

    void applyState()
    return () => {
      cancelled = true
    }
  }, [playback, setIpcError])
}
