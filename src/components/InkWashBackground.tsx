import { useEffect, useRef } from 'react'
import type { SeasonalPalette } from '../theme/haishokuTheme'
import type { InkScrollBridge } from '../theme/inkScrollBridge'

interface InkWashBackgroundProps {
  palette: SeasonalPalette
  scrollBridge: InkScrollBridge
  dayBiasIndex: number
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
  if (Number.isNaN(num)) return [0.98, 0.96, 0.94]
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

const FRAGMENT_SHADER = `
precision mediump float;

varying vec2 vUv;

uniform vec2 uRes;
uniform float uTime;
uniform float uScroll;
uniform float uProgress;
uniform float uSwirl;
uniform float uDayPhase;

uniform vec3 uPaper;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uC4;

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

// Watercolor / wet-on-wet ink pigment glaze onto paper (subtractive multiply feel with luminous vibrancy)
vec3 mixPigment(vec3 base, vec3 pigment, float amount) {
  vec3 mult = base * mix(vec3(1.0), pigment, 0.88);
  vec3 tint = mix(base, pigment, 0.65);
  vec3 wet = mix(tint, mult, 0.55);
  return mix(base, wet, clamp(amount, 0.0, 1.0));
}

void main() {
  vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  vec2 uv = vUv;
  vec2 p = (uv - 0.5) * aspect * 2.15;

  // Gentle fluid rotation coupled to scroll travel & velocity eddy
  float angle = uSwirl * 0.24 + uDayPhase * 0.35 + sin(uTime * 0.14) * 0.06;
  vec2 sp = rot(angle) * p;
  sp.y += uScroll * 0.42;
  sp.x += sin(uScroll * 0.65 + uDayPhase) * 0.22;

  // First-order flow field (suminagashi ink drift)
  vec2 q = vec2(
    fbm(sp + vec2(0.0, uTime * 0.045)),
    fbm(sp + vec2(5.2, 1.3) - vec2(uTime * 0.035, uScroll * 0.28))
  );

  // Second-order domain warp creates authentic curled watercolor/ink filaments
  vec2 r = vec2(
    fbm(sp + 2.65 * q + vec2(1.7, 9.2) + vec2(uSwirl * 0.45, -uScroll * 0.35)),
    fbm(sp + 2.65 * q + vec2(8.3, 2.8) + vec2(-uTime * 0.03, uSwirl * 0.32))
  );

  float flow = fbm(sp + 2.4 * r);

  // Four distinct, organically migrating ink plumes that twist & blend together as you scroll
  float t = uTime * 0.10;
  vec2 c1Center = vec2(-0.75 + sin(uScroll * 0.7 + t) * 0.42, 0.48 + cos(uScroll * 0.55 + uDayPhase) * 0.38);
  vec2 c2Center = vec2(0.72 + cos(uScroll * 0.65 - t * 0.8) * 0.44, -0.35 + sin(uScroll * 0.75 + uDayPhase) * 0.42);
  vec2 c3Center = vec2(-0.22 + cos(uScroll * 0.9 + uDayPhase * 1.4) * 0.52, -0.58 + sin(uScroll * 0.5 + t) * 0.35);
  vec2 c4Center = vec2(0.32 + sin(uScroll * 0.6 - uDayPhase) * 0.48, 0.55 + cos(uScroll * 0.8 - t) * 0.36);

  vec2 warpedP = p + (r - 0.5) * (1.28 + abs(uSwirl) * 0.22);

  float w1 = smoothstep(1.38, 0.14, length(warpedP - c1Center)) * smoothstep(0.24, 0.82, flow);
  float w2 = smoothstep(1.32, 0.12, length(warpedP - c2Center)) * smoothstep(0.20, 0.78, q.x);
  float w3 = smoothstep(1.42, 0.18, length(warpedP - c3Center)) * smoothstep(0.22, 0.80, r.y);
  float w4 = smoothstep(1.30, 0.16, length(warpedP - c4Center)) * smoothstep(0.25, 0.82, q.y);

  // Subtle watercolor tide-line / curled pigment vein edges
  float vein1 = smoothstep(0.46, 0.52, flow) * (1.0 - smoothstep(0.52, 0.62, flow));
  float vein2 = smoothstep(0.44, 0.50, r.x) * (1.0 - smoothstep(0.50, 0.60, r.x));

  // Scroll progress subtly shifts seasonal ink balance from cool top to warm mid/bottom and back
  float warmShift = 0.86 + 0.40 * sin(uProgress * 3.14159 + uDayPhase * 0.7);
  float coolShift = 0.88 + 0.36 * cos(uProgress * 3.14159 - uDayPhase * 0.5);

  vec3 col = uPaper;
  col = mixPigment(col, uC3, w3 * 0.36 * coolShift);
  col = mixPigment(col, uC1, w1 * 0.42 * coolShift + vein1 * 0.14);
  col = mixPigment(col, uC2, w2 * 0.40 * warmShift + vein2 * 0.14);
  col = mixPigment(col, uC4, w4 * 0.34 * warmShift);

  // Where pigment 1 and pigment 2 collide, create an authentic marbled mixing ribbon
  float collide = w1 * w2;
  vec3 mixedInk = normalize(uC1 * uC2 + 0.06) * 0.68;
  col = mixPigment(col, mixedInk, collide * 0.50);

  // Delicate washi paper fiber texture so surfaces feel printed and tactile
  float grain = (hash(gl_FragCoord.xy * 0.65) - 0.5) * 0.018;
  col += grain;

  // Keep center softly luminous while preserving clear swirling ink trails behind cards
  float edgeBoost = smoothstep(0.18, 1.05, length((uv - 0.5) * vec2(1.15, 1.0)));
  col = mix(mix(col, uPaper, 0.07), col, edgeBoost);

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

export function InkWashBackground({
  palette,
  scrollBridge,
  dayBiasIndex,
}: InkWashBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const targetColorsRef = useRef({
    paper: hexToVec3(palette.tokens.paper),
    c1: hexToVec3(palette.inkPigments[0]),
    c2: hexToVec3(palette.inkPigments[1]),
    c3: hexToVec3(palette.inkPigments[2]),
    c4: hexToVec3(palette.inkPigments[3]),
    hexes: [palette.tokens.paper, ...palette.inkPigments],
  })
  const targetDayPhaseRef = useRef(dayBiasIndex * 0.65)

  useEffect(() => {
    targetColorsRef.current = {
      paper: hexToVec3(palette.tokens.paper),
      c1: hexToVec3(palette.inkPigments[0]),
      c2: hexToVec3(palette.inkPigments[1]),
      c3: hexToVec3(palette.inkPigments[2]),
      c4: hexToVec3(palette.inkPigments[3]),
      hexes: [palette.tokens.paper, ...palette.inkPigments],
    }
    scrollBridge.nudgeSwirl(0.7)
  }, [palette, scrollBridge])

  useEffect(() => {
    targetDayPhaseRef.current = dayBiasIndex * 0.65
    scrollBridge.nudgeSwirl(0.55)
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

    // Smoothly damped state
    let smoothScroll = scrollBridge.targetDistance
    let smoothProgress = scrollBridge.targetProgress
    let smoothSwirl = 0
    let smoothDayPhase = targetDayPhaseRef.current

    const currentColors = {
      paper: [...targetColorsRef.current.paper] as [number, number, number],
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
      // Render fluid watercolor at 0.45x resolution for ultra-silky organic edges & ultra-low GPU cost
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
          const uPaper = gl.getUniformLocation(program, 'uPaper')
          const uC1 = gl.getUniformLocation(program, 'uC1')
          const uC2 = gl.getUniformLocation(program, 'uC2')
          const uC3 = gl.getUniformLocation(program, 'uC3')
          const uC4 = gl.getUniformLocation(program, 'uC4')

          const startTime = performance.now()

          const renderWebGL = (now: number) => {
            if (disposed) return

            const elapsed = prefersReducedMotion ? 0 : (now - startTime) * 0.001

            // Viscous ink inertia damping
            smoothScroll += (scrollBridge.targetDistance - smoothScroll) * 0.065
            smoothProgress +=
              (scrollBridge.targetProgress - smoothProgress) * 0.08
            smoothSwirl += (scrollBridge.velocityImpulse - smoothSwirl) * 0.08
            scrollBridge.velocityImpulse *= 0.93
            smoothDayPhase += (targetDayPhaseRef.current - smoothDayPhase) * 0.045

            const tc = targetColorsRef.current
            lerpVec3(currentColors.paper, tc.paper, 0.07)
            lerpVec3(currentColors.c1, tc.c1, 0.07)
            lerpVec3(currentColors.c2, tc.c2, 0.07)
            lerpVec3(currentColors.c3, tc.c3, 0.07)
            lerpVec3(currentColors.c4, tc.c4, 0.07)

            gl.uniform2f(uRes, canvas.width, canvas.height)
            gl.uniform1f(uTime, elapsed)
            gl.uniform1f(uScroll, smoothScroll)
            gl.uniform1f(uProgress, smoothProgress)
            gl.uniform1f(uSwirl, smoothSwirl)
            gl.uniform1f(uDayPhase, smoothDayPhase)
            gl.uniform3fv(uPaper, currentColors.paper)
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

    // Graceful Canvas 2D fallback (multiply-blended drifting ink blooms) if WebGL is unavailable
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return () => {
        window.removeEventListener('resize', handleResize)
      }
    }

    const startTime = performance.now()
    const render2D = (now: number) => {
      if (disposed) return
      const t = prefersReducedMotion ? 0 : (now - startTime) * 0.00025

      smoothScroll += (scrollBridge.targetDistance - smoothScroll) * 0.065
      smoothSwirl += (scrollBridge.velocityImpulse - smoothSwirl) * 0.08
      scrollBridge.velocityImpulse *= 0.93
      smoothDayPhase += (targetDayPhaseRef.current - smoothDayPhase) * 0.045

      const w = canvas.width
      const h = canvas.height
      const [paperHex, c1, c2, c3, c4] = targetColorsRef.current.hexes

      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = paperHex
      ctx.fillRect(0, 0, w, h)

      const blobs = [
        {
          color: c1,
          x: w * (0.24 + Math.sin(smoothScroll * 0.9 + t) * 0.18),
          y: h * (0.28 + Math.cos(smoothScroll * 0.7 + smoothDayPhase) * 0.2),
          r: Math.max(w, h) * 0.44,
          alpha: 0.28,
        },
        {
          color: c2,
          x: w * (0.78 + Math.cos(smoothScroll * 0.8 - t) * 0.18),
          y: h * (0.68 + Math.sin(smoothScroll * 0.85 + smoothDayPhase) * 0.2),
          r: Math.max(w, h) * 0.46,
          alpha: 0.26,
        },
        {
          color: c3,
          x: w * (0.45 + Math.cos(smoothScroll * 1.1 + smoothSwirl * 0.3) * 0.22),
          y: h * (0.78 + Math.sin(smoothScroll * 0.6 + t) * 0.18),
          r: Math.max(w, h) * 0.42,
          alpha: 0.24,
        },
        {
          color: c4,
          x: w * (0.62 + Math.sin(smoothScroll * 0.75 - smoothDayPhase) * 0.2),
          y: h * (0.22 + Math.cos(smoothScroll * 0.9 - t) * 0.16),
          r: Math.max(w, h) * 0.38,
          alpha: 0.22,
        },
      ]

      ctx.globalCompositeOperation = 'multiply'
      for (const b of blobs) {
        const grad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r)
        grad.addColorStop(0, b.color)
        grad.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.globalAlpha = b.alpha
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1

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
        backgroundColor: palette.tokens.paper,
      }}
    />
  )
}
