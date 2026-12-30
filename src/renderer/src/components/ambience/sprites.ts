import { MOOD_PROFILES, type MoodId } from '@shared/index'

export interface AmbienceSpriteBank {
  readonly bokeh: HTMLCanvasElement
  readonly goldDust: HTMLCanvasElement
  readonly mistOrb: HTMLCanvasElement
  readonly haloRing: HTMLCanvasElement
  readonly comicStars: readonly HTMLCanvasElement[]
  readonly comicBubbles: readonly HTMLCanvasElement[]
}

const CARTOON_POP_HEX = ['#FFDD33', '#2DE2FF', '#FF5698'] as const

export function hexToRgb(hex: string): readonly [number, number, number] {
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

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  return [c, c.getContext('2d')]
}

function renderRadialGlow(
  size: number,
  stops: readonly (readonly [number, string])[]
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(size)
  if (!ctx) return c
  const half = size * 0.5
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half)
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color)
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  return c
}

function renderHollowBokehRing(size: number, rgb: readonly [number, number, number]): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(size)
  if (!ctx) return c
  const half = size * 0.5
  const r = size * 0.36
  const grad = ctx.createRadialGradient(half, half, r * 0.6, half, half, r * 1.18)
  grad.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`)
  grad.addColorStop(0.55, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.08)`)
  grad.addColorStop(0.84, `rgba(255, 246, 214, 0.52)`)
  grad.addColorStop(0.95, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.25)`)
  grad.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`)
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(half, half, r * 1.18, 0, Math.PI * 2)
  ctx.fill()
  return c
}

function renderComicStar(size: number, fillHex: string): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(size)
  if (!ctx) return c
  const half = size * 0.5
  const outerR = size * 0.41
  const innerR = outerR * 0.35
  ctx.translate(half, half)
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
  ctx.fillStyle = fillHex
  ctx.fill()
  ctx.lineWidth = size * 0.065
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#0B0B12'
  ctx.stroke()
  return c
}

function renderComicBubble(size: number, fillHex: string): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(size)
  if (!ctx) return c
  const half = size * 0.5
  const r = size * 0.36
  ctx.fillStyle = fillHex
  ctx.strokeStyle = '#0B0B12'
  ctx.lineWidth = size * 0.08
  ctx.beginPath()
  ctx.arc(half, half, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)'
  ctx.beginPath()
  ctx.arc(half - r * 0.3, half - r * 0.3, r * 0.22, 0, Math.PI * 2)
  ctx.fill()
  return c
}

/**
 * Pre-renders offscreen canvas sprite stamps once per mood change so 60fps ambience loops
 * blit cached textures via `drawImage` instead of allocating per-particle gradients every frame.
 */
export function buildSpriteBank(moodId: MoodId): AmbienceSpriteBank {
  const palette = MOOD_PROFILES[moodId].palette
  const [ar, ag, ab] = hexToRgb(palette.accent)
  const [ir, ig, ib] = hexToRgb(palette.ink)

  return {
    bokeh: renderRadialGlow(64, [
      [0, `rgba(${ar}, ${ag}, ${ab}, 1)`],
      [0.45, `rgba(${ir}, ${ig}, ${ib}, 0.28)`],
      [1, `rgba(${ar}, ${ag}, ${ab}, 0)`]
    ]),
    goldDust: renderRadialGlow(48, [
      [0, `rgba(${ir}, ${ig}, ${ib}, 0.95)`],
      [0.35, `rgba(${ar}, ${ag}, ${ab}, 0.58)`],
      [1, `rgba(${ar}, ${ag}, ${ab}, 0)`]
    ]),
    mistOrb: renderRadialGlow(96, [
      [0, `rgba(${ar}, ${ag}, ${ab}, 0.72)`],
      [0.5, `rgba(${ar}, ${ag}, ${ab}, 0.18)`],
      [1, `rgba(${ar}, ${ag}, ${ab}, 0)`]
    ]),
    haloRing: renderHollowBokehRing(72, [ar, ag, ab]),
    comicStars: CARTOON_POP_HEX.map((hex) => renderComicStar(64, hex)),
    comicBubbles: CARTOON_POP_HEX.map((hex) => renderComicBubble(64, hex))
  }
}
