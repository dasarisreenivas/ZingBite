import { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import './MorphSlider.css';

export const DEFAULT_MORPH_IMAGES = [
  {
    id: 'mountain',
    src: 'https://images.unsplash.com/photo-1563379926898-05f4575a45d8?q=80&w=1400&auto=format&fit=crop',
    title: '50% OFF',
    subtitle: 'Up to ₹100 | Use Code: ZING50',
    badge: 'Promo',
    code: 'ZING50',
    tintVariant: 'discount',
  },
  {
    id: 'sunrise',
    src: 'https://images.unsplash.com/photo-1600891964599-f61ba0e24092?q=80&w=1400&auto=format&fit=crop',
    title: 'Free Delivery',
    subtitle: 'On orders above ₹299',
    badge: 'Promo',
    code: 'FREEDEL',
    tintVariant: 'delivery',
  },
  {
    id: 'strawberry',
    src: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?q=80&w=1400&auto=format&fit=crop',
    title: 'Mega Feast',
    subtitle: 'Flat ₹120 off on biryanis, pizzas & burgers',
    badge: 'Promo',
    code: 'FEAST120',
    tintVariant: 'feast',
  },
];

const VS_SOURCE = `
attribute vec2 aPosition;
attribute vec2 aUv;
varying vec2 vUv;

void main() {
  vUv = aUv;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FS_SOURCE = `
precision highp float;

varying vec2 vUv;

uniform sampler2D uTexture1;
uniform sampler2D uTexture2;
uniform float uProgress;
uniform float uIntensity;
uniform float uAberration;
uniform float uDrift;
uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uTexRes1;
uniform vec2 uTexRes2;

vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                      -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v -   i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0))
                 + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float fbm(vec2 p) {
  float total = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    total += snoise(p) * amp;
    p = p * 2.0 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return total;
}

vec2 getCoverUv(vec2 uv, vec2 screenRes, vec2 texRes) {
  if (texRes.x <= 0.0 || texRes.y <= 0.0 || screenRes.x <= 0.0 || screenRes.y <= 0.0) {
    return uv;
  }
  float screenAspect = screenRes.x / screenRes.y;
  float texAspect = texRes.x / texRes.y;
  vec2 scale = vec2(1.0);
  vec2 offset = vec2(0.0);
  if (screenAspect > texAspect) {
    scale = vec2(1.0, texAspect / screenAspect);
    offset = vec2(0.0, (1.0 - scale.y) * 0.5);
  } else {
    scale = vec2(screenAspect / texAspect, 1.0);
    offset = vec2((1.0 - scale.x) * 0.5, 0.0);
  }
  return uv * scale + offset;
}

void main() {
  vec2 uv1 = getCoverUv(vUv, uResolution, uTexRes1);
  vec2 uv2 = getCoverUv(vUv, uResolution, uTexRes2);

  // Continuous sinusoidal envelope — 0 at 0.0 and 1.0, peaks at 0.5
  float envelope = sin(uProgress * 3.141592653589793);
  float dispStrength = uIntensity * envelope * 0.24;
  float abStrength = uAberration * envelope * 0.026;
  float driftOffset = uTime * uDrift * 0.3;

  vec2 noiseUv = vUv * 3.0 + vec2(driftOffset, driftOffset * 0.6);
  float n1 = fbm(noiseUv);
  float n2 = fbm(noiseUv + vec2(4.3, 2.1));
  vec2 disp = vec2(n1, n2) * dispStrength;

  vec2 dUv1 = uv1 + disp * uProgress;
  vec2 dUv2 = uv2 - disp * (1.0 - uProgress);

  // Smooth chromatic aberration with no discontinuous branching
  float r1 = texture2D(uTexture1, dUv1 + vec2(abStrength, 0.0)).r;
  float g1 = texture2D(uTexture1, dUv1).g;
  float b1 = texture2D(uTexture1, dUv1 - vec2(abStrength, 0.0)).b;
  vec4 col1 = vec4(r1, g1, b1, 1.0);

  float r2 = texture2D(uTexture2, dUv2 + vec2(abStrength, 0.0)).r;
  float g2 = texture2D(uTexture2, dUv2).g;
  float b2 = texture2D(uTexture2, dUv2 - vec2(abStrength, 0.0)).b;
  vec4 col2 = vec4(r2, g2, b2, 1.0);

  float blendProgress = smoothstep(0.0, 1.0, uProgress);
  gl_FragColor = mix(col1, col2, blendProgress);
}
`;

function easePower2InOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function createProgram(gl, vsSource, fsSource) {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vs, vsSource);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    console.error('Vertex shader error:', gl.getShaderInfoLog(vs));
    gl.deleteShader(vs);
    return null;
  }

  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fs, fsSource);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    console.error('Fragment shader error:', gl.getShaderInfoLog(fs));
    gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Program link error:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }

  return program;
}

function createTexture(gl, image) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  return texture;
}

export default function MorphSlider({
  images = DEFAULT_MORPH_IMAGES,
  intensity = 0.55,
  aberration = 0.35,
  drift = 0.4,
  duration = 1.7,
  interval = 3800,
  autoplay = true,
  onSlideClick,
  className = '',
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const glRef = useRef(null);
  const programRef = useRef(null);
  const texturesRef = useRef([]);
  const animFrameRef = useRef(null);
  const autoplayTimerRef = useRef(null);
  const isTransitioningRef = useRef(false);
  const touchStartXRef = useRef(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoaded, setIsLoaded] = useState(false);

  const activeIndexRef = useRef(0);

  const imageList = useMemo(() => {
    return images && images.length > 0 ? images : DEFAULT_MORPH_IMAGES;
  }, [images]);

  /* ---- Seamless WebGL & Overlay Transition ---- */
  const startTransition = useCallback((targetIndex) => {
    if (isTransitioningRef.current) return;
    const fromIdx = activeIndexRef.current;
    if (fromIdx === targetIndex) return;

    const gl = glRef.current;
    const program = programRef.current;
    const textures = texturesRef.current;

    if (!gl || !program || !textures[fromIdx] || !textures[targetIndex]) {
      activeIndexRef.current = targetIndex;
      setCurrentIndex(targetIndex);
      return;
    }

    isTransitioningRef.current = true;
    // Update React index simultaneously for AnimatePresence overlay crossfade
    setCurrentIndex(targetIndex);

    const startTime = performance.now();
    const durationMs = duration * 1000;

    const uProgressLoc = gl.getUniformLocation(program, 'uProgress');
    const uTimeLoc = gl.getUniformLocation(program, 'uTime');
    const uTexture1Loc = gl.getUniformLocation(program, 'uTexture1');
    const uTexture2Loc = gl.getUniformLocation(program, 'uTexture2');
    const uTexRes1Loc = gl.getUniformLocation(program, 'uTexRes1');
    const uTexRes2Loc = gl.getUniformLocation(program, 'uTexRes2');

    const tex1 = textures[fromIdx];
    const tex2 = textures[targetIndex];

    function render(now) {
      const elapsed = now - startTime;
      const linearProgress = Math.min(Math.max(elapsed / durationMs, 0.0), 1.0);
      const easedProgress = easePower2InOut(linearProgress);

      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex1.texture);
      gl.uniform1i(uTexture1Loc, 0);
      gl.uniform2f(uTexRes1Loc, tex1.width, tex1.height);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, tex2.texture);
      gl.uniform1i(uTexture2Loc, 1);
      gl.uniform2f(uTexRes2Loc, tex2.width, tex2.height);

      gl.uniform1f(uProgressLoc, easedProgress);
      gl.uniform1f(uTimeLoc, elapsed / 1000.0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (linearProgress < 1.0) {
        animFrameRef.current = requestAnimationFrame(render);
      } else {
        // Settle resting frame cleanly: texture2 becomes active resting texture
        gl.uniform1f(uProgressLoc, 0.0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex2.texture);
        gl.uniform1i(uTexture1Loc, 0);
        gl.uniform2f(uTexRes1Loc, tex2.width, tex2.height);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        activeIndexRef.current = targetIndex;
        isTransitioningRef.current = false;
      }
    }

    animFrameRef.current = requestAnimationFrame(render);
  }, [duration]);

  const handleNext = useCallback(() => {
    if (isTransitioningRef.current) return;
    const nextIdx = (activeIndexRef.current + 1) % imageList.length;
    startTransition(nextIdx);
  }, [imageList.length, startTransition]);

  /* ---- Initialize WebGL & Preload Textures ---- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let gl = null;
    try {
      gl = canvas.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: false }) ||
           canvas.getContext('experimental-webgl');
    } catch {
      gl = null;
    }

    if (!gl) {
      console.warn('WebGL is not available in current environment.');
      setIsLoaded(true);
      return;
    }

    glRef.current = gl;

    const program = createProgram(gl, VS_SOURCE, FS_SOURCE);
    if (!program) return;
    programRef.current = program;

    const vertices = new Float32Array([
      -1.0, -1.0,  0.0, 0.0,
       1.0, -1.0,  1.0, 0.0,
      -1.0,  1.0,  0.0, 1.0,
       1.0,  1.0,  1.0, 1.0,
    ]);

    const vertexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    const aPosLoc = gl.getAttribLocation(program, 'aPosition');
    const aUvLoc = gl.getAttribLocation(program, 'aUv');

    gl.enableVertexAttribArray(aPosLoc);
    gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 16, 0);

    gl.enableVertexAttribArray(aUvLoc);
    gl.vertexAttribPointer(aUvLoc, 2, gl.FLOAT, false, 16, 8);

    gl.useProgram(program);

    const uIntensityLoc = gl.getUniformLocation(program, 'uIntensity');
    const uAberrationLoc = gl.getUniformLocation(program, 'uAberration');
    const uDriftLoc = gl.getUniformLocation(program, 'uDrift');
    const uResolutionLoc = gl.getUniformLocation(program, 'uResolution');
    const uProgressLoc = gl.getUniformLocation(program, 'uProgress');
    const uTimeLoc = gl.getUniformLocation(program, 'uTime');

    gl.uniform1f(uIntensityLoc, intensity);
    gl.uniform1f(uAberrationLoc, aberration);
    gl.uniform1f(uDriftLoc, drift);
    gl.uniform1f(uProgressLoc, 0.0);
    gl.uniform1f(uTimeLoc, 0.0);

    function resize() {
      if (!canvas || !gl) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2);
      const w = Math.round(rect.width * dpr) || 800;
      const h = Math.round(rect.height * dpr) || 450;

      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
        gl.useProgram(program);
        gl.uniform2f(uResolutionLoc, w, h);

        if (!isTransitioningRef.current && texturesRef.current[activeIndexRef.current]) {
          const currentTex = texturesRef.current[activeIndexRef.current];
          const uTex1Loc = gl.getUniformLocation(program, 'uTexture1');
          const uTexRes1Loc = gl.getUniformLocation(program, 'uTexRes1');
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, currentTex.texture);
          gl.uniform1i(uTex1Loc, 0);
          gl.uniform2f(uTexRes1Loc, currentTex.width, currentTex.height);
          gl.uniform1f(uProgressLoc, 0.0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }
    }

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(canvas);

    let loadedCount = 0;
    const loadedTextures = [];

    imageList.forEach((item, index) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = item.src;
      img.onload = () => {
        if (!gl) return;
        const texture = createTexture(gl, img);
        loadedTextures[index] = {
          texture,
          width: img.naturalWidth || 1600,
          height: img.naturalHeight || 900,
        };
        loadedCount++;

        if (loadedCount === imageList.length) {
          texturesRef.current = loadedTextures;
          setIsLoaded(true);

          const initTex = loadedTextures[0];
          const uTex1Loc = gl.getUniformLocation(program, 'uTexture1');
          const uTexRes1Loc = gl.getUniformLocation(program, 'uTexRes1');
          gl.useProgram(program);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, initTex.texture);
          gl.uniform1i(uTex1Loc, 0);
          gl.uniform2f(uTexRes1Loc, initTex.width, initTex.height);
          gl.uniform1f(uProgressLoc, 0.0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      };
      img.onerror = () => {
        console.error('Failed to load MorphSlider image:', item.src);
        loadedCount++;
        if (loadedCount === imageList.length) {
          texturesRef.current = loadedTextures;
          setIsLoaded(true);
        }
      };
    });

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (ro) ro.disconnect();
      if (gl) {
        texturesRef.current.forEach((t) => {
          if (t?.texture) gl.deleteTexture(t.texture);
        });
        if (vertexBuffer) gl.deleteBuffer(vertexBuffer);
        if (program) gl.deleteProgram(program);
      }
    };
  }, [imageList, intensity, aberration, drift]);

  /* ---- Autoplay Cycle ---- */
  useEffect(() => {
    if (!autoplay || !isLoaded || imageList.length <= 1) return;

    if (autoplayTimerRef.current) {
      clearInterval(autoplayTimerRef.current);
    }

    autoplayTimerRef.current = setInterval(() => {
      handleNext();
    }, interval);

    return () => {
      if (autoplayTimerRef.current) clearInterval(autoplayTimerRef.current);
    };
  }, [autoplay, isLoaded, imageList.length, interval, handleNext, currentIndex]);

  /* ---- Drag / Swipe Handlers ---- */
  const handleTouchStart = (e) => {
    touchStartXRef.current = e.touches ? e.touches[0].clientX : e.clientX;
  };

  const handleTouchEnd = (e) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches ? e.changedTouches[0].clientX : e.clientX;
    const diff = touchStartXRef.current - endX;
    touchStartXRef.current = null;

    if (Math.abs(diff) > 45) {
      if (diff > 0) {
        handleNext();
      } else {
        const prevIdx = (currentIndex - 1 + imageList.length) % imageList.length;
        startTransition(prevIdx);
      }
    }
  };

  const currentItem = imageList[currentIndex] || imageList[0];

  return (
    <div
      ref={containerRef}
      className={`morph-slider-container ${className}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onMouseDown={handleTouchStart}
      onMouseUp={handleTouchEnd}
      role="region"
      aria-roledescription="carousel"
      aria-label="Hot Deals & Offers Morph Slider"
    >
      {/* WebGL Canvas Shader Viewport */}
      <canvas ref={canvasRef} className="morph-slider-canvas" aria-hidden="true" />

      {/* Fallback Static Image (for SEO / Non-WebGL environments) */}
      {!isLoaded && (
        <img
          src={currentItem?.src}
          alt={currentItem?.title || 'Offer'}
          className="morph-slider-fallback"
        />
      )}

      {/* Synchronized Fluid Morphing Text & Mascot Overlay */}
      <AnimatePresence mode="popLayout" initial={false}>
        {currentItem && (
          <motion.div
            key={currentItem.id || currentIndex}
            className={`morph-slider-overlay morph-slider-tint-${currentItem.tintVariant || 'discount'} ${currentItem.characterImage ? 'morph-with-character' : ''}`}
            initial={{ opacity: 0, y: 22, filter: 'blur(5px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -22, filter: 'blur(5px)' }}
            transition={{ duration: Math.max(0.6, duration * 0.65), ease: [0.16, 1, 0.3, 1] }}
            onClick={() => onSlideClick && onSlideClick(currentItem, currentIndex)}
          >
            {currentItem.badge && (
              <span className="morph-slider-tag">{currentItem.badge}</span>
            )}
            <div className="morph-slider-content">
              <span className="morph-slider-kicker">ZingBite Presents</span>
              <strong className="morph-slider-title">{currentItem.title}</strong>
              <span className="morph-slider-description">{currentItem.subtitle}</span>
            </div>
            <div className="morph-slider-footer">
              <span>{currentItem.code ? `Code ${currentItem.code}` : 'Tap to redeem'}</span>
              <span className="morph-slider-arrow">&rarr;</span>
            </div>
            {currentItem.characterImage && (
              <motion.img
                key={`char-${currentItem.id || currentIndex}`}
                className="morph-slider-character"
                src={currentItem.characterImage}
                alt=""
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.9, x: 20 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.9, x: -20 }}
                transition={{ duration: Math.max(0.6, duration * 0.65), ease: [0.16, 1, 0.3, 1] }}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Smooth Pill Indicators (no chevrons) */}
      {imageList.length > 1 && (
        <nav className="morph-slider-indicators" aria-label="Slide indicators">
          {imageList.map((item, idx) => {
            const isActive = idx === currentIndex;
            return (
              <button
                key={item.id || idx}
                type="button"
                className={`morph-slider-dot ${isActive ? 'active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  startTransition(idx);
                }}
                aria-label={`Go to slide ${idx + 1}: ${item.title || ''}`}
                aria-current={isActive ? 'true' : 'false'}
              />
            );
          })}
        </nav>
      )}
    </div>
  );
}
