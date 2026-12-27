import type { CSSProperties } from 'react'

interface StageAtmosphereProps {
  readonly variant: 'player' | 'wallpaper'
}

/**
 * Film-grade atmospheric backdrop reacting purely to mood CSS variables:
 * deep matte pigment, subtle breathing radial luminance, vignette, and procedural film grain.
 * Intentionally avoids generic neon gradients or glassmorphism cards.
 */
export function StageAtmosphere({ variant }: StageAtmosphereProps) {
  const coreStyle: CSSProperties = {
    background:
      variant === 'wallpaper'
        ? 'radial-gradient(ellipse 68% 62% at 50% 48%, var(--mood-atmo-core) 0%, var(--mood-atmo-edge) 74%)'
        : 'radial-gradient(ellipse 64% 58% at 44% 46%, var(--mood-atmo-core) 0%, var(--mood-atmo-edge) 72%)'
  }

  const vignetteStyle: CSSProperties = {
    background:
      'radial-gradient(circle at 50% 50%, transparent 40%, rgba(0, 0, 0, 0.62) 100%)'
  }

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div
        className="moodly-atmosphere-core absolute inset-[-10%] transition-all duration-1000"
        style={coreStyle}
      />
      <div className="absolute inset-0" style={vignetteStyle} />
      <div className="moodly-grain absolute inset-0 opacity-[0.045] mix-blend-screen" />
    </div>
  )
}
