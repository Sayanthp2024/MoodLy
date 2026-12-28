import { useEffect, useRef, type CSSProperties } from 'react'
import { MOOD_PROFILES, type MoodId, type VisualEffectMode } from '@shared/index'
import { useMoodlyStore } from '../store/useMoodlyStore'

export type MoodAmbienceVariant = 'player' | 'wallpaper' | 'floating'

interface MoodAmbienceCanvasProps {
  readonly moodId: MoodId
  readonly variant: MoodAmbienceVariant
  readonly visualEffect?: VisualEffectMode
  readonly opacity?: number
}

const GAMER_NEON_PALETTE = [
  [0, 240, 255], // electric cyan
  [255, 46, 147], // hot magenta
  [124, 255, 107] // cyber lime
] as const

const CARTOON_POP_PALETTE = [
  [255, 221, 51], // comic yellow
  [45, 226, 255], // pop cyan
  [255, 86, 152] // bubblegum pink
] as const

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  alpha: number
  phase: number
  depth: number
  length: number
  variantIdx: number
}

interface BeatRipple {
  progress: number
  strength: number
  maxRx: number
  maxRy: number
  speed: number
}

function hexToRgb(hex: string): readonly [number, number, number] {
  const clean = hex.replace('#', '')
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  return [
    Number.isFinite(r) ? r : 255,
    Number.isFinite(g) ? g : 255,
    Number.isFinite(b) ? b : 255
  ]
}

function createParticlesForMood(
  moodId: MoodId,
  width: number,
  height: number,
  variant: MoodAmbienceVariant,
  visualEffect: VisualEffectMode
): Particle[] {
  const isFloating = variant === 'floating'
  const densityScale = variant === 'wallpaper' ? 1.25 : isFloating ? 0.55 : 1

  if (visualEffect === 'gamer') {
    const count = Math.round(58 * densityScale)
    const particles: Particle[] = []
    for (let i = 0; i < count; i++) {
      const depth = 0.35 + Math.random() * 0.65
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * (isFloating ? 26 : 36),
        vy: -(isFloating ? 45 + depth * 95 : 65 + depth * 140),
        size: isFloating ? 2 + depth * 4 : 2.5 + depth * 5.5,
        length: isFloating ? 14 + depth * 28 : 22 + depth * 52,
        alpha: 0.24 + depth * 0.42,
        phase: Math.random() * Math.PI * 2,
        depth,
        variantIdx: i % 3
      })
    }
    return particles
  }

  if (visualEffect === 'cartoon') {
    const count = Math.round(30 * densityScale)
    const particles: Particle[] = []
    for (let i = 0; i < count; i++) {
      const depth = 0.35 + Math.random() * 0.65
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * (isFloating ? 16 : 24),
        vy: -(isFloating ? 12 + depth * 24 : 18 + depth * 36),
        size: isFloating ? 6 + depth * 9 : 8 + depth * 16,
        length: 0,
        alpha: 0.68 + depth * 0.26,
        phase: Math.random() * Math.PI * 2,
        depth,
        variantIdx: i % 3
      })
    }
    return particles
  }

  const count = (() => {
    switch (moodId) {
      case 'melancholic':
        return Math.round(95 * densityScale)
      case 'romantic':
        return Math.round(38 * densityScale)
      case 'energetic':
        return Math.round(52 * densityScale)
      case 'happy':
        return Math.round(44 * densityScale)
      case 'dreamy':
        return Math.round(34 * densityScale)
      case 'intense':
        return Math.round(68 * densityScale)
    }
  })()

  const particles: Particle[] = []
  for (let i = 0; i < count; i++) {
    const depth = 0.35 + Math.random() * 0.65
    const base: Particle = {
      x: Math.random() * width,
      y: Math.random() * height,
      vx: 0,
      vy: 0,
      size: 2,
      alpha: 0.25,
      phase: Math.random() * Math.PI * 2,
      depth,
      length: 12,
      variantIdx: i % 3
    }

    switch (moodId) {
      case 'romantic':
        // Warm floating candlelit bokeh embers drifting slowly upward.
        particles.push({
          ...base,
          vx: (Math.random() - 0.5) * (isFloating ? 8 : 10),
          vy: -(isFloating ? 6 + depth * 13 : 8 + depth * 18),
          size: isFloating ? 2.5 + depth * 9 : 3 + depth * 14,
          alpha: isFloating ? 0.1 + depth * 0.24 : 0.08 + depth * 0.22
        })
        break

      case 'melancholic':
        // Delicate nocturnal rain streaks angled across glass.
        particles.push({
          ...base,
          vx: isFloating ? -20 - depth * 22 : -28 - depth * 32,
          vy: isFloating ? 190 + depth * 220 : 260 + depth * 340,
          size: 0.7 + depth * 0.9,
          length: isFloating ? 10 + depth * 22 : 18 + depth * 42,
          alpha: isFloating ? 0.09 + depth * 0.2 : 0.06 + depth * 0.18
        })
        break

      case 'energetic':
        // Brisk kinetic light needles and sparks racing diagonally.
        particles.push({
          ...base,
          vx: isFloating ? 110 + depth * 210 : 140 + depth * 280,
          vy: -(isFloating ? 40 + depth * 80 : 55 + depth * 110),
          size: 1 + depth * (isFloating ? 1.3 : 1.6),
          length: isFloating ? 14 + depth * 32 : 20 + depth * 56,
          alpha: isFloating ? 0.1 + depth * 0.28 : 0.08 + depth * 0.28
        })
        break

      case 'happy':
        // Sunlit golden dust motes floating lazily in warm breeze.
        particles.push({
          ...base,
          vx: (isFloating ? 6 : 8) + Math.random() * (isFloating ? 10 : 14),
          vy: -((isFloating ? 4 : 5) + Math.random() * (isFloating ? 10 : 14)),
          size: isFloating ? 1.8 + depth * 6.5 : 2 + depth * 10,
          alpha: isFloating ? 0.12 + depth * 0.26 : 0.1 + depth * 0.25
        })
        break

      case 'dreamy':
        // Soft lunar mist orbs and tiny distant twinkling starlight.
        particles.push({
          ...base,
          vx: (Math.random() - 0.5) * (isFloating ? 9 : 12),
          vy: -((isFloating ? 3 : 4) + Math.random() * (isFloating ? 6 : 9)),
          size:
            i < count * 0.35
              ? isFloating
                ? 18 + depth * 28
                : 26 + depth * 58
              : 1.1 + depth * (isFloating ? 1.9 : 2.4),
          alpha:
            i < count * 0.35
              ? isFloating
                ? 0.045 + depth * 0.06
                : 0.025 + depth * 0.045
              : isFloating
                ? 0.18 + depth * 0.36
                : 0.14 + depth * 0.34
        })
        break

      case 'intense':
        // Rising crimson embers whipped upward with heat turbulence.
        particles.push({
          ...base,
          vx: (Math.random() - 0.35) * (isFloating ? 30 : 42),
          vy: -(isFloating ? 52 + depth * 105 : 65 + depth * 145),
          size: 1.0 + depth * (isFloating ? 2.1 : 2.8),
          length: isFloating ? 5 + depth * 12 : 7 + depth * 18,
          alpha: isFloating ? 0.16 + depth * 0.4 : 0.14 + depth * 0.38
        })
        break
    }
  }
  return particles
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  rotation: number
): void {
  const innerR = outerR * 0.36
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotation)
  ctx.beginPath()
  for (let p = 0; p < 8; p++) {
    const angle = (p * Math.PI) / 4
    const r = p % 2 === 0 ? outerR : innerR
    const px = Math.cos(angle) * r
    const py = Math.sin(angle) * r
    if (p === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

function drawComicStarburstPath(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  spikes: number,
  innerRatio: number
): void {
  ctx.beginPath()
  const total = spikes * 2
  for (let i = 0; i < total; i++) {
    const angle = (i / total) * Math.PI * 2
    const k = i % 2 === 0 ? 1 : innerRatio
    const px = Math.cos(angle) * rx * k
    const py = Math.sin(angle) * ry * k
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

const FLOATING_EDGE_MASK: CSSProperties = {
  maskImage:
    'radial-gradient(ellipse 50% 48% at 50% 50%, #000 32%, rgba(0, 0, 0, 0.5) 66%, transparent 97%)',
  WebkitMaskImage:
    'radial-gradient(ellipse 50% 48% at 50% 50%, #000 32%, rgba(0, 0, 0, 0.5) 66%, transparent 97%)'
}

/**
 * Six bespoke cinema-grade atmospheric effects layer — plus dedicated Gamer (neon synth grid,
 * RGB shards, diamond HUD shockwaves) and Cartoon (speed lines, cel-shaded stars, starburst pops)
 * modes — rendered cleanly across Player, Wallpaper, and Floating presentation modes.
 */
export function MoodAmbienceCanvas({
  moodId,
  variant,
  visualEffect = 'cinema',
  opacity = 1
}: MoodAmbienceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const moodRef = useRef<MoodId>(moodId)
  moodRef.current = moodId
  const effectRef = useRef<VisualEffectMode>(visualEffect)
  effectRef.current = visualEffect
  const opacityRef = useRef<number>(opacity)
  opacityRef.current = opacity

  const featuresRef = useRef(useMoodlyStore.getState().audioFeatures)
  useEffect(() => {
    return useMoodlyStore.subscribe((state) => {
      featuresRef.current = state.audioFeatures
    })
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

    let width = Math.max(1, canvas.clientWidth)
    let height = Math.max(1, canvas.clientHeight)
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)

    const resize = (nextW: number, nextH: number): void => {
      width = Math.max(1, Math.round(nextW))
      height = Math.max(1, Math.round(nextH))
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize(width, height)

    let activeMood = moodRef.current
    let activeEffect = effectRef.current
    let particles = createParticlesForMood(activeMood, width, height, variant, activeEffect)
    let fade = 0
    const ripples: BeatRipple[] = []
    let prevTransient = 0
    let lastBeatMs = 0
    let beatImpulse = 0
    let energySmooth = 0
    let brightnessSmooth = 0
    let crestSmooth = 0

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      resize(entry.contentRect.width, entry.contentRect.height)
      particles = createParticlesForMood(activeMood, width, height, variant, activeEffect)
    })
    observer.observe(canvas)

    let rafId = 0
    let lastNow = performance.now()
    let elapsed = 0

    const renderFrame = (now: number): void => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now
      elapsed += dt

      if (moodRef.current !== activeMood || effectRef.current !== activeEffect) {
        activeMood = moodRef.current
        activeEffect = effectRef.current
        particles = createParticlesForMood(activeMood, width, height, variant, activeEffect)
        ripples.length = 0
        fade = 0
      }

      fade = Math.min(1, fade + dt * 1.4)
      const [ar, ag, ab] = hexToRgb(MOOD_PROFILES[activeMood].palette.accent)
      const [ir, ig, ib] = hexToRgb(MOOD_PROFILES[activeMood].palette.ink)
      const {
        energy: rawEnergy,
        brightness: rawBrightness,
        transientStrength: rawTransient,
        bpm
      } = featuresRef.current
      const isFloating = variant === 'floating'

      // Smooth musical envelopes (sustained energy, tonal brightness, softened crest)
      // so visuals respond fluidly to the whole song instead of strobing on every peak.
      energySmooth +=
        (rawEnergy - energySmooth) * (1 - Math.exp(-dt * (rawEnergy > energySmooth ? 3.8 : 1.6)))
      brightnessSmooth += (rawBrightness - brightnessSmooth) * (1 - Math.exp(-dt * 2.8))
      const crestTarget = Math.min(1, rawTransient * 0.8)
      crestSmooth +=
        (crestTarget - crestSmooth) * (1 - Math.exp(-dt * (crestTarget > crestSmooth ? 6.5 : 2.5)))
      const energy = energySmooth
      const transientStrength = crestSmooth

      // Restrained musical-crest ripple trigger (>= 420ms cooldown) so waves breathe with phrases.
      const adaptiveThreshold = Math.max(0.38, energySmooth * 0.52)
      const isTransientPeak =
        rawTransient > adaptiveThreshold &&
        rawTransient > prevTransient + 0.08 &&
        now - lastBeatMs >= 420
      const isBpmFallback =
        bpm !== null &&
        bpm >= 55 &&
        bpm <= 210 &&
        energySmooth > 0.1 &&
        now - lastBeatMs >= (60000 / bpm) * 1.6

      if (isTransientPeak || isBpmFallback) {
        lastBeatMs = now
        const strength = isTransientPeak
          ? Math.min(0.82, Math.max(0.36, rawTransient * 0.85))
          : Math.min(0.55, Math.max(0.28, energySmooth * 0.7))
        beatImpulse = Math.max(beatImpulse, strength)

        if (!reducedMotion) {
          const maxRx = isFloating ? width * 0.44 : Math.min(width, height) * 0.56
          const maxRy = isFloating ? height * 0.42 : maxRx
          const speed =
            activeMood === 'intense' || activeMood === 'energetic'
              ? 1.25
              : activeMood === 'happy'
                ? 1.05
                : activeMood === 'melancholic'
                  ? 0.82
                  : 0.74
          ripples.push({ progress: 0, strength, maxRx, maxRy, speed })
          if (ripples.length > 3) {
            ripples.shift()
          }
        }
      }
      prevTransient = rawTransient
      beatImpulse *= Math.exp(-dt * 3.4)
      if (beatImpulse < 0.005) {
        beatImpulse = 0
      }

      const motionBoost = 1 + energySmooth * 0.65 + brightnessSmooth * 0.35 + beatImpulse * 0.35
      const opacityBoost = 1 + energySmooth * 0.32 + brightnessSmooth * 0.2 + beatImpulse * 0.24

      ctx.clearRect(0, 0, width, height)
      ctx.save()
      ctx.globalAlpha = fade * Math.max(0, Math.min(1, opacityRef.current))

      // Feathered ambient mood aura inside the transparent floating overlay so lyrics
      // feel immersed without creating a visible rectangular box or card.
      if (isFloating) {
        const pulse =
          activeMood === 'intense'
            ? 0.14 + energy * 0.09 + beatImpulse * 0.22
            : 0.12 + energy * 0.08 + beatImpulse * 0.15
        ctx.save()
        ctx.translate(width * 0.5, height * 0.52)
        ctx.scale(1, Math.max(0.28, (height * 0.48) / Math.max(1, width * 0.48)))
        if (activeEffect === 'gamer') {
          const g = ctx.createRadialGradient(-width * 0.14, 0, 0, 0, 0, width * 0.5)
          g.addColorStop(0, `rgba(0, 240, 255, ${Math.min(0.32, pulse * 1.15)})`)
          g.addColorStop(0.5, `rgba(255, 46, 147, ${Math.min(0.22, pulse * 0.85)})`)
          g.addColorStop(1, 'rgba(0, 0, 0, 0)')
          ctx.fillStyle = g
        } else if (activeEffect === 'cartoon') {
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, width * 0.48)
          g.addColorStop(0, `rgba(255, 221, 51, ${Math.min(0.32, pulse * 1.1)})`)
          g.addColorStop(0.55, `rgba(${ar}, ${ag}, ${ab}, ${Math.min(0.2, pulse * 0.65)})`)
          g.addColorStop(1, 'rgba(0, 0, 0, 0)')
          ctx.fillStyle = g
        } else {
          const aura = ctx.createRadialGradient(0, 0, 0, 0, 0, width * 0.48)
          aura.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${Math.min(0.4, pulse)})`)
          aura.addColorStop(0.55, `rgba(${ar}, ${ag}, ${ab}, ${Math.min(0.16, pulse * 0.38)})`)
          aura.addColorStop(1, 'rgba(0, 0, 0, 0)')
          ctx.fillStyle = aura
        }
        ctx.beginPath()
        ctx.arc(0, 0, width * 0.48, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }

      // Dedicated Gamer perspective neon cyber grid floor & horizon glow
      if (activeEffect === 'gamer' && !isFloating) {
        const horizonY = height * 0.62
        const gridAlpha = 0.22 + energy * 0.18 + beatImpulse * 0.22
        ctx.save()
        const horizonGlow = ctx.createLinearGradient(0, horizonY - 90, 0, horizonY + 30)
        horizonGlow.addColorStop(0, 'rgba(255, 46, 147, 0)')
        horizonGlow.addColorStop(0.65, `rgba(255, 46, 147, ${0.14 + beatImpulse * 0.12})`)
        horizonGlow.addColorStop(1, `rgba(0, 240, 255, ${0.18 + energy * 0.12})`)
        ctx.fillStyle = horizonGlow
        ctx.fillRect(0, horizonY - 90, width, 120)

        // Glowing horizon line
        ctx.strokeStyle = `rgba(0, 240, 255, ${Math.min(0.75, gridAlpha * 1.8)})`
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(0, horizonY)
        ctx.lineTo(width, horizonY)
        ctx.stroke()

        // Perspective receding vertical lines
        ctx.strokeStyle = `rgba(0, 240, 255, ${gridAlpha * 0.75})`
        ctx.lineWidth = 1
        const centerX = width * 0.5
        for (let col = -8; col <= 8; col++) {
          const topX = centerX + col * (width * 0.032)
          const botX = centerX + col * (width * 0.14)
          ctx.beginPath()
          ctx.moveTo(topX, horizonY)
          ctx.lineTo(botX, height)
          ctx.stroke()
        }

        // Scrolling horizontal perspective grid lines
        const rows = 9
        const speed = reducedMotion ? 0 : elapsed * (0.65 + energy * 0.8 + beatImpulse * 0.4)
        ctx.strokeStyle = `rgba(255, 46, 147, ${gridAlpha * 0.85})`
        for (let row = 0; row < rows; row++) {
          const t = (row + (speed % 1)) / rows
          const persp = t * t
          const y = horizonY + persp * (height - horizonY)
          ctx.beginPath()
          ctx.moveTo(0, y)
          ctx.lineTo(width, y)
          ctx.stroke()
        }
        ctx.restore()
      }

      // Dedicated Cartoon anime/manga radial speed lines around perimeter
      if (activeEffect === 'cartoon') {
        const lineCount = isFloating ? 16 : 26
        const centerX = width * 0.5
        const centerY = height * 0.5
        const maxDist = Math.hypot(width, height) * 0.56
        const innerR = (isFloating ? 0.34 : 0.38) * maxDist
        const speedAlpha = (isFloating ? 0.14 : 0.16) + energy * 0.14 + beatImpulse * 0.24
        ctx.save()
        for (let i = 0; i < lineCount; i++) {
          const wobble = Math.sin(elapsed * 5.2 + i * 2.1) * 0.04
          const angle = (i / lineCount) * Math.PI * 2 + wobble
          const r0 = innerR + ((i * 37) % 19) * (isFloating ? 1.5 : 3.2) - beatImpulse * 22
          const r1 = maxDist
          ctx.strokeStyle =
            i % 3 === 0
              ? `rgba(255, 221, 51, ${Math.min(0.6, speedAlpha)})`
              : i % 3 === 1
                ? `rgba(${ar}, ${ag}, ${ab}, ${Math.min(0.55, speedAlpha * 0.85)})`
                : `rgba(11, 11, 18, ${Math.min(0.55, speedAlpha * 0.9)})`
          ctx.lineWidth = (i % 4 === 0 ? 3.2 : 1.7) * (1 + beatImpulse * 0.5)
          ctx.beginPath()
          ctx.moveTo(centerX + Math.cos(angle) * r0, centerY + Math.sin(angle) * r0)
          ctx.lineTo(centerX + Math.cos(angle) * r1, centerY + Math.sin(angle) * r1)
          ctx.stroke()
        }
        ctx.restore()
      }

      // Mood-styled / Effect-styled beat shockwaves expanding from behind the lyric.
      if (!reducedMotion && ripples.length > 0) {
        for (let r = ripples.length - 1; r >= 0; r--) {
          const ring = ripples[r]
          if (!ring) continue
          ring.progress += dt * ring.speed
          if (ring.progress >= 1) {
            ripples.splice(r, 1)
            continue
          }
          const eased = 1 - Math.pow(1 - ring.progress, 2.4)
          const fadeOut = Math.pow(1 - ring.progress, 1.55)
          const rx = Math.max(12, ring.maxRx * (0.28 + eased * 0.72))
          const ry = Math.max(8, ring.maxRy * (0.3 + eased * 0.7))
          const ringAlpha = ring.strength * fadeOut * (isFloating ? 0.36 : 0.24)

          ctx.save()
          ctx.translate(width * 0.5, height * 0.52)

          if (activeEffect === 'gamer') {
            // Sharp diamond neon HUD shockwave frames (cyan + magenta)
            const drawDiamond = (scaleX: number, scaleY: number): void => {
              ctx.beginPath()
              ctx.moveTo(0, -scaleY)
              ctx.lineTo(scaleX, 0)
              ctx.lineTo(0, scaleY)
              ctx.lineTo(-scaleX, 0)
              ctx.closePath()
              ctx.stroke()
            }
            ctx.strokeStyle = `rgba(0, 240, 255, ${ringAlpha * 1.45})`
            ctx.lineWidth = 2.2
            drawDiamond(rx * 1.05, ry * 1.05)

            ctx.strokeStyle = `rgba(255, 46, 147, ${ringAlpha * 1.25})`
            ctx.lineWidth = 1.6
            drawDiamond(rx * 0.9, ry * 0.9)
          } else if (activeEffect === 'cartoon') {
            // Bold comic ink-outlined starburst beat pop!
            drawComicStarburstPath(ctx, rx * 0.95, ry * 0.95, 12, 0.74)
            ctx.strokeStyle = `rgba(11, 11, 18, ${Math.min(0.85, ringAlpha * 2.1)})`
            ctx.lineWidth = 5.5
            ctx.stroke()
            ctx.strokeStyle = `rgba(255, 221, 51, ${Math.min(0.9, ringAlpha * 2.2)})`
            ctx.lineWidth = 2.6
            ctx.stroke()
          } else {
            const lineWidth =
              activeMood === 'intense'
                ? 3.2 * (1 - ring.progress * 0.45)
                : activeMood === 'energetic'
                  ? 2.6 * (1 - ring.progress * 0.4)
                  : activeMood === 'melancholic'
                    ? 1.5
                    : activeMood === 'dreamy'
                      ? 4.6
                      : 2.2

            ctx.scale(1, ry / rx)
            const strokeColor =
              activeMood === 'melancholic' || activeMood === 'dreamy'
                ? [ir, ig, ib]
                : [ar, ag, ab]
            // Soft outer bloom stroke for diffused cinema glow rather than a thin wire ring.
            ctx.strokeStyle = `rgba(${strokeColor[0]}, ${strokeColor[1]}, ${strokeColor[2]}, ${ringAlpha * 0.32})`
            ctx.lineWidth = lineWidth * 3.4
            ctx.beginPath()
            ctx.arc(0, 0, rx, 0, Math.PI * 2)
            ctx.stroke()

            ctx.strokeStyle = `rgba(${strokeColor[0]}, ${strokeColor[1]}, ${strokeColor[2]}, ${ringAlpha})`
            ctx.lineWidth = lineWidth
            ctx.beginPath()
            ctx.arc(0, 0, rx, 0, Math.PI * 2)
            ctx.stroke()

            if (activeMood === 'romantic' || activeMood === 'energetic' || activeMood === 'happy') {
              ctx.strokeStyle = `rgba(${ir}, ${ig}, ${ib}, ${ringAlpha * 0.38})`
              ctx.lineWidth = Math.max(0.9, lineWidth * 0.48)
              ctx.beginPath()
              ctx.arc(0, 0, rx * 0.86, 0, Math.PI * 2)
              ctx.stroke()
            }
          }
          ctx.restore()
        }
      }

      // Subtle mood-specific volumetric light washes (cinema mode only)
      if (activeEffect === 'cinema' && activeMood === 'happy') {
        ctx.save()
        const shaftCount = 3
        for (let s = 0; s < shaftCount; s++) {
          const sx = width * (0.2 + s * 0.3) + Math.sin(elapsed * 0.25 + s) * 28
          const beamHalfW = width * (isFloating ? 0.11 : 0.14)
          const tilt = width * 0.12
          ctx.save()
          ctx.translate(sx + tilt * 0.5, height * 0.5)
          ctx.rotate(-0.18)
          const grad = ctx.createLinearGradient(-beamHalfW, 0, beamHalfW, 0)
          grad.addColorStop(0, 'rgba(0, 0, 0, 0)')
          grad.addColorStop(
            0.5,
            `rgba(${ar}, ${ag}, ${ab}, ${(isFloating ? 0.075 : 0.065) * opacityBoost})`
          )
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
          ctx.fillStyle = grad
          ctx.fillRect(-beamHalfW, -height * 0.85, beamHalfW * 2, height * 1.7)
          ctx.restore()
        }
        ctx.restore()
      } else if (
        activeEffect === 'cinema' &&
        activeMood === 'intense' &&
        transientStrength > 0.18 &&
        !isFloating
      ) {
        const pulseGrad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.5,
          height * 0.15,
          width * 0.5,
          height * 0.5,
          Math.max(width, height) * 0.7
        )
        pulseGrad.addColorStop(0, 'rgba(0,0,0,0)')
        pulseGrad.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, ${Math.min(0.22, transientStrength * 0.28)})`)
        ctx.fillStyle = pulseGrad
        ctx.fillRect(0, 0, width, height)
      }

      const wrapPad = isFloating ? 24 : 80
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]
        if (!p) continue

        if (!reducedMotion) {
          p.phase += dt * (activeMood === 'intense' ? 2.8 : 1.0)
          const swayScale = isFloating ? 0.6 : 1
          const sway =
            activeMood === 'romantic' || activeMood === 'happy' || activeMood === 'dreamy'
              ? Math.sin(p.phase) * 14 * swayScale
              : activeMood === 'intense'
                ? Math.sin(p.phase * 1.9) * 28 * swayScale
                : 0
          p.x += (p.vx + sway) * dt * motionBoost
          p.y += p.vy * dt * motionBoost

          // Wrap seamlessly across edges
          if (p.y < -wrapPad) {
            p.y = height + wrapPad * 0.5
            p.x = Math.random() * width
          } else if (p.y > height + wrapPad) {
            p.y = -wrapPad * 0.6
            p.x = Math.random() * width
          }
          if (p.x < -wrapPad) p.x = width + wrapPad * 0.5
          if (p.x > width + wrapPad) p.x = -wrapPad * 0.5
        }

        const alpha = Math.min(0.92, p.alpha * opacityBoost)

        if (activeEffect === 'gamer') {
          const rgb = GAMER_NEON_PALETTE[p.variantIdx % 3] ?? GAMER_NEON_PALETTE[0]
          if (i % 3 === 0) {
            // Sharp vertical cyber data streak
            ctx.strokeStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.min(0.75, alpha * 0.85)})`
            ctx.lineWidth = 1.6
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x, p.y + p.length * (0.8 + energy * 0.6))
            ctx.stroke()
          } else {
            // Glowing pixel / diamond shard
            ctx.save()
            ctx.translate(p.x, p.y)
            ctx.rotate(Math.PI / 4)
            const s = p.size * (0.9 + beatImpulse * 0.35)
            ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.min(0.85, alpha)})`
            ctx.fillRect(-s * 0.5, -s * 0.5, s, s)
            ctx.restore()
          }
          continue
        }

        if (activeEffect === 'cartoon') {
          const rgb = CARTOON_POP_PALETTE[p.variantIdx % 3] ?? CARTOON_POP_PALETTE[0]
          const bounce = 0.88 + Math.sin(p.phase * 2.1) * 0.14 + beatImpulse * 0.28
          ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.min(0.95, alpha)})`
          ctx.strokeStyle = '#0B0B12'
          ctx.lineWidth = isFloating ? 1.8 : 2.2
          if (p.variantIdx === 2) {
            // Bold cel-shaded pop ring/bubble
            const r = p.size * 0.55 * bounce
            ctx.beginPath()
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
            ctx.fill()
            ctx.stroke()
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
            ctx.beginPath()
            ctx.arc(p.x - r * 0.32, p.y - r * 0.32, r * 0.22, 0, Math.PI * 2)
            ctx.fill()
          } else {
            // Bold outlined 4-point comic sparkle star
            drawFourPointStar(ctx, p.x, p.y, p.size * bounce, p.phase * 0.45)
          }
          continue
        }

        switch (activeMood) {
          case 'romantic': {
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size)
            g.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${alpha * 1.15})`)
            g.addColorStop(0.45, `rgba(${ir}, ${ig}, ${ib}, ${alpha * 0.25})`)
            g.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, 0)`)
            ctx.fillStyle = g
            ctx.beginPath()
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
            ctx.fill()
            break
          }

          case 'melancholic': {
            const dx = (p.vx / 480) * p.length
            const dy = (p.vy / 480) * p.length
            ctx.strokeStyle = `rgba(${ir}, ${ig}, ${ib}, ${alpha})`
            ctx.lineWidth = p.size
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x + dx, p.y + dy)
            ctx.stroke()
            break
          }

          case 'energetic': {
            const len = p.length * (1 + energy * 0.65)
            const dx = len * 0.92
            const dy = -len * 0.36
            ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${alpha})`
            ctx.lineWidth = p.size
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x + dx, p.y + dy)
            ctx.stroke()
            break
          }

          case 'happy': {
            const twinkle = 0.72 + Math.sin(p.phase * 1.4) * 0.28
            const r = p.size * twinkle
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
            g.addColorStop(0, `rgba(${ir}, ${ig}, ${ib}, ${alpha * 0.9})`)
            g.addColorStop(0.35, `rgba(${ar}, ${ag}, ${ab}, ${alpha * 0.55})`)
            g.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, 0)`)
            ctx.fillStyle = g
            ctx.beginPath()
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
            ctx.fill()
            break
          }

          case 'dreamy': {
            const isMistOrb = p.size > 16
            if (isMistOrb) {
              const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size)
              g.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${alpha * 1.3})`)
              g.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, 0)`)
              ctx.fillStyle = g
              ctx.beginPath()
              ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
              ctx.fill()
            } else {
              const twinkle = 0.5 + 0.5 * Math.sin(p.phase * 1.6)
              ctx.fillStyle = `rgba(${ir}, ${ig}, ${ib}, ${alpha * twinkle})`
              ctx.beginPath()
              ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
              ctx.fill()
            }
            break
          }

          case 'intense': {
            const trail = p.length * (0.9 + energy * 0.8)
            ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${alpha * 0.85})`
            ctx.lineWidth = p.size * 0.65
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x - p.vx * 0.045, p.y + trail)
            ctx.stroke()

            ctx.fillStyle = `rgba(255, 224, 210, ${alpha * 0.9})`
            ctx.beginPath()
            ctx.arc(p.x, p.y, p.size * 0.45, 0, Math.PI * 2)
            ctx.fill()
            break
          }
        }
      }

      ctx.restore()
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }

    rafId = window.requestAnimationFrame(renderFrame)

    return () => {
      window.cancelAnimationFrame(rafId)
      observer.disconnect()
    }
  }, [variant])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={variant === 'floating' ? FLOATING_EDGE_MASK : undefined}
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
    />
  )
}
