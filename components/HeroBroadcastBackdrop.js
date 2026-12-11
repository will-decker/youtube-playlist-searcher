import { useEffect, useRef, useState } from 'react';

const VERTEX_SHADER = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision mediump float;

varying vec2 vUv;
uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uMouse;
uniform float uPulse;
uniform vec3 uPulseColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);

  // Direction A canvas base (#111214)
  vec3 base = vec3(0.0667, 0.0706, 0.0784);

  // Subtle horizontal broadcast luma drift
  float drift1 = sin(uv.y * 5.5 - uTime * 0.38 + sin(uv.x * 2.2 + uTime * 0.22) * 0.65);
  float drift2 = cos(uv.y * 11.0 + uTime * 0.26 - uv.x * 3.1);
  float lumaWave = (drift1 * 0.5 + 0.5) * 0.55 + (drift2 * 0.5 + 0.5) * 0.45;
  vec3 slateLift = vec3(0.098, 0.106, 0.125) - base;
  vec3 color = base + slateLift * lumaWave * 0.42;

  // Fine broadcast studio phosphor scanlines
  float scan = sin(gl_FragCoord.y * 1.5707963);
  color += vec3(0.008, 0.009, 0.012) * scan * 0.45;

  // Restrained Signal Vermilion studio glow anchored toward the right-hand monitor
  vec2 focusOrigin = mix(vec2(0.74, 0.48), uMouse, 0.42);
  vec2 delta = (uv - focusOrigin) * vec2(aspect, 1.0);
  float dist = length(delta);

  vec3 vermilion = vec3(1.0, 0.31, 0.122);
  float ambientGlow = exp(-dist * dist * 2.25) * 0.085;
  float tightGlow = exp(-dist * dist * 9.5) * 0.045;
  color += vermilion * (ambientGlow + tightGlow);

  // Secondary cool slate rim near the top-left editorial column
  vec2 coolOrigin = vec2(0.16, 0.78);
  vec2 coolDelta = (uv - coolOrigin) * vec2(aspect, 1.0);
  float coolGlow = exp(-dot(coolDelta, coolDelta) * 2.8) * 0.032;
  color += vec3(0.22, 0.46, 0.78) * coolGlow;

  // Semantic triage pulse wave radiating softly from the deck on Keep/Later/Remove
  if (uPulse > 0.002) {
    vec2 deckCenter = vec2(0.73, 0.50);
    vec2 pDelta = (uv - deckCenter) * vec2(aspect, 1.0);
    float pDist = length(pDelta);
    float ringRadius = (1.0 - uPulse) * 1.15;
    float ring = exp(-pow((pDist - ringRadius) * 6.5, 2.0)) * uPulse;
    float fill = exp(-pDist * pDist * 3.8) * uPulse * 0.55;
    color += uPulseColor * (ring * 0.14 + fill * 0.11);
  }

  // Soft edge vignette & micro film grain to prevent 8-bit gradient banding
  vec2 edge = uv * (1.0 - uv);
  float vig = clamp(pow(edge.x * edge.y * 16.0, 0.18), 0.72, 1.0);
  color *= vig;

  float grain = (hash(gl_FragCoord.xy + fract(uTime) * 37.0) - 0.5) * 0.011;
  color += grain;

  gl_FragColor = vec4(color, 1.0);
}
`;

const DECISION_RGB = {
  keep: [0.133, 0.773, 0.369],
  later: [0.22, 0.741, 0.973],
  remove: [0.957, 0.247, 0.369],
  vermilion: [1.0, 0.31, 0.122],
};

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export default function HeroBroadcastBackdrop({
  pointerRef,
  pulseSignal,
}) {
  const canvasRef = useRef(null);
  const pulseStateRef = useRef({
    intensity: 0,
    color: DECISION_RGB.vermilion,
  });
  const [webglReady, setWebglReady] = useState(false);

  useEffect(() => {
    if (!pulseSignal || !pulseSignal.seq) return;
    pulseStateRef.current = {
      intensity: 1,
      color: DECISION_RGB[pulseSignal.tone] || DECISION_RGB.vermilion,
    };
  }, [pulseSignal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return undefined;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) return undefined;

    const gl =
      canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
      }) ||
      canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
      });

    if (!gl) return undefined;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return undefined;
    }

    const program = gl.createProgram();
    if (!program) return undefined;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return undefined;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const aPosition = gl.getAttribLocation(program, 'aPosition');
    const uResolution = gl.getUniformLocation(program, 'uResolution');
    const uTime = gl.getUniformLocation(program, 'uTime');
    const uMouse = gl.getUniformLocation(program, 'uMouse');
    const uPulse = gl.getUniformLocation(program, 'uPulse');
    const uPulseColor = gl.getUniformLocation(program, 'uPulseColor');

    let width = 0;
    let height = 0;
    let isVisible = true;
    let rafId = 0;
    let contextLost = false;
    let lastFrameTime = performance.now();
    const startTime = lastFrameTime;

    const smoothMouse = { x: 0.74, y: 0.48 };

    const resize = () => {
      if (contextLost) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const nextWidth = Math.max(1, Math.floor(rect.width * dpr));
      const nextHeight = Math.max(1, Math.floor(rect.height * dpr));
      if (nextWidth !== width || nextHeight !== height) {
        width = nextWidth;
        height = nextHeight;
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
    };

    const draw = (now) => {
      rafId = 0;
      if (!isVisible || document.hidden || contextLost) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      const targetMouse = pointerRef?.current || { x: 0.74, y: 0.48 };
      const lerp = 1 - Math.exp(-dt * 4.5);
      smoothMouse.x += (targetMouse.x - smoothMouse.x) * lerp;
      smoothMouse.y += (targetMouse.y - smoothMouse.y) * lerp;

      if (pulseStateRef.current.intensity > 0.001) {
        pulseStateRef.current.intensity *= Math.exp(-dt * 2.8);
      } else {
        pulseStateRef.current.intensity = 0;
      }

      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(aPosition);
      gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(uResolution, width, height);
      gl.uniform1f(uTime, (now - startTime) * 0.001);
      gl.uniform2f(uMouse, smoothMouse.x, 1.0 - smoothMouse.y);
      gl.uniform1f(uPulse, pulseStateRef.current.intensity);
      gl.uniform3fv(uPulseColor, pulseStateRef.current.color);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rafId = window.requestAnimationFrame(draw);
    };

    const startLoop = () => {
      if (!rafId && isVisible && !document.hidden && !contextLost) {
        lastFrameTime = performance.now();
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const handleContextLost = (event) => {
      event.preventDefault();
      contextLost = true;
      stopLoop();
      setWebglReady(false);
    };

    const handleVisibility = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };

    const handleMotionChange = (event) => {
      if (event.matches) {
        stopLoop();
        setWebglReady(false);
      }
    };

    resize();
    setWebglReady(true);
    startLoop();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => resize())
        : null;
    if (resizeObserver) resizeObserver.observe(canvas);

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = Boolean(entries[0]?.isIntersecting);
              if (isVisible) startLoop();
              else stopLoop();
            },
            { threshold: 0.01 },
          )
        : null;
    if (intersectionObserver) intersectionObserver.observe(canvas);

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    canvas.addEventListener('webglcontextlost', handleContextLost);
    motionQuery.addEventListener?.('change', handleMotionChange);

    return () => {
      stopLoop();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibility);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      motionQuery.removeEventListener?.('change', handleMotionChange);
      if (!contextLost) {
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      }
    };
  }, [pointerRef]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Progressive CSS fallback (also active under prefers-reduced-motion) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(62% 72% at 74% 48%, rgba(255, 79, 31, 0.09) 0%, rgba(25, 27, 31, 0.25) 48%, rgba(17, 18, 20, 0) 100%)',
        }}
      />
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 w-full h-full block transition-opacity duration-500 ${
          webglReady ? 'opacity-100' : 'opacity-0'
        }`}
      />
      {/* Bottom edge blend into #111214 so section hairline stays razor-clean */}
      <div
        className="absolute inset-x-0 bottom-0 h-20"
        style={{
          background:
            'linear-gradient(to bottom, rgba(17, 18, 20, 0), rgba(17, 18, 20, 0.85))',
        }}
      />
    </div>
  );
}
