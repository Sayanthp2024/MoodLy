import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { MOOD_PROFILES, type MoodId, type VisualEffectMode } from '@shared/index'
import { useMoodlyStore } from '../../store/useMoodlyStore'
import { StageAtmosphere } from '../../components/StageAtmosphere'

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

/**
 * Abstract cinema-grade domain-warped pigment shader inspired by James Turrell
 * and 35mm film projection. Responds smoothly to mood palettes and live Web Audio energy.
 */
const FRAGMENT_SHADER = `
  precision highp float;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec3 uBgColor;
  uniform vec3 uCoreColor;
  uniform vec3 uAccentColor;
  uniform float uEnergy;
  uniform float uBrightness;
  uniform float uTransient;
  uniform float uTempo;
  uniform float uEffectMode;

  varying vec2 vUv;

  // Precision-safe hash avoids diagonal moire banding across 1080p/4K GPUs.
  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      value += amp * noise(p);
      p = rot * p * 2.03 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return value;
  }

  void main() {
    vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
    vec2 p = (vUv - 0.5) * aspect;

    float t = uTime * (0.09 + uTempo * 0.14);
    float warpStrength = 0.9 + uEnergy * 0.85 + uTransient * 0.45;

    vec2 q = vec2(
      fbm(p * 1.45 + vec2(t * 0.6, -t * 0.35)),
      fbm(p * 1.45 + vec2(5.2 - t * 0.4, 1.3 + t * 0.5))
    );
    vec2 r = vec2(
      fbm(p * 1.2 + warpStrength * q + vec2(1.7, 9.2) + t * 0.28),
      fbm(p * 1.2 + warpStrength * q + vec2(8.3, 2.8) - t * 0.22)
    );

    float field = fbm(p * 1.15 + r * (1.1 + uBrightness * 0.38));
    float radial = 1.0 - smoothstep(0.08, 1.12, length(p * vec2(0.8, 1.0)));

    float coreMask = smoothstep(0.16, 0.82, field) * radial;
    float ribbon = smoothstep(0.46, 0.88, field + uEnergy * 0.22 + uTransient * 0.16) * radial;
    float halo = exp(-dot(p * vec2(0.75, 1.05), p * vec2(0.75, 1.05)) * 2.4);

    vec3 color = uBgColor;
    if (uEffectMode > 0.5 && uEffectMode < 1.5) {
      // GAMER mode: linear-space deep synth-night obsidian with focused cyan + magenta energy veins.
      vec3 synthBg = vec3(0.0022, 0.003, 0.0095);
      vec3 cyan = vec3(0.0, 0.85, 1.0);
      vec3 magenta = vec3(0.95, 0.04, 0.28);
      float vein = smoothstep(0.48, 0.88, field + uEnergy * 0.22 + uTransient * 0.18) * radial;
      color = mix(synthBg, magenta * 0.095, coreMask * (0.72 + uEnergy * 0.25));
      color += cyan * vein * (0.14 + uBrightness * 0.1 + uTransient * 0.18);
      color += magenta * halo * (0.065 + uEnergy * 0.05);
    } else if (uEffectMode >= 1.5) {
      // CARTOON mode: rich deep linear-space cel-shaded comic bands with graphic halftone dots.
      float banded = floor(clamp(field + uEnergy * 0.1, 0.0, 0.999) * 4.0) / 3.0;
      vec3 popBase = vec3(0.009, 0.007, 0.022);
      vec3 popMid = mix(uCoreColor * 0.72, vec3(0.18, 0.025, 0.11), 0.45);
      vec3 popHi = mix(uAccentColor * 0.65, vec3(0.42, 0.24, 0.015), 0.45);
      color = mix(popBase, popMid, smoothstep(0.18, 0.55, banded));
      color = mix(color, popHi, smoothstep(0.55, 0.92, banded) * (0.55 + uTransient * 0.2));
      vec2 dotCell = fract(gl_FragCoord.xy / 18.0) - 0.5;
      float dotMask = smoothstep(0.3, 0.21, length(dotCell)) * (1.0 - radial * 0.75) * 0.11;
      color += vec3(0.65, 0.44, 0.03) * dotMask;
    } else {
      color = mix(color, uCoreColor, coreMask * (0.78 + uEnergy * 0.28));
      color += uCoreColor * halo * (0.28 + uEnergy * 0.18);
      color += uAccentColor * ribbon * (0.24 + uBrightness * 0.18 + uTransient * 0.26);
    }

    // Gentle optical vignette so typography commands high contrast without crushing the shader.
    float vignette = 1.0 - smoothstep(0.48, 1.32, length(p * vec2(0.72, 1.0)));
    color *= mix(0.58, 1.08, vignette);

    // Fine silky 35mm film grain.
    float grain = (hash(gl_FragCoord.xy + vec2(fract(uTime * 0.73) * 97.0, fract(uTime * 1.19) * 53.0)) - 0.5) * 0.014;
    // Lift from Three.js linear working space back into display sRGB so deep pigments breathe richly.
    color = pow(clamp(color + grain, 0.0, 1.0), vec3(1.0 / 2.2));

    gl_FragColor = vec4(color, 1.0);
  }
`

function tempoScalarForMood(moodId: MoodId): number {
  switch (MOOD_PROFILES[moodId].motion.tempoFeeling) {
    case 'volatile':
      return 1.0
    case 'driven':
      return 0.8
    case 'buoyant':
      return 0.58
    case 'measured':
      return 0.26
    case 'suspended':
      return 0.2
    case 'slow':
      return 0.3
  }
}

function effectScalar(effect: VisualEffectMode): number {
  if (effect === 'gamer') return 1
  if (effect === 'cartoon') return 2
  return 0
}

export function MoodShaderCanvas({
  moodId,
  visualEffect = 'cinema'
}: {
  readonly moodId: MoodId
  readonly visualEffect?: VisualEffectMode
}) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const [webglFailed, setWebglFailed] = useState(false)

  const moodRef = useRef<MoodId>(moodId)
  moodRef.current = moodId
  const effectRef = useRef<VisualEffectMode>(visualEffect)
  effectRef.current = visualEffect

  const featuresRef = useRef(useMoodlyStore.getState().audioFeatures)

  useEffect(() => {
    return useMoodlyStore.subscribe((state) => {
      featuresRef.current = state.audioFeatures
    })
  }, [])

  useEffect(() => {
    const host = hostRef.current
    if (!host) {
      return
    }

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        powerPreference: 'low-power',
        depth: false,
        stencil: false
      })
    } catch {
      setWebglFailed(true)
      return
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 1.75)
    renderer.setPixelRatio(dpr)
    renderer.setSize(host.clientWidth || 1, host.clientHeight || 1, false)
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.display = 'block'
    host.appendChild(renderer.domElement)

    const initialPalette = MOOD_PROFILES[moodRef.current].palette
    const targetBg = new THREE.Color(initialPalette.background)
    const targetCore = new THREE.Color(initialPalette.surface).lerp(
      new THREE.Color(initialPalette.accent),
      0.38
    )
    const targetAccent = new THREE.Color(initialPalette.accent)

    const uniforms = {
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(host.clientWidth || 1, host.clientHeight || 1) },
      uBgColor: { value: targetBg.clone() },
      uCoreColor: { value: targetCore.clone() },
      uAccentColor: { value: targetAccent.clone() },
      uEnergy: { value: 0 },
      uBrightness: { value: 0.35 },
      uTransient: { value: 0 },
      uTempo: { value: tempoScalarForMood(moodRef.current) },
      uEffectMode: { value: effectScalar(effectRef.current) }
    }

    const scene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const geometry = new THREE.PlaneGeometry(2, 2)
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      depthWrite: false,
      depthTest: false
    })
    const mesh = new THREE.Mesh(geometry, material)
    scene.add(mesh)

    const handleContextLost = (event: Event): void => {
      event.preventDefault()
      setWebglFailed(true)
    }
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false)

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const width = Math.max(1, Math.round(entry.contentRect.width))
      const height = Math.max(1, Math.round(entry.contentRect.height))
      renderer.setSize(width, height, false)
      uniforms.uResolution.value.set(width, height)
    })
    resizeObserver.observe(host)

    let rafId = 0
    let lastNow = performance.now()
    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

    const tick = (now: number): void => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now

      if (!reducedMotion) {
        uniforms.uTime.value += dt
      }

      const activeMood = moodRef.current
      const palette = MOOD_PROFILES[activeMood].palette
      targetBg.set(palette.background)
      targetCore.set(palette.surface).lerp(new THREE.Color(palette.accent), 0.38)
      targetAccent.set(palette.accent)

      const colorLerp = Math.min(1, dt * 2.2)
      uniforms.uBgColor.value.lerp(targetBg, colorLerp)
      uniforms.uCoreColor.value.lerp(targetCore, colorLerp)
      uniforms.uAccentColor.value.lerp(targetAccent, colorLerp)

      const features = featuresRef.current
      const featureLerp = Math.min(1, dt * 6.5)
      uniforms.uEnergy.value += (features.energy - uniforms.uEnergy.value) * featureLerp
      uniforms.uBrightness.value +=
        (features.brightness - uniforms.uBrightness.value) * featureLerp
      uniforms.uTransient.value +=
        (features.transientStrength - uniforms.uTransient.value) * Math.min(1, dt * 10)
      uniforms.uTempo.value += (tempoScalarForMood(activeMood) - uniforms.uTempo.value) * colorLerp
      uniforms.uEffectMode.value = effectScalar(effectRef.current)

      renderer.render(scene, camera)
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)

    return () => {
      window.cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost)
      geometry.dispose()
      material.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement)
      }
    }
  }, [])

  if (webglFailed) {
    return <StageAtmosphere variant="wallpaper" />
  }

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden"
    />
  )
}
