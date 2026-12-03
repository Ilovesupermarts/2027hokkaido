import { useEffect, useRef } from 'react'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type { InkScrollBridge } from '../theme/inkScrollBridge'

interface InkWashBackgroundProps {
  palette: SeasonalPalette
  scrollBridge: InkScrollBridge
  dayBiasIndex: number
  paused?: boolean
}

function hexToVec3(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean
  const num = Number.parseInt(full, 16)
  if (Number.isNaN(num)) return [0.07, 0.21, 0.31]
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ]
}

const VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

/**
 * Pure 5-Color Sanzo Wada Suminagashi / Liquid Ink-Mixing Shader
 * Uses ONLY the 5 exact swatch pigments of the active seasonal Haishoku Jiten palette
 * (uC0..uC4) — zero white/beige paper dilution — folding and swirling together on scroll.
 */
const FRAGMENT_SHADER = `
precision mediump float;

varying vec2 vUv;

uniform vec2 uRes;
uniform float uTime;
uniform float uScroll;
uniform float uProgress;
uniform float uSwirl;
uniform float uDayPhase;

uniform vec3 uC0; // Swatch 1: Deep Ink Anchor
uniform vec3 uC1; // Swatch 2: Signature Accent
uniform vec3 uC2; // Swatch 3: Mineral / Sky Secondary
uniform vec3 uC3; // Swatch 4: Warm Highlight
uniform vec3 uC4; // Swatch 5: Botanical Pigment

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

mat2 rot(float a) {
  float s = sin(a);
  float c = cos(a);
  return mat2(c, -s, s, c);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.54;
  mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = m * p * 2.02 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  vec2 p = (vUv - 0.5) * aspect * 1.95;

  // Fluid vortex rotation driven directly by scroll travel, velocity impulse & day shift
  float swirlAngle = uSwirl * 0.28 + uDayPhase * 0.42 + sin(uTime * 0.16) * 0.08;
  vec2 sp = rot(swirlAngle) * p;
  sp.y += uScroll * 0.55;
  sp.x += sin(uScroll * 0.72 + uDayPhase) * 0.28;

  // First-order flow field (liquid drift)
  vec2 q = vec2(
    fbm(sp + vec2(0.0, uTime * 0.06)),
    fbm(sp + vec2(5.2, 1.3) - vec2(uTime * 0.045, uScroll * 0.35))
  );

  // Second-order domain warp creates folded, swirling suminagashi ink ribbons
  vec2 r = vec2(
    fbm(sp + 2.85 * q + vec2(1.7, 9.2) + vec2(uSwirl * 0.55, -uScroll * 0.42)),
    fbm(sp + 2.85 * q + vec2(8.3, 2.8) + vec2(-uTime * 0.04, uSwirl * 0.40))
  );

  float flowA = fbm(sp + 2.55 * r);
  float flowB = fbm(rot(0.95) * sp + 2.25 * q - vec2(uScroll * 0.25, uSwirl * 0.32));

  // Migrating ink plume centers so all 5 palette colors sweep & intertwine as you scroll
  float t = uTime * 0.12;
  vec2 wp = p + (r - 0.5) * (1.35 + abs(uSwirl) * 0.22);

  vec2 p1 = vec2( 0.62 * cos(uScroll * 0.65 + t + uDayPhase),       0.55 * sin(uScroll * 0.52 - t));
  vec2 p2 = vec2(-0.68 * sin(uScroll * 0.58 - uDayPhase),           0.52 * cos(uScroll * 0.70 + t));
  vec2 p3 = vec2( 0.58 * sin(uScroll * 0.78 + 1.4 + uDayPhase),    -0.58 * cos(uScroll * 0.60 - t));
  vec2 p4 = vec2(-0.55 * cos(uScroll * 0.62 - 0.8),                -0.54 * sin(uScroll * 0.74 + uDayPhase));

  // Bold, coherent ink currents (sharp enough to stay vivid & unmuddy, soft enough to look liquid)
  float m2 = smoothstep(0.28, 0.70, flowA * 0.72 + (1.0 - smoothstep(0.0, 1.35, length(wp - p2))) * 0.55);
  float m4 = smoothstep(0.32, 0.72, flowB * 0.70 + (1.0 - smoothstep(0.0, 1.28, length(wp - p4))) * 0.55);
  float m1 = smoothstep(0.34, 0.74, (q.x * 0.55 + r.y * 0.45) * 0.75 + (1.0 - smoothstep(0.0, 1.32, length(wp - p1))) * 0.58);
  float m3 = smoothstep(0.38, 0.78, (r.x * 0.62 + flowA * 0.38) * 0.72 + (1.0 - smoothstep(0.0, 1.22, length(wp - p3))) * 0.60);

  // Marbled contour ribbon where two currents shear past each other
  float ribbon1 = smoothstep(0.45, 0.51, flowA) * (1.0 - smoothstep(0.51, 0.61, flowA));
  float ribbon3 = smoothstep(0.47, 0.53, flowB) * (1.0 - smoothstep(0.53, 0.63, flowB));

  // Layer ONLY the 5 exact Sanzo Wada palette pigments — bold, saturated liquid marbling
  vec3 col = uC0;
  col = mix(col, uC2, clamp(m2 * 0.92, 0.0, 1.0));
  col = mix(col, uC4, clamp(m4 * 0.85, 0.0, 1.0));
  col = mix(col, uC1, clamp(m1 * 0.92 + ribbon1 * 0.38, 0.0, 1.0));
  col = mix(col, uC3, clamp(m3 * 0.88 + ribbon3 * 0.42, 0.0, 1.0));

  // Subtle deep ink eddy curls back into uC0 so the composition retains dramatic Taisho depth
  float deepVein = smoothstep(0.68, 0.86, length(r - vec2(0.45, 0.55)) + (1.0 - flowA) * 0.45);
  col = mix(col, uC0, deepVein * 0.42);

  // Whisper-fine tactile print grain
  float grain = (hash(gl_FragCoord.xy * 0.7) - 0.5) * 0.022;
  col += grain;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function getFiveSwatchHexes(palette: SeasonalPalette): [string, string, string, string, string] {
  const s = palette.swatches
  return [
    s[0]?.hex ?? palette.tokens.ink,
    s[1]?.hex ?? palette.tokens.primary,
    s[2]?.hex ?? palette.tokens.secondary,
    s[3]?.hex ?? palette.tokens.tertiary,
    s[4]?.hex ?? palette.tokens.botanical,
  ]
}

export function InkWashBackground({
  palette,
  scrollBridge,
  dayBiasIndex,
  paused = false,
}: InkWashBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pausedRef = useRef(paused)
  useEffect(() => {
    pausedRef.current = paused
  }, [paused])
  const initialHexes = getFiveSwatchHexes(palette)
  const targetColorsRef = useRef({
    c0: hexToVec3(initialHexes[0]),
    c1: hexToVec3(initialHexes[1]),
    c2: hexToVec3(initialHexes[2]),
    c3: hexToVec3(initialHexes[3]),
    c4: hexToVec3(initialHexes[4]),
    hexes: initialHexes,
  })
  const targetDayPhaseRef = useRef(dayBiasIndex * 0.75)

  useEffect(() => {
    const hexes = getFiveSwatchHexes(palette)
    targetColorsRef.current = {
      c0: hexToVec3(hexes[0]),
      c1: hexToVec3(hexes[1]),
      c2: hexToVec3(hexes[2]),
      c3: hexToVec3(hexes[3]),
      c4: hexToVec3(hexes[4]),
      hexes,
    }
    scrollBridge.nudgeSwirl(1.0)
  }, [palette, scrollBridge])

  useEffect(() => {
    targetDayPhaseRef.current = dayBiasIndex * 0.75
    scrollBridge.nudgeSwirl(0.85)
  }, [dayBiasIndex, scrollBridge])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
    })

    let rafId = 0
    let disposed = false

    let smoothScroll = scrollBridge.targetDistance
    let smoothProgress = scrollBridge.targetProgress
    let smoothSwirl = 0
    let smoothDayPhase = targetDayPhaseRef.current

    const currentColors = {
      c0: [...targetColorsRef.current.c0] as [number, number, number],
      c1: [...targetColorsRef.current.c1] as [number, number, number],
      c2: [...targetColorsRef.current.c2] as [number, number, number],
      c3: [...targetColorsRef.current.c3] as [number, number, number],
      c4: [...targetColorsRef.current.c4] as [number, number, number],
    }

    const lerpVec3 = (
      curr: [number, number, number],
      target: [number, number, number],
      factor: number,
    ) => {
      curr[0] += (target[0] - curr[0]) * factor
      curr[1] += (target[1] - curr[1]) * factor
      curr[2] += (target[2] - curr[2]) * factor
    }

    const handleResize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25)
      const scale = dpr * 0.45
      const w = Math.max(1, Math.floor(window.innerWidth * scale))
      const h = Math.max(1, Math.floor(window.innerHeight * scale))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      if (gl) {
        gl.viewport(0, 0, canvas.width, canvas.height)
      }
    }

    handleResize()
    window.addEventListener('resize', handleResize)

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
      const program = gl.createProgram()

      if (vs && fs && program) {
        gl.attachShader(program, vs)
        gl.attachShader(program, fs)
        gl.linkProgram(program)

        if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
          gl.useProgram(program)

          const buffer = gl.createBuffer()
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
          gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
            gl.STATIC_DRAW,
          )
          const posLoc = gl.getAttribLocation(program, 'aPos')
          gl.enableVertexAttribArray(posLoc)
          gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

          const uRes = gl.getUniformLocation(program, 'uRes')
          const uTime = gl.getUniformLocation(program, 'uTime')
          const uScroll = gl.getUniformLocation(program, 'uScroll')
          const uProgress = gl.getUniformLocation(program, 'uProgress')
          const uSwirl = gl.getUniformLocation(program, 'uSwirl')
          const uDayPhase = gl.getUniformLocation(program, 'uDayPhase')
          const uC0 = gl.getUniformLocation(program, 'uC0')
          const uC1 = gl.getUniformLocation(program, 'uC1')
          const uC2 = gl.getUniformLocation(program, 'uC2')
          const uC3 = gl.getUniformLocation(program, 'uC3')
          const uC4 = gl.getUniformLocation(program, 'uC4')

          const startTime = performance.now()
          let hasPaintedInitial = false

          const renderWebGL = (now: number) => {
            if (disposed) return

            if (hasPaintedInitial && pausedRef.current) {
              rafId = window.requestAnimationFrame(renderWebGL)
              return
            }
            hasPaintedInitial = true

            const elapsed = prefersReducedMotion ? 0 : (now - startTime) * 0.001

            smoothScroll += (scrollBridge.targetDistance - smoothScroll) * 0.075
            smoothProgress +=
              (scrollBridge.targetProgress - smoothProgress) * 0.085
            smoothSwirl += (scrollBridge.velocityImpulse - smoothSwirl) * 0.09
            scrollBridge.velocityImpulse *= 0.92
            smoothDayPhase += (targetDayPhaseRef.current - smoothDayPhase) * 0.055

            const tc = targetColorsRef.current
            lerpVec3(currentColors.c0, tc.c0, 0.075)
            lerpVec3(currentColors.c1, tc.c1, 0.075)
            lerpVec3(currentColors.c2, tc.c2, 0.075)
            lerpVec3(currentColors.c3, tc.c3, 0.075)
            lerpVec3(currentColors.c4, tc.c4, 0.075)

            gl.uniform2f(uRes, canvas.width, canvas.height)
            gl.uniform1f(uTime, elapsed)
            gl.uniform1f(uScroll, smoothScroll)
            gl.uniform1f(uProgress, smoothProgress)
            gl.uniform1f(uSwirl, smoothSwirl)
            gl.uniform1f(uDayPhase, smoothDayPhase)
            gl.uniform3fv(uC0, currentColors.c0)
            gl.uniform3fv(uC1, currentColors.c1)
            gl.uniform3fv(uC2, currentColors.c2)
            gl.uniform3fv(uC3, currentColors.c3)
            gl.uniform3fv(uC4, currentColors.c4)

            gl.drawArrays(gl.TRIANGLES, 0, 6)
            rafId = window.requestAnimationFrame(renderWebGL)
          }

          rafId = window.requestAnimationFrame(renderWebGL)

          return () => {
            disposed = true
            window.cancelAnimationFrame(rafId)
            window.removeEventListener('resize', handleResize)
            gl.deleteBuffer(buffer)
            gl.deleteProgram(program)
            gl.deleteShader(vs)
            gl.deleteShader(fs)
          }
        }
      }
    }

    // Pure 5-color Canvas 2D fallback (zero white/beige filler — only the 5 palette swatches)
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return () => {
        window.removeEventListener('resize', handleResize)
      }
    }

    const startTime = performance.now()
    let hasPaintedInitial2D = false
    const render2D = (now: number) => {
      if (disposed) return
      if (hasPaintedInitial2D && pausedRef.current) {
        rafId = window.requestAnimationFrame(render2D)
        return
      }
      hasPaintedInitial2D = true
      const t = prefersReducedMotion ? 0 : (now - startTime) * 0.0003

      smoothScroll += (scrollBridge.targetDistance - smoothScroll) * 0.075
      smoothSwirl += (scrollBridge.velocityImpulse - smoothSwirl) * 0.09
      scrollBridge.velocityImpulse *= 0.92
      smoothDayPhase += (targetDayPhaseRef.current - smoothDayPhase) * 0.055

      const w = canvas.width
      const h = canvas.height
      const [c0, c1, c2, c3, c4] = targetColorsRef.current.hexes

      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = c0
      ctx.fillRect(0, 0, w, h)

      const blobs = [
        {
          color: c2,
          x: w * (0.22 + Math.sin(smoothScroll * 0.9 + t) * 0.24),
          y: h * (0.26 + Math.cos(smoothScroll * 0.7 + smoothDayPhase) * 0.25),
          r: Math.max(w, h) * 0.62,
        },
        {
          color: c4,
          x: w * (0.76 + Math.cos(smoothScroll * 0.8 - t) * 0.24),
          y: h * (0.72 + Math.sin(smoothScroll * 0.85 + smoothDayPhase) * 0.24),
          r: Math.max(w, h) * 0.6,
        },
        {
          color: c1,
          x: w * (0.68 + Math.sin(smoothScroll * 1.05 + smoothSwirl * 0.3) * 0.26),
          y: h * (0.24 + Math.cos(smoothScroll * 0.75 + t) * 0.24),
          r: Math.max(w, h) * 0.56,
        },
        {
          color: c3,
          x: w * (0.30 + Math.cos(smoothScroll * 0.92 - smoothDayPhase) * 0.26),
          y: h * (0.76 + Math.sin(smoothScroll * 0.82 - t) * 0.24),
          r: Math.max(w, h) * 0.52,
        },
      ]

      for (const b of blobs) {
        const grad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r)
        grad.addColorStop(0, b.color)
        grad.addColorStop(0.55, `${b.color}CC`)
        grad.addColorStop(1, `${b.color}00`)
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
        ctx.fill()
      }

      rafId = window.requestAnimationFrame(render2D)
    }

    rafId = window.requestAnimationFrame(render2D)

    return () => {
      disposed = true
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', handleResize)
    }
  }, [scrollBridge])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
      style={{
        backgroundColor: initialHexes[0],
      }}
    />
  )
}
