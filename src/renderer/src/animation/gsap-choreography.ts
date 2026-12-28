import gsap from 'gsap'
import { MOOD_PROFILES, type EmphasisLevel, type MoodId } from '@shared/index'

export interface ChoreographyParams {
  readonly moodId: MoodId
  readonly emphasis: EmphasisLevel
  readonly audioEnergy?: number
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Executes mood-specific GSAP kinetic typography choreography on active lyric elements.
 * Returns a cleanup callback that safely kills/reverts tweens on unmount or line change.
 */
export function animateLyricEntrance(
  leadEl: HTMLElement | null,
  echoEl: HTMLElement | null,
  params: ChoreographyParams
): () => void {
  if (!leadEl) {
    return () => {}
  }

  if (prefersReducedMotion()) {
    gsap.set(leadEl, { opacity: 1, y: 0, x: 0, scale: 1, clearProps: 'clipPath,filter' })
    if (echoEl) {
      gsap.set(echoEl, { opacity: 0.74, y: 0, x: 0 })
    }
    return () => {}
  }

  const profile = MOOD_PROFILES[params.moodId]
  const energy = Math.max(0, Math.min(1, params.audioEnergy ?? 0))
  const emphasisBoost =
    params.emphasis === 'climax' ? 1.055 : params.emphasis === 'accent' ? 1.03 : 1
  const durationSec = profile.motion.enterDurationMs / 1000

  const ctx = gsap.context(() => {
    switch (params.moodId) {
      case 'romantic': {
        gsap.fromTo(
          leadEl,
          { opacity: 0, y: 20, scale: 0.985, filter: 'blur(5px)' },
          {
            opacity: 1,
            y: 0,
            scale: emphasisBoost,
            filter: 'blur(0px)',
            duration: durationSec,
            ease: 'power3.out',
            clearProps: 'filter'
          }
        )
        break
      }

      case 'melancholic': {
        gsap.fromTo(
          leadEl,
          { opacity: 0, y: -12, x: -10, scale: 0.99 },
          {
            opacity: 1,
            y: 0,
            x: 0,
            scale: 1,
            duration: durationSec,
            ease: 'power2.out'
          }
        )
        break
      }

      case 'energetic': {
        gsap.fromTo(
          leadEl,
          { opacity: 0, y: 30, scale: 1.06 + energy * 0.04 },
          {
            opacity: 1,
            y: 0,
            scale: emphasisBoost,
            duration: Math.max(0.24, durationSec),
            ease: 'expo.out'
          }
        )
        break
      }

      case 'happy': {
        gsap.fromTo(
          leadEl,
          { opacity: 0, y: 26, scale: 0.95 },
          {
            opacity: 1,
            y: 0,
            scale: emphasisBoost,
            duration: durationSec,
            ease: 'back.out(1.45)'
          }
        )
        break
      }

      case 'dreamy': {
        gsap.fromTo(
          leadEl,
          { opacity: 0, y: 16, scale: 0.97, filter: 'blur(7px)' },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            filter: 'blur(0px)',
            duration: durationSec,
            ease: 'sine.out',
            clearProps: 'filter'
          }
        )
        break
      }

      case 'intense': {
        gsap.fromTo(
          leadEl,
          {
            opacity: 0.25,
            clipPath: 'inset(-24% -12% 100% -12%)',
            y: 12,
            scale: 1.08 + energy * 0.05
          },
          {
            opacity: 1,
            clipPath: 'inset(-24% -12% -24% -12%)',
            y: 0,
            scale: emphasisBoost,
            duration: Math.max(0.22, durationSec),
            ease: 'power4.out',
            clearProps: 'clipPath'
          }
        )
        break
      }
    }

    if (echoEl) {
      gsap.fromTo(
        echoEl,
        { opacity: 0, y: 12 },
        {
          opacity: 0.74,
          y: 0,
          duration: durationSec * 0.9,
          delay: 0.09,
          ease: 'power2.out'
        }
      )
    }
  })

  return () => {
    ctx.revert()
  }
}
