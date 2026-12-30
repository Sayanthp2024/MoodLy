import { useEffect, useRef, type CSSProperties } from 'react'
import { MOOD_PROFILES, type MoodId, type VisualEffectMode } from '@shared/index'
import { useMoodlyStore } from '../store/useMoodlyStore'
import {
  createGlassDroplets,
  drawCartoonBackdrop,
  drawDreamyBackdrop,
  drawEnergeticBackdrop,
  drawGamerBackdrop,
  drawHappyBackdrop,
  drawIntenseBackdrop,
  drawMelancholicBackdrop,
  drawRomanticBackdrop,
  type ShootingStar
} from './ambience/layers'
import { buildSpriteBank, hexToRgb } from './ambience/sprites'

export type MoodAmbienceVariant = 'player' | 'wallpaper' | 'floating'

interface MoodAmbienceCanvasProps {
  readonly moodId: MoodId
  readonly variant: MoodAmbienceVariant
  readonly visualEffect?: VisualEffectMode
  readonly intensity?: number
  readonly opacity?: number
}

const GAMER_NEON_PALETTE = [
  [0, 240, 255],
  [255, 46, 147],
  [124, 255, 107]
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
    return Array.from({ length: count }, (_, i) => {
      const depth = 0.35 + Math.random() * 0.65
      return {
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
      }
    })
  }

  if (visualEffect === 'cartoon') {
    const count = Math.round(32 * densityScale)
    return Array.from({ length: count }, (_, i) => {
      const depth = 0.35 + Math.random() * 0.65
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * (isFloating ? 16 : 24),
        vy: -(isFloating ? 12 + depth * 24 : 18 + depth * 36),
        size: isFloating ? 12 + depth * 16 : 18 + depth * 28,
        length: 0,
        alpha: 0.72 + depth * 0.24,
        phase: Math.random() * Math.PI * 2,
        depth,
        variantIdx: i % 4
      }
    })
  }

  const count = (() => {
    switch (moodId) {
      case 'melancholic':
        return Math.round(95 * densityScale)
      case 'romantic':
        return Math.round(42 * densityScale)
      case 'energetic':
        return Math.round(58 * densityScale)
      case 'happy':
        return Math.round(48 * densityScale)
      case 'dreamy':
        return Math.round(38 * densityScale)
      case 'intense':
        return Math.round(74 * densityScale)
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
        particles.push({
          ...base,
          vx: (Math.random() - 0.5) * (isFloating ? 8 : 10),
          vy: -(isFloating ? 6 + depth * 13 : 8 + depth * 18),
          size: isFloating ? 7 + depth * 18 : 10 + depth * 28,
          alpha: isFloating ? 0.14 + depth * 0.26 : 0.12 + depth * 0.24
        })
        break
      case 'melancholic':
        particles.push({
          ...base,
          vx: isFloating ? -20 - depth * 22 : -28 - depth * 32,
          vy: isFloating ? 190 + depth * 220 : 260 + depth * 340,
          size: 0.7 + depth * 0.9,
          length: isFloating ? 10 + depth * 22 : 18 + depth * 42,
          alpha: isFloating ? 0.1 + depth * 0.2 : 0.07 + depth * 0.18
        })
        break
      case 'energetic':
        particles.push({
          ...base,
          vx: (isFloating ? 110 + depth * 210 : 140 + depth * 280) * (i % 5 === 0 ? 1.45 : 1),
          vy: -(isFloating ? 40 + depth * 80 : 55 + depth * 110),
          size: i % 5 === 0 ? 2.4 + depth * 1.8 : 1 + depth * (isFloating ? 1.3 : 1.6),
          length: (isFloating ? 14 + depth * 32 : 20 + depth * 56) * (i % 5 === 0 ? 1.4 : 1),
          alpha: isFloating ? 0.12 + depth * 0.28 : 0.1 + depth * 0.3
        })
        break
      case 'happy':
        particles.push({
          ...base,
          vx: (isFloating ? 6 : 8) + Math.random() * (isFloating ? 10 : 14),
          vy: -((isFloating ? 4 : 5) + Math.random() * (isFloating ? 10 : 14)),
          size: i % 4 === 0 ? (isFloating ? 14 + depth * 20 : 24 + depth * 34) : isFloating ? 6 + depth * 12 : 9 + depth * 18,
          alpha: i % 4 === 0 ? 0.26 + depth * 0.22 : isFloating ? 0.18 + depth * 0.28 : 0.14 + depth * 0.28
        })
        break
      case 'dreamy':
        particles.push({
          ...base,
          vx: (Math.random() - 0.5) * (isFloating ? 9 : 12),
          vy: -((isFloating ? 3 : 4) + Math.random() * (isFloating ? 6 : 9)),
          size: i < count * 0.35 ? (isFloating ? 38 + depth * 54 : 58 + depth * 110) : 1.2 + depth * (isFloating ? 2.0 : 2.6),
          alpha: i < count * 0.35 ? (isFloating ? 0.08 + depth * 0.1 : 0.06 + depth * 0.09) : isFloating ? 0.2 + depth * 0.38 : 0.16 + depth * 0.36
        })
        break
      case 'intense':
        particles.push({
          ...base,
          vx: (Math.random() - 0.35) * (isFloating ? 30 : 42),
          vy: -(i % 6 === 0 ? 28 + depth * 45 : isFloating ? 52 + depth * 105 : 65 + depth * 145),
          size: i % 6 === 0 ? 3 + depth * 4 : 1.0 + depth * (isFloating ? 2.1 : 2.8),
          length: isFloating ? 5 + depth * 12 : 7 + depth * 18,
          alpha: i % 6 === 0 ? 0.22 + depth * 0.24 : isFloating ? 0.16 + depth * 0.42 : 0.14 + depth * 0.4
        })
        break
    }
  }
  return particles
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
 * Multi-layer cinema-grade atmospheric engine across Player, Wallpaper, and Floating modes.
 * Uses cached offscreen sprite stamps to avoid per-particle gradient allocations every frame,
 * dual-stage low-pass musical envelopes (energy, brightness, softened crest), and clean idle/
 * reduced-motion handling.
 */
export function MoodAmbienceCanvas({
  moodId,
  variant,
  visualEffect = 'cinema',
  intensity = 0.78,
  opacity = 1
}: MoodAmbienceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const moodRef = useRef<MoodId>(moodId)
  moodRef.current = moodId
  const effectRef = useRef<VisualEffectMode>(visualEffect)
  effectRef.current = visualEffect
  const intensityRef = useRef<number>(intensity)
  intensityRef.current = intensity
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
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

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
    let sprites = buildSpriteBank(activeMood)
    let particles = createParticlesForMood(activeMood, width, height, variant, activeEffect)
    let droplets = createGlassDroplets(width, height, variant === 'wallpaper' ? 16 : 11)
    let shootingStar: ShootingStar | null = null
    let fade = 0
    const ripples: BeatRipple[] = []
    let prevTransient = 0
    let lastBeatMs = 0
    let beatImpulse = 0
    let energySmooth = 0
    let brightnessSmooth = 0
    let crestSmooth = 0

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
        sprites = buildSpriteBank(activeMood)
        particles = createParticlesForMood(activeMood, width, height, variant, activeEffect)
        droplets = createGlassDroplets(width, height, variant === 'wallpaper' ? 16 : 11)
        shootingStar = null
        ripples.length = 0
        fade = 0
      }

      fade = reducedMotion ? 1 : Math.min(1, fade + dt * 1.4)
      const activeIntensity = Math.max(0.25, Math.min(1, intensityRef.current))
      const [ar, ag, ab] = hexToRgb(MOOD_PROFILES[activeMood].palette.accent)
      const [ir, ig, ib] = hexToRgb(MOOD_PROFILES[activeMood].palette.ink)
      const {
        energy: rawEnergy,
        brightness: rawBrightness,
        transientStrength: rawTransient,
        bpm
      } = featuresRef.current
      const isFloating = variant === 'floating'

      energySmooth +=
        (rawEnergy - energySmooth) * (1 - Math.exp(-dt * (rawEnergy > energySmooth ? 3.8 : 1.6)))
      brightnessSmooth += (rawBrightness - brightnessSmooth) * (1 - Math.exp(-dt * 2.8))
      const crestTarget = Math.min(1, rawTransient * 0.8)
      crestSmooth +=
        (crestTarget - crestSmooth) * (1 - Math.exp(-dt * (crestTarget > crestSmooth ? 6.5 : 2.5)))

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

      if (!reducedMotion && (isTransientPeak || isBpmFallback)) {
        lastBeatMs = now
        const strength = isTransientPeak
          ? Math.min(0.82, Math.max(0.36, rawTransient * 0.85))
          : Math.min(0.55, Math.max(0.28, energySmooth * 0.7))
        beatImpulse = Math.max(beatImpulse, strength)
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
        if (ripples.length > 3) ripples.shift()
      }
      prevTransient = rawTransient
      beatImpulse *= Math.exp(-dt * 3.4)
      if (beatImpulse < 0.005) beatImpulse = 0

      const motionBoost = 1 + energySmooth * 0.65 + brightnessSmooth * 0.35 + beatImpulse * 0.35
      const opacityBoost =
        (1 + energySmooth * 0.32 + brightnessSmooth * 0.2 + beatImpulse * 0.24) * activeIntensity

      ctx.clearRect(0, 0, width, height)
      ctx.save()
      ctx.globalAlpha = fade * Math.max(0, Math.min(1, opacityRef.current))

      // Feathered ambient mood aura inside transparent Floating Mode
      if (isFloating) {
        const pulse =
          (activeMood === 'intense'
            ? 0.14 + energySmooth * 0.09 + beatImpulse * 0.2
            : 0.12 + energySmooth * 0.08 + beatImpulse * 0.14) * activeIntensity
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

      // Layer 1: Bespoke multi-layer backdrop atmosphere per mood / effect
      const layerCtx = {
        ctx,
        width,
        height,
        elapsed,
        energy: energySmooth,
        brightness: brightnessSmooth,
        crest: crestSmooth,
        beatImpulse,
        intensity: activeIntensity,
        isFloating,
        reducedMotion,
        ar,
        ag,
        ab,
        ir,
        ig,
        ib
      }

      if (activeEffect === 'gamer') {
        drawGamerBackdrop(layerCtx)
      } else if (activeEffect === 'cartoon') {
        drawCartoonBackdrop(layerCtx)
      } else {
        switch (activeMood) {
          case 'romantic':
            drawRomanticBackdrop(layerCtx)
            break
          case 'melancholic':
            drawMelancholicBackdrop(layerCtx, droplets, dt)
            break
          case 'energetic':
            drawEnergeticBackdrop(layerCtx)
            break
          case 'happy':
            drawHappyBackdrop(layerCtx)
            break
          case 'dreamy':
            shootingStar = drawDreamyBackdrop(layerCtx, shootingStar, dt)
            break
          case 'intense':
            drawIntenseBackdrop(layerCtx)
            break
        }
      }

      // Layer 2: Phrase-crest shockwave ripples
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
          const ringAlpha = ring.strength * fadeOut * (isFloating ? 0.36 : 0.24) * activeIntensity

          ctx.save()
          ctx.translate(width * 0.5, height * 0.52)

          if (activeEffect === 'gamer') {
            const drawDiamond = (sx: number, sy: number): void => {
              ctx.beginPath()
              ctx.moveTo(0, -sy)
              ctx.lineTo(sx, 0)
              ctx.lineTo(0, sy)
              ctx.lineTo(-sx, 0)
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
            const sc =
              activeMood === 'melancholic' || activeMood === 'dreamy'
                ? [ir, ig, ib]
                : [ar, ag, ab]
            ctx.strokeStyle = `rgba(${sc[0]}, ${sc[1]}, ${sc[2]}, ${ringAlpha * 0.32})`
            ctx.lineWidth = lineWidth * 3.4
            ctx.beginPath()
            ctx.arc(0, 0, rx, 0, Math.PI * 2)
            ctx.stroke()

            ctx.strokeStyle = `rgba(${sc[0]}, ${sc[1]}, ${sc[2]}, ${ringAlpha})`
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

      // Layer 3: Pre-rendered sprite particles & delicate constellation links
      const wrapPad = isFloating ? 24 : 80
      const dreamyStars: Particle[] = []

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]
        if (!p) continue

        if (!reducedMotion) {
          p.phase += dt * (activeMood === 'intense' ? 2.8 : 1.0)
          const swayScale = isFloating ? 0.6 : 1
          const sway =
            activeEffect === 'cinema' &&
            (activeMood === 'romantic' || activeMood === 'happy' || activeMood === 'dreamy')
              ? Math.sin(p.phase) * 14 * swayScale
              : activeEffect === 'cinema' && activeMood === 'intense'
                ? Math.sin(p.phase * 1.9) * 28 * swayScale
                : activeEffect === 'cartoon'
                  ? Math.sin(p.phase * 1.6) * 12 * swayScale
                  : 0
          p.x += (p.vx + sway) * dt * motionBoost
          p.y += p.vy * dt * motionBoost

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

        const alpha = Math.min(0.95, p.alpha * opacityBoost)

        if (activeEffect === 'gamer') {
          const rgb = GAMER_NEON_PALETTE[p.variantIdx % 3] ?? GAMER_NEON_PALETTE[0]
          if (i % 3 === 0) {
            ctx.strokeStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.min(0.75, alpha * 0.85)})`
            ctx.lineWidth = 1.6
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x, p.y + p.length * (0.8 + energySmooth * 0.6))
            ctx.stroke()
          } else {
            ctx.save()
            ctx.translate(p.x, p.y)
            ctx.rotate(Math.PI / 4)
            const s = p.size * (0.9 + beatImpulse * 0.35)
            ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.min(0.88, alpha)})`
            ctx.fillRect(-s * 0.5, -s * 0.5, s, s)
            ctx.restore()
          }
          continue
        }

        if (activeEffect === 'cartoon') {
          const squash = 1 + Math.sin(p.phase * 2.2) * (0.08 + energySmooth * 0.14)
          const invSquash = 1 / squash
          const spriteSize = p.size * (0.92 + beatImpulse * 0.2)
          ctx.save()
          ctx.globalAlpha = Math.min(0.96, alpha) * fade * opacityRef.current
          ctx.translate(p.x, p.y)
          if (p.variantIdx === 3) {
            // Playful tiny comic lightning zig-zag accent
            const z = spriteSize * 0.28
            ctx.rotate(Math.sin(p.phase) * 0.22)
            ctx.scale(squash, invSquash)
            ctx.fillStyle = '#FFDD33'
            ctx.strokeStyle = '#0B0B12'
            ctx.lineWidth = 2
            ctx.beginPath()
            ctx.moveTo(-z * 0.3, -z)
            ctx.lineTo(z * 0.6, -z)
            ctx.lineTo(0, -z * 0.1)
            ctx.lineTo(z * 0.7, -z * 0.1)
            ctx.lineTo(-z * 0.5, z)
            ctx.lineTo(-z * 0.1, z * 0.15)
            ctx.lineTo(-z * 0.7, z * 0.15)
            ctx.closePath()
            ctx.fill()
            ctx.stroke()
          } else if (p.variantIdx === 2) {
            const stamp = sprites.comicBubbles[i % sprites.comicBubbles.length]
            ctx.scale(squash, invSquash)
            if (stamp) ctx.drawImage(stamp, -spriteSize * 0.5, -spriteSize * 0.5, spriteSize, spriteSize)
          } else {
            const stamp = sprites.comicStars[i % sprites.comicStars.length]
            ctx.rotate(p.phase * 0.4)
            ctx.scale(squash, squash)
            if (stamp) ctx.drawImage(stamp, -spriteSize * 0.5, -spriteSize * 0.5, spriteSize, spriteSize)
          }
          ctx.restore()
          continue
        }

        switch (activeMood) {
          case 'romantic': {
            ctx.save()
            ctx.globalAlpha = Math.min(0.72, alpha) * fade * opacityRef.current
            ctx.drawImage(sprites.bokeh, p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size)
            ctx.restore()
            break
          }
          case 'melancholic': {
            const dx = (p.vx / 480) * p.length
            const dy = (p.vy / 480) * p.length
            ctx.strokeStyle = `rgba(${ir}, ${ig}, ${ib}, ${Math.min(0.65, alpha)})`
            ctx.lineWidth = p.size
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x + dx, p.y + dy)
            ctx.stroke()
            break
          }
          case 'energetic': {
            const len = p.length * (1 + energySmooth * 0.55)
            const dx = len * 0.92
            const dy = -len * 0.36
            ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${Math.min(0.78, alpha)})`
            ctx.lineWidth = p.size
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x + dx, p.y + dy)
            ctx.stroke()
            break
          }
          case 'happy': {
            const twinkle = 0.78 + Math.sin(p.phase * 1.4) * 0.22
            const drawSize = p.size * twinkle
            const stamp = i % 4 === 0 ? sprites.haloRing : sprites.goldDust
            ctx.save()
            ctx.globalAlpha = Math.min(0.72, alpha) * fade * opacityRef.current
            ctx.drawImage(stamp, p.x - drawSize * 0.5, p.y - drawSize * 0.5, drawSize, drawSize)
            ctx.restore()
            break
          }
          case 'dreamy': {
            if (p.size > 24) {
              ctx.save()
              ctx.globalAlpha = Math.min(0.62, alpha) * fade * opacityRef.current
              ctx.drawImage(sprites.mistOrb, p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size)
              ctx.restore()
            } else {
              dreamyStars.push(p)
              const twinkle = 0.5 + 0.5 * Math.sin(p.phase * 1.6)
              ctx.fillStyle = `rgba(${ir}, ${ig}, ${ib}, ${Math.min(0.82, alpha * twinkle)})`
              ctx.beginPath()
              ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
              ctx.fill()
            }
            break
          }
          case 'intense': {
            if (i % 6 === 0) {
              // Foreground darker depth-of-field ash fleck
              ctx.fillStyle = `rgba(92, 18, 24, ${Math.min(0.62, alpha)})`
              ctx.beginPath()
              ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2)
              ctx.fill()
            } else {
              // Soft glowing crimson ember halo + warm ember core (no line trails)
              const haloSize = p.size * (6.0 + energySmooth * 2.2)
              ctx.save()
              ctx.globalAlpha = Math.min(0.65, alpha * 0.8) * fade * opacityRef.current
              ctx.drawImage(
                sprites.bokeh,
                p.x - haloSize * 0.5,
                p.y - haloSize * 0.5,
                haloSize,
                haloSize
              )
              ctx.restore()
              ctx.fillStyle = `rgba(255, 224, 210, ${Math.min(0.92, alpha * 0.9)})`
              ctx.beginPath()
              ctx.arc(p.x, p.y, Math.max(0.9, p.size * 0.55), 0, Math.PI * 2)
              ctx.fill()
            }
            break
          }
        }
      }

      // Faint constellation hairline links connecting nearby Dreamy star motes
      if (activeEffect === 'cinema' && activeMood === 'dreamy' && dreamyStars.length > 1) {
        const linkDist = isFloating ? 82 : 128
        ctx.lineWidth = 0.8
        for (let a = 0; a < dreamyStars.length; a++) {
          const sa = dreamyStars[a]
          if (!sa) continue
          for (let b = a + 1; b < dreamyStars.length; b++) {
            const sb = dreamyStars[b]
            if (!sb) continue
            const dist = Math.hypot(sa.x - sb.x, sa.y - sb.y)
            if (dist < linkDist) {
              const lineAlpha = (1 - dist / linkDist) * 0.2 * activeIntensity
              ctx.strokeStyle = `rgba(${ir}, ${ig}, ${ib}, ${lineAlpha})`
              ctx.beginPath()
              ctx.moveTo(sa.x, sa.y)
              ctx.lineTo(sb.x, sb.y)
              ctx.stroke()
            }
          }
        }
      }

      ctx.restore()
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      resize(entry.contentRect.width, entry.contentRect.height)
      particles = createParticlesForMood(activeMood, width, height, variant, activeEffect)
      droplets = createGlassDroplets(width, height, variant === 'wallpaper' ? 16 : 11)
      if (reducedMotion) {
        renderFrame(performance.now())
      }
    })
    observer.observe(canvas)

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
