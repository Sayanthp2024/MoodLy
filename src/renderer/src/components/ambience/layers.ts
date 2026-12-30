export interface LayerContext {
  readonly ctx: CanvasRenderingContext2D
  readonly width: number
  readonly height: number
  readonly elapsed: number
  readonly energy: number
  readonly brightness: number
  readonly crest: number
  readonly beatImpulse: number
  readonly intensity: number
  readonly isFloating: boolean
  readonly reducedMotion: boolean
  readonly ar: number
  readonly ag: number
  readonly ab: number
  readonly ir: number
  readonly ig: number
  readonly ib: number
}

export interface GlassDroplet {
  x: number
  y: number
  speed: number
  size: number
  trailLen: number
  wobblePhase: number
}

export interface ShootingStar {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
}

export function createGlassDroplets(width: number, height: number, count: number): GlassDroplet[] {
  const list: GlassDroplet[] = []
  for (let i = 0; i < count; i++) {
    list.push({
      x: Math.random() * width,
      y: Math.random() * height,
      speed: 14 + Math.random() * 28,
      size: 1.4 + Math.random() * 2.2,
      trailLen: 26 + Math.random() * 68,
      wobblePhase: Math.random() * Math.PI * 2
    })
  }
  return list
}

export function drawRomanticBackdrop(s: LayerContext): void {
  const { ctx, width, height, elapsed, energy, brightness, intensity, ar, ag, ab, isFloating } = s
  const scale = intensity * (isFloating ? 0.6 : 1)

  // Warm breathing candlelit corner blooms (rose + soft amber)
  const breathA = 0.08 + Math.sin(elapsed * 0.48) * 0.02 + energy * 0.05
  const breathB = 0.065 + Math.cos(elapsed * 0.39) * 0.018 + brightness * 0.04
  const rA = Math.max(width, height) * (isFloating ? 0.38 : 0.48)

  const g1 = ctx.createRadialGradient(width * 0.14, height * 0.82, 0, width * 0.14, height * 0.82, rA)
  g1.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${breathA * scale * 1.4})`)
  g1.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g1
  ctx.fillRect(0, 0, width, height)

  const g2 = ctx.createRadialGradient(width * 0.88, height * 0.18, 0, width * 0.88, height * 0.18, rA * 0.9)
  g2.addColorStop(0, `rgba(255, 178, 128, ${breathB * scale * 1.3})`)
  g2.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g2
  ctx.fillRect(0, 0, width, height)

  // Soft feathered silk light-leak waves drifting gently behind lyrics (no hard stroke edges)
  const ribbons = isFloating ? 1 : 2
  ctx.save()
  for (let i = 0; i < ribbons; i++) {
    const cx = width * (0.34 + i * 0.32) + Math.sin(elapsed * 0.28 + i * 1.9) * 54
    const cy = height * (0.38 + i * 0.28) + Math.cos(elapsed * 0.34 + i) * 24
    const rw = width * (isFloating ? 0.38 : 0.44)
    const rh = (isFloating ? 28 : 54) * (0.9 + brightness * 0.2)
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate((i === 0 ? -0.07 : 0.05) + Math.sin(elapsed * 0.22 + i) * 0.025)
    ctx.scale(1, rh / Math.max(1, rw))
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rw)
    grad.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${(0.11 + energy * 0.06) * scale})`)
    grad.addColorStop(0.55, `rgba(255, 196, 152, ${(0.045 + brightness * 0.03) * scale})`)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(0, 0, rw, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}

export function drawMelancholicBackdrop(
  s: LayerContext,
  droplets: GlassDroplet[],
  dt: number
): void {
  const { ctx, width, height, elapsed, energy, crest, intensity, ar, ag, ab, ir, ig, ib, isFloating, reducedMotion } = s

  // Cool drifting low horizon mist band
  const mistY = height * (isFloating ? 0.72 : 0.78)
  const mistGrad = ctx.createLinearGradient(0, mistY - 60, 0, height)
  mistGrad.addColorStop(0, 'rgba(0,0,0,0)')
  mistGrad.addColorStop(0.65, `rgba(${ar}, ${ag}, ${ab}, ${(0.07 + energy * 0.04) * intensity})`)
  mistGrad.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, ${(0.12 + energy * 0.05) * intensity})`)
  ctx.fillStyle = mistGrad
  ctx.fillRect(0, mistY - 60, width, height - mistY + 60)

  // Subtle cool distant lightning breath on strong crests
  if (!isFloating && crest > 0.62) {
    const flash = Math.min(0.08, (crest - 0.62) * 0.22) * intensity
    ctx.fillStyle = `rgba(${ir}, ${ig}, ${ib}, ${flash})`
    ctx.fillRect(0, 0, width, height)
  }

  if (isFloating) {
    return
  }

  // Sliding vertical window-glass water droplets leaving delicate moisture trails
  ctx.save()
  for (let i = 0; i < droplets.length; i++) {
    const d = droplets[i]
    if (!d) continue
    if (!reducedMotion) {
      d.wobblePhase += dt * 1.4
      d.y += d.speed * (0.85 + Math.sin(d.wobblePhase) * 0.35 + energy * 0.4) * dt
      d.x += Math.sin(d.wobblePhase * 0.7) * 2.4 * dt
      if (d.y - d.trailLen > height + 10) {
        d.y = -12
        d.x = Math.random() * width
      }
    }

    const trailGrad = ctx.createLinearGradient(d.x, d.y - d.trailLen, d.x, d.y)
    trailGrad.addColorStop(0, 'rgba(0,0,0,0)')
    trailGrad.addColorStop(1, `rgba(${ir}, ${ig}, ${ib}, ${0.14 * intensity})`)
    ctx.strokeStyle = trailGrad
    ctx.lineWidth = Math.max(0.8, d.size * 0.5)
    ctx.beginPath()
    ctx.moveTo(d.x, d.y - d.trailLen)
    ctx.lineTo(d.x, d.y)
    ctx.stroke()

    ctx.fillStyle = `rgba(${ir}, ${ig}, ${ib}, ${0.28 * intensity})`
    ctx.beginPath()
    ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2)
    ctx.fill()
  }

  // Faint rain-on-surface ripple glints hugging the lower glass edge
  const glintCount = 4
  for (let g = 0; g < glintCount; g++) {
    const phase = (elapsed * 0.55 + g * 0.37) % 1
    const gx = width * (0.14 + g * 0.24) + Math.sin(elapsed * 0.2 + g) * 18
    const gy = height - 22 - (g % 2) * 14
    const rx = 12 + phase * 42
    ctx.strokeStyle = `rgba(${ir}, ${ig}, ${ib}, ${(1 - phase) * 0.14 * intensity})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.ellipse(gx, gy, rx, rx * 0.22, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

export function drawEnergeticBackdrop(s: LayerContext): void {
  const { ctx, width, height, elapsed, energy, brightness, intensity, ar, ag, ab, isFloating } = s

  // Sweeping horizontal anamorphic lens-flare streaks reacting to energy swells
  const flareCount = isFloating ? 1 : 2
  ctx.save()
  for (let i = 0; i < flareCount; i++) {
    const fy = height * (0.28 + i * 0.44) + Math.sin(elapsed * 0.9 + i * 2.4) * 26
    const sweepX = ((elapsed * (0.18 + energy * 0.15) + i * 0.5) % 1.4) * width - width * 0.2
    const flareW = width * (0.42 + brightness * 0.18)
    const grad = ctx.createLinearGradient(sweepX - flareW * 0.5, fy, sweepX + flareW * 0.5, fy)
    grad.addColorStop(0, 'rgba(0,0,0,0)')
    grad.addColorStop(0.5, `rgba(${ar}, ${ag}, ${ab}, ${(0.12 + energy * 0.16) * intensity})`)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = grad
    ctx.fillRect(sweepX - flareW * 0.5, fy - 1.5, flareW, 3)
  }

  // Subtle horizon bass shimmer bars along bottom edge (Player / Wallpaper only)
  if (!isFloating) {
    const barCount = 28
    const step = width / barCount
    ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${(0.14 + energy * 0.16) * intensity})`
    for (let b = 0; b < barCount; b++) {
      const distNorm = Math.abs(b - (barCount - 1) * 0.5) / (barCount * 0.5)
      const wave = 0.35 + 0.65 * Math.sin(elapsed * 3.8 - distNorm * 3.2 + b * 0.35)
      const bh = (6 + energy * 34 + brightness * 10) * (1 - distNorm * 0.55) * Math.max(0.2, wave)
      ctx.fillRect(b * step + 2, height - bh, Math.max(2, step - 6), bh)
    }
  }
  ctx.restore()
}

export function drawHappyBackdrop(s: LayerContext): void {
  const { ctx, width, height, elapsed, energy, brightness, intensity, ar, ag, ab, isFloating } = s
  const opacityBoost = (1 + energy * 0.3 + brightness * 0.22) * intensity

  // Warm top-right golden sun haze flare
  if (!isFloating) {
    const sunR = Math.max(width, height) * 0.46
    const sun = ctx.createRadialGradient(width * 0.88, -height * 0.04, 0, width * 0.88, -height * 0.04, sunR)
    sun.addColorStop(0, `rgba(255, 232, 165, ${0.14 * opacityBoost})`)
    sun.addColorStop(0.5, `rgba(${ar}, ${ag}, ${ab}, ${0.055 * opacityBoost})`)
    sun.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = sun
    ctx.fillRect(0, 0, width, height)
  }

  // Feathered golden-hour volumetric shafts coupled to gentle breeze sway
  ctx.save()
  const swayAngle = -0.18 + Math.sin(elapsed * 0.22) * 0.025
  for (let i = 0; i < 3; i++) {
    const sx = width * (0.2 + i * 0.3) + Math.sin(elapsed * 0.25 + i) * 28
    const beamHalfW = width * (isFloating ? 0.11 : 0.14)
    const tilt = width * 0.12
    ctx.save()
    ctx.translate(sx + tilt * 0.5, height * 0.5)
    ctx.rotate(swayAngle)
    const grad = ctx.createLinearGradient(-beamHalfW, 0, beamHalfW, 0)
    grad.addColorStop(0, 'rgba(0,0,0,0)')
    grad.addColorStop(0.5, `rgba(${ar}, ${ag}, ${ab}, ${(isFloating ? 0.075 : 0.068) * opacityBoost})`)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = grad
    ctx.fillRect(-beamHalfW, -height * 0.85, beamHalfW * 2, height * 1.7)
    ctx.restore()
  }
  ctx.restore()
}

export function drawDreamyBackdrop(
  s: LayerContext,
  shootingStar: ShootingStar | null,
  dt: number
): ShootingStar | null {
  const { ctx, width, height, elapsed, energy, brightness, intensity, ar, ag, ab, ir, ig, ib, isFloating, reducedMotion } = s

  // Layered drifting aurora / nebula veil curtains (lavender, indigo, faint teal)
  ctx.save()
  const curtains = isFloating ? 1 : 2
  for (let c = 0; c < curtains; c++) {
    const yBase = height * (0.26 + c * 0.22)
    const wave = Math.sin(elapsed * 0.24 + c * 2.1) * (isFloating ? 20 : 48)
    const bandH = isFloating ? height * 0.36 : height * 0.32
    const grad = ctx.createLinearGradient(0, yBase - bandH * 0.5, 0, yBase + bandH * 0.5)
    const tint = c === 0 ? `${ar}, ${ag}, ${ab}` : '116, 188, 224'
    grad.addColorStop(0, 'rgba(0,0,0,0)')
    grad.addColorStop(0.5, `rgba(${tint}, ${(0.065 + brightness * 0.04 + energy * 0.025) * intensity})`)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.moveTo(0, yBase - bandH * 0.5)
    ctx.quadraticCurveTo(width * 0.5, yBase - bandH * 0.5 + wave, width, yBase - bandH * 0.4)
    ctx.lineTo(width, yBase + bandH * 0.5)
    ctx.quadraticCurveTo(width * 0.5, yBase + bandH * 0.5 + wave, 0, yBase + bandH * 0.4)
    ctx.closePath()
    ctx.fill()
  }

  // Occasional delicate shooting star gliding across upper sky (Player / Wallpaper)
  let nextStar = shootingStar
  if (!isFloating && !reducedMotion) {
    if (!nextStar && Math.random() < dt * 0.16) {
      nextStar = {
        x: Math.random() * width * 0.6,
        y: Math.random() * height * 0.32,
        vx: 280 + Math.random() * 140,
        vy: 95 + Math.random() * 55,
        life: 0,
        maxLife: 1.05 + Math.random() * 0.4
      }
    }
    if (nextStar) {
      nextStar.life += dt
      nextStar.x += nextStar.vx * dt
      nextStar.y += nextStar.vy * dt
      const t = nextStar.life / nextStar.maxLife
      if (t >= 1) {
        nextStar = null
      } else {
        const alpha = Math.sin(t * Math.PI) * 0.62 * intensity
        const tailLen = 92
        const tailX = nextStar.x - (nextStar.vx / 340) * tailLen
        const tailY = nextStar.y - (nextStar.vy / 340) * tailLen
        const sg = ctx.createLinearGradient(tailX, tailY, nextStar.x, nextStar.y)
        sg.addColorStop(0, 'rgba(0,0,0,0)')
        sg.addColorStop(1, `rgba(${ir}, ${ig}, ${ib}, ${alpha})`)
        ctx.strokeStyle = sg
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.moveTo(tailX, tailY)
        ctx.lineTo(nextStar.x, nextStar.y)
        ctx.stroke()
      }
    }
  }
  ctx.restore()
  return nextStar
}

export function drawIntenseBackdrop(s: LayerContext): void {
  const { ctx, width, height, elapsed, energy, crest, intensity, ar, ag, ab, isFloating } = s

  // Deep chromatic vignette heat-glow synced to sustained bass energy
  const heatAlpha = Math.min(0.32, (0.1 + energy * 0.14 + crest * 0.12) * intensity)
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.18,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  )
  vig.addColorStop(0, 'rgba(0,0,0,0)')
  vig.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, ${isFloating ? heatAlpha * 0.55 : heatAlpha})`)
  ctx.fillStyle = vig
  ctx.fillRect(0, 0, width, height)

  // Rolling low-lying ember smoke / heat haze along bottom edge
  if (!isFloating) {
    const hazeH = height * 0.28
    const shift = Math.sin(elapsed * 0.6) * 60
    const haze = ctx.createLinearGradient(0, height - hazeH, 0, height)
    haze.addColorStop(0, 'rgba(0,0,0,0)')
    haze.addColorStop(0.55, `rgba(${ar}, ${ag}, ${ab}, ${(0.07 + energy * 0.08) * intensity})`)
    haze.addColorStop(1, `rgba(22, 6, 8, ${(0.22 + energy * 0.1) * intensity})`)
    ctx.fillStyle = haze
    ctx.beginPath()
    ctx.moveTo(0, height)
    ctx.lineTo(0, height - hazeH * 0.65)
    ctx.quadraticCurveTo(width * 0.3 + shift, height - hazeH * 1.1, width * 0.6, height - hazeH * 0.7)
    ctx.quadraticCurveTo(width * 0.85 - shift * 0.5, height - hazeH * 0.35, width, height - hazeH * 0.75)
    ctx.lineTo(width, height)
    ctx.closePath()
    ctx.fill()
  }
}

let cachedSynthSun: { size: number; canvas: HTMLCanvasElement } | null = null

function getSynthSunCanvas(sunR: number): HTMLCanvasElement {
  const size = Math.max(64, Math.round(sunR * 2.2))
  if (cachedSynthSun && Math.abs(cachedSynthSun.size - size) < 4) {
    return cachedSynthSun.canvas
  }
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const sctx = c.getContext('2d')
  if (sctx) {
    const cx = size * 0.5
    const cy = size * 0.54
    const r = size * 0.45
    sctx.save()
    sctx.beginPath()
    sctx.arc(cx, cy, r, Math.PI, Math.PI * 2)
    sctx.closePath()
    sctx.clip()

    const sunGrad = sctx.createLinearGradient(cx, cy - r, cx, cy)
    sunGrad.addColorStop(0, 'rgba(255, 224, 92, 0.52)')
    sunGrad.addColorStop(0.55, 'rgba(255, 46, 147, 0.42)')
    sunGrad.addColorStop(1, 'rgba(0, 240, 255, 0.26)')
    sctx.fillStyle = sunGrad
    sctx.fillRect(cx - r, cy - r, r * 2, r)

    sctx.globalCompositeOperation = 'destination-out'
    for (let band = 0; band < 5; band++) {
      const by = cy - r * (0.08 + band * 0.12)
      const bh = Math.max(2, (2 + (4 - band) * 1.4) * (size / 260))
      sctx.fillRect(cx - r, by, r * 2, bh)
    }
    sctx.restore()
  }
  cachedSynthSun = { size, canvas: c }
  return c
}

export function drawGamerBackdrop(s: LayerContext): void {
  const { ctx, width, height, elapsed, energy, crest, beatImpulse, intensity, isFloating, reducedMotion } = s
  if (isFloating) {
    return
  }

  const horizonY = height * 0.62
  const gridAlpha = (0.22 + energy * 0.18 + beatImpulse * 0.22) * intensity
  ctx.save()

  // Outrun segmented neon synth sun stamped cleanly from offscreen canvas
  // so cutout slits never erase layers behind the sun in Wallpaper Mode.
  const sunR = Math.min(width, height) * 0.19
  const sunCanvas = getSynthSunCanvas(sunR)
  ctx.save()
  ctx.globalAlpha *= intensity
  ctx.drawImage(
    sunCanvas,
    width * 0.5 - sunCanvas.width * 0.5,
    horizonY + sunR * 0.06 - sunCanvas.height * 0.54
  )
  ctx.restore()

  // Horizon glow wash
  const horizonGlow = ctx.createLinearGradient(0, horizonY - 90, 0, horizonY + 30)
  horizonGlow.addColorStop(0, 'rgba(255, 46, 147, 0)')
  horizonGlow.addColorStop(0.65, `rgba(255, 46, 147, ${(0.14 + beatImpulse * 0.12) * intensity})`)
  horizonGlow.addColorStop(1, `rgba(0, 240, 255, ${(0.18 + energy * 0.12) * intensity})`)
  ctx.fillStyle = horizonGlow
  ctx.fillRect(0, horizonY - 90, width, 120)

  ctx.strokeStyle = `rgba(0, 240, 255, ${Math.min(0.8, gridAlpha * 1.8)})`
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(0, horizonY)
  ctx.lineTo(width, horizonY)
  ctx.stroke()

  ctx.strokeStyle = `rgba(0, 240, 255, ${gridAlpha * 0.72})`
  ctx.lineWidth = 1
  const centerX = width * 0.5
  for (let col = -8; col <= 8; col++) {
    ctx.beginPath()
    ctx.moveTo(centerX + col * (width * 0.032), horizonY)
    ctx.lineTo(centerX + col * (width * 0.14), height)
    ctx.stroke()
  }

  const rows = 9
  const speed = reducedMotion ? 0 : elapsed * (0.65 + energy * 0.8 + beatImpulse * 0.35)
  ctx.strokeStyle = `rgba(255, 46, 147, ${gridAlpha * 0.82})`
  for (let row = 0; row < rows; row++) {
    const t = (row + (speed % 1)) / rows
    const y = horizonY + t * t * (height - horizonY)
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(width, y)
    ctx.stroke()
  }

  // Faint left/right edge telemetry ticks reacting to energy
  const ticks = 10
  for (let k = 0; k < ticks; k++) {
    const ty = height * (0.2 + k * 0.06)
    const active = k < Math.round(ticks * (0.25 + energy * 0.75))
    ctx.fillStyle = active
      ? `rgba(0, 240, 255, ${0.42 * intensity})`
      : `rgba(255, 255, 255, ${0.08 * intensity})`
    ctx.fillRect(14, ty, active ? 10 : 5, 2)
    ctx.fillRect(width - (active ? 24 : 19), ty, active ? 10 : 5, 2)
  }

  // Rare horizontal neon glitch slice on strong phrase crests (background only, never text)
  if (!reducedMotion && crest > 0.72) {
    const gy = ((Math.sin(elapsed * 43) * 0.5 + 0.5) * 0.7 + 0.15) * height
    ctx.fillStyle = `rgba(0, 240, 255, ${0.14 * intensity})`
    ctx.fillRect(0, gy, width, 3)
    ctx.fillStyle = `rgba(255, 46, 147, ${0.14 * intensity})`
    ctx.fillRect(width * 0.18, gy + 5, width * 0.56, 2)
  }

  ctx.restore()
}

export function drawCartoonBackdrop(s: LayerContext): void {
  const { ctx, width, height, elapsed, energy, beatImpulse, intensity, ar, ag, ab, isFloating } = s
  const lineCount = isFloating ? 16 : 26
  const centerX = width * 0.5
  const centerY = height * 0.5
  const maxDist = Math.hypot(width, height) * 0.56
  const innerR = (isFloating ? 0.34 : 0.38) * maxDist
  const speedAlpha = ((isFloating ? 0.14 : 0.16) + energy * 0.14 + beatImpulse * 0.22) * intensity

  ctx.save()
  for (let i = 0; i < lineCount; i++) {
    const wobble = Math.sin(elapsed * 5.2 + i * 2.1) * 0.04
    const angle = (i / lineCount) * Math.PI * 2 + wobble
    const r0 = innerR + ((i * 37) % 19) * (isFloating ? 1.5 : 3.2) - beatImpulse * 18
    ctx.strokeStyle =
      i % 3 === 0
        ? `rgba(255, 221, 51, ${Math.min(0.6, speedAlpha)})`
        : i % 3 === 1
          ? `rgba(${ar}, ${ag}, ${ab}, ${Math.min(0.55, speedAlpha * 0.85)})`
          : `rgba(11, 11, 18, ${Math.min(0.55, speedAlpha * 0.9)})`
    ctx.lineWidth = (i % 4 === 0 ? 3.2 : 1.7) * (1 + beatImpulse * 0.4)
    ctx.beginPath()
    ctx.moveTo(centerX + Math.cos(angle) * r0, centerY + Math.sin(angle) * r0)
    ctx.lineTo(centerX + Math.cos(angle) * maxDist, centerY + Math.sin(angle) * maxDist)
    ctx.stroke()
  }

  // Drifting pastel cel-shaded cloud puffs along the bottom horizon (Player / Wallpaper)
  if (!isFloating) {
    const puffGroups = [
      { base: 0.14, scale: 1.0, speed: 12, color: 'rgba(255, 244, 214, 0.12)' },
      { base: 0.56, scale: 1.25, speed: 8, color: 'rgba(45, 226, 255, 0.09)' },
      { base: 0.88, scale: 0.9, speed: 15, color: 'rgba(255, 86, 152, 0.1)' }
    ]
    ctx.strokeStyle = `rgba(11, 11, 18, ${0.32 * intensity})`
    ctx.lineWidth = 2
    for (let g = 0; g < puffGroups.length; g++) {
      const cfg = puffGroups[g]
      if (!cfg) continue
      const cx = ((cfg.base * width + elapsed * cfg.speed) % (width + 260)) - 130
      const cy = height - 42 + Math.sin(elapsed * 1.1 + g) * 6
      const r = 34 * cfg.scale
      ctx.fillStyle = cfg.color
      ctx.beginPath()
      ctx.arc(cx - r * 0.9, cy + r * 0.25, r * 0.65, 0, Math.PI * 2)
      ctx.arc(cx, cy - r * 0.15, r * 0.88, 0, Math.PI * 2)
      ctx.arc(cx + r * 0.95, cy + r * 0.22, r * 0.7, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
  }
  ctx.restore()
}
