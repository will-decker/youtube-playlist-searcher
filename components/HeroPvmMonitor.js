import { useEffect, useRef, useState } from 'react';

const VERTEX_SHADER = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision mediump float;

varying vec2 vUv;
uniform sampler2D uTexPrev;
uniform sampler2D uTexCurr;
uniform float uProgress;
uniform float uTime;
uniform vec2 uPointer;
uniform float uFlash;
uniform vec3 uFlashColor;

float hash11(float p) {
  return fract(sin(p * 127.1) * 43758.5453123);
}

vec3 sampleSplit(sampler2D tex, vec2 uv, float splitAmount) {
  vec2 rUv = clamp(uv + vec2(splitAmount, 0.0), 0.002, 0.998);
  vec2 gUv = clamp(uv, 0.002, 0.998);
  vec2 bUv = clamp(uv - vec2(splitAmount, 0.0), 0.002, 0.998);
  return vec3(
    texture2D(tex, rUv).r,
    texture2D(tex, gUv).g,
    texture2D(tex, bUv).b
  );
}

void main() {
  // Subtle micro-parallax inside a 1.6% overscan window (zero black edges)
  vec2 offset = (uPointer - 0.5) * 0.012;
  vec2 baseUv = (vUv - 0.5) * 0.978 + 0.5 + offset;

  // Broadcast PVM input-switch transition peak at mid-wipe
  float burst = sin(clamp(uProgress, 0.0, 1.0) * 3.14159265);
  float band = floor(vUv.y * 28.0);
  float bandJitter = (hash11(band + floor(uTime * 36.0)) - 0.5) * 2.0;
  float syncMask = step(0.55, abs(bandJitter));
  float hSlip = bandJitter * syncMask * burst * 0.022;

  vec2 uv = baseUv + vec2(hSlip, 0.0);
  float chroma = burst * 0.0095;

  // Top-to-bottom broadcast wipe beam revealing the incoming thumbnail
  float wipeEdge = uProgress * 1.12 - 0.06;
  float mask = smoothstep(wipeEdge - 0.045, wipeEdge + 0.045, vUv.y);

  vec3 currColor = sampleSplit(uTexCurr, uv, chroma);
  vec3 prevColor = sampleSplit(uTexPrev, uv, chroma);
  vec3 color = mix(currColor, prevColor, mask);

  // Crisp Signal Vermilion phosphor beam riding the wipe edge during switch
  float beam = exp(-pow((vUv.y - wipeEdge) * 38.0, 2.0)) * burst;
  color += vec3(1.0, 0.31, 0.122) * beam * 0.55;

  // Whisper-quiet broadcast scanlines (strengthened briefly during switch)
  float scan = sin(vUv.y * 240.0 * 3.14159265);
  float scanStrength = 0.014 + burst * 0.045;
  color *= 1.0 - scanStrength * (0.5 - 0.5 * scan);

  // Subtle pointer-reactive studio glass specular highlight
  float specDist = length((vUv - uPointer) * vec2(1.77, 1.0));
  float sheen = exp(-specDist * specDist * 4.5) * 0.055;
  color += vec3(0.96, 0.97, 1.0) * sheen;

  // Brief semantic triage tint flash when K/L/R is pressed
  if (uFlash > 0.002) {
    float edgeGlow = 1.0 - clamp(length((vUv - 0.5) * vec2(1.4, 1.2)), 0.0, 1.0);
    color = mix(color, color + uFlashColor * 0.24, uFlash * (0.55 + 0.45 * (1.0 - edgeGlow)));
  }

  // Subtle Sony PVM monitor edge vignette
  vec2 vigUv = vUv * (1.0 - vUv);
  float vig = clamp(pow(vigUv.x * vigUv.y * 18.0, 0.14), 0.78, 1.0);
  color *= vig;

  gl_FragColor = vec4(color, 1.0);
}
`;

const FLASH_RGB = {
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

function createPlaceholderTexture(gl) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([17, 18, 20, 255]),
  );
  return tex;
}

export default function HeroPvmMonitor({
  items,
  activeIndex,
  flashSignal,
  pointerLocalRef,
}) {
  const canvasRef = useRef(null);
  const controllerRef = useRef(null);
  const [shaderActive, setShaderActive] = useState(false);

  const activeItem = items[activeIndex] || items[0];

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
    const uTexPrev = gl.getUniformLocation(program, 'uTexPrev');
    const uTexCurr = gl.getUniformLocation(program, 'uTexCurr');
    const uProgress = gl.getUniformLocation(program, 'uProgress');
    const uTime = gl.getUniformLocation(program, 'uTime');
    const uPointer = gl.getUniformLocation(program, 'uPointer');
    const uFlash = gl.getUniformLocation(program, 'uFlash');
    const uFlashColor = gl.getUniformLocation(program, 'uFlashColor');

    const textures = items.map(() => createPlaceholderTexture(gl));
    const loadedFlags = items.map(() => false);

    let contextLost = false;
    let isVisible = true;
    let rafId = 0;
    let startTime = performance.now();
    let lastTime = startTime;

    const state = {
      prevIndex: activeIndex,
      currIndex: activeIndex,
      progress: 1,
      switchStart: 0,
      flash: 0,
      flashColor: FLASH_RGB.vermilion,
      smoothPointer: { x: 0.5, y: 0.5 },
      ready: false,
    };

    const resize = () => {
      if (contextLost) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.max(1, Math.floor(rect.width * dpr));
      const nextH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
        gl.viewport(0, 0, nextW, nextH);
      }
    };

    const renderFrame = (now) => {
      rafId = 0;
      if (!isVisible || document.hidden || contextLost || !state.ready) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Exponential ease-out 380ms broadcast switch
      if (state.progress < 1) {
        const elapsed = (now - state.switchStart) / 380;
        if (elapsed >= 1) {
          state.progress = 1;
        } else {
          state.progress = 1 - Math.pow(2, -9 * elapsed);
        }
      }

      if (state.flash > 0.002) {
        state.flash *= Math.exp(-dt * 7.5);
      } else {
        state.flash = 0;
      }

      const targetPointer = pointerLocalRef?.current || {
        x: 0.5,
        y: 0.5,
        active: false,
      };
      const lerp = 1 - Math.exp(-dt * 9);
      state.smoothPointer.x += (targetPointer.x - state.smoothPointer.x) * lerp;
      state.smoothPointer.y += (targetPointer.y - state.smoothPointer.y) * lerp;

      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(aPosition);
      gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textures[state.prevIndex] || textures[0]);
      gl.uniform1i(uTexPrev, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, textures[state.currIndex] || textures[0]);
      gl.uniform1i(uTexCurr, 1);

      gl.uniform1f(uProgress, state.progress);
      gl.uniform1f(uTime, (now - startTime) * 0.001);
      gl.uniform2f(uPointer, state.smoothPointer.x, state.smoothPointer.y);
      gl.uniform1f(uFlash, state.flash);
      gl.uniform3fv(uFlashColor, state.flashColor);

      gl.drawArrays(gl.TRIANGLES, 0, 6);

      const pointerStillSettling =
        Math.abs(targetPointer.x - state.smoothPointer.x) > 0.001 ||
        Math.abs(targetPointer.y - state.smoothPointer.y) > 0.001;

      if (
        state.progress < 1 ||
        state.flash > 0.002 ||
        targetPointer.active ||
        pointerStillSettling
      ) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const wake = () => {
      if (!rafId && isVisible && !document.hidden && !contextLost && state.ready) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    controllerRef.current = {
      switchTo: (nextIndex) => {
        if (nextIndex === state.currIndex) return;
        state.prevIndex = state.currIndex;
        state.currIndex = nextIndex;
        state.progress = 0;
        state.switchStart = performance.now();
        wake();
      },
      flash: (tone) => {
        state.flash = 1;
        state.flashColor = FLASH_RGB[tone] || FLASH_RGB.vermilion;
        wake();
      },
      wake,
    };

    // Load all 3 generated thumbnails into GPU textures
    let cancelled = false;
    items.forEach((item, index) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (cancelled || contextLost) return;
        gl.bindTexture(gl.TEXTURE_2D, textures[index]);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          img,
        );
        loadedFlags[index] = true;
        if (loadedFlags[state.currIndex] && !state.ready) {
          state.ready = true;
          resize();
          setShaderActive(true);
        }
        wake();
      };
      img.src = item.thumbnail;
    });

    const handleContextLost = (event) => {
      event.preventDefault();
      contextLost = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      setShaderActive(false);
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            resize();
            wake();
          })
        : null;
    if (resizeObserver) resizeObserver.observe(canvas);

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = Boolean(entries[0]?.isIntersecting);
              if (isVisible) wake();
              else if (rafId) {
                window.cancelAnimationFrame(rafId);
                rafId = 0;
              }
            },
            { threshold: 0.01 },
          )
        : null;
    if (intersectionObserver) intersectionObserver.observe(canvas);

    canvas.addEventListener('webglcontextlost', handleContextLost);

    return () => {
      cancelled = true;
      controllerRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      if (!contextLost) {
        textures.forEach((tex) => gl.deleteTexture(tex));
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Trigger PVM broadcast wipe whenever activeIndex updates
  useEffect(() => {
    controllerRef.current?.switchTo(activeIndex);
  }, [activeIndex]);

  // Trigger semantic tint flash when K/L/R fires
  useEffect(() => {
    if (!flashSignal || !flashSignal.seq) return;
    controllerRef.current?.flash(flashSignal.tone);
  }, [flashSignal]);

  // Wake render loop when parent signals pointer hover motion
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const parent = canvas.parentElement;
    if (!parent) return undefined;

    const handleWake = () => controllerRef.current?.wake();
    parent.addEventListener('pointermove', handleWake, { passive: true });
    parent.addEventListener('pointerleave', handleWake, { passive: true });
    return () => {
      parent.removeEventListener('pointermove', handleWake);
      parent.removeEventListener('pointerleave', handleWake);
    };
  }, []);

  return (
    <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-suite-hairline bg-suite-canvas">
      {/* Real SSR / reduced-motion / fallback thumbnail image */}
      <img
        src={activeItem.thumbnail}
        alt={`${activeItem.title} — ${activeItem.subtitle}`}
        width={1280}
        height={720}
        loading="eager"
        decoding="async"
        className="w-full h-full object-cover block select-none"
      />

      {/* WebGL2 PVM Broadcast Monitor Shader Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 w-full h-full block transition-opacity duration-300 ${
          shaderActive ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Bottom readability scrim for title & duration telemetry */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0B0C0E]/95 via-[#0B0C0E]/55 to-transparent"
      />

      {/* Broadcast OSD: bottom-left title + bottom-right duration */}
      <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display font-bold text-sm sm:text-base text-ink-primary leading-tight truncate drop-shadow-sm">
            {activeItem.title}
          </p>
          <p className="text-[11px] sm:text-xs text-[#D1D7E2] truncate">
            {activeItem.subtitle}
          </p>
        </div>
        <span className="shrink-0 px-2 py-0.5 rounded bg-suite-canvas/90 border border-suite-hairline font-mono text-[11px] sm:text-xs tabular-nums text-ink-primary">
          {activeItem.duration}
        </span>
      </div>
    </div>
  );
}
