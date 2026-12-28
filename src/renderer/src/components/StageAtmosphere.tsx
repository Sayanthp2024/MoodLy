import type { CSSProperties } from 'react'
import { useMoodlyStore } from '../store/useMoodlyStore'

interface StageAtmosphereProps {
  readonly variant: 'player' | 'wallpaper'
}

/**
 * Film-grade atmospheric backdrop reacting to mood CSS variables and real-time
 * Web Audio energy/transients when local audio is playing.
 * Intentionally avoids generic neon gradients or garish equalizer bars.
 */
export function StageAtmosphere({ variant }: StageAtmosphereProps) {
  const energy = useMoodlyStore((s) => s.audioFeatures.energy)
  const transient = useMoodlyStore((s) => s.audioFeatures.transientStrength)
  const isPlayingLocal = useMoodlyStore(
    (s) => s.shared.playback.source === 'local' && s.shared.playback.status === 'playing'
  )

  const dynamicScale = isPlayingLocal ? 1 + energy * 0.1 + transient * 0.06 : 1
  const dynamicOpacity = isPlayingLocal ? Math.min(1, 0.78 + energy * 0.28 + transient * 0.12) : 1

  const coreStyle: CSSProperties = {
    background:
      variant === 'wallpaper'
        ? 'radial-gradient(ellipse 68% 62% at 50% 48%, var(--mood-atmo-core) 0%, var(--mood-atmo-edge) 74%)'
        : 'radial-gradient(ellipse 64% 58% at 44% 46%, var(--mood-atmo-core) 0%, var(--mood-atmo-edge) 72%)',
    transform: isPlayingLocal ? `scale(${dynamicScale.toFixed(3)})` : undefined,
    opacity: isPlayingLocal ? dynamicOpacity : undefined,
    transition: isPlayingLocal
      ? 'transform 110ms ease-out, opacity 110ms ease-out'
      : 'opacity 700ms ease, transform 700ms ease'
  }

  const vignetteStyle: CSSProperties = {
    background: 'radial-gradient(circle at 50% 50%, transparent 40%, rgba(0, 0, 0, 0.62) 100%)'
  }

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div
        className={`absolute inset-[-10%] ${isPlayingLocal ? '' : 'moodly-atmosphere-core'}`}
        style={coreStyle}
      />
      <div className="absolute inset-0" style={vignetteStyle} />
      <div className="moodly-grain absolute inset-0 opacity-[0.045] mix-blend-screen" />
    </div>
  )
}
