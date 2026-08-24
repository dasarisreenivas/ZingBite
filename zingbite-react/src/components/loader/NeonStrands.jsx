import { useRef, useEffect, useState } from 'react';

const BRAND_RED = '#F7374F';

const STRANDS_CONFIG = [
  { key: 'redTop',    color: BRAND_RED, phase: 0,              speed: 1.5, freq: 2.0, ampScale: 1.0  },
  { key: 'whiteMid',                   phase: Math.PI * 0.67, speed: 1.5, freq: 2.0, ampScale: 0.95 },
  { key: 'redBottom', color: BRAND_RED, phase: Math.PI * 1.33, speed: 1.5, freq: 2.0, ampScale: 1.0  },
];

/**
 * Generates the deterministic mathematical SVG path for an ultra-thin neon strand.
 * - Converges to a single thin straight horizontal line (y = centerY) at the edges.
 * - Blooms into 3 thin, harmonic intertwined sinusoidal neon waves across the center.
 */
function generateStrandPath(width, height, time, strand, reducedMotion) {
  const centerY = height / 2;
  const waveWidth = Math.min(width * 0.7, 500); // Center wave region width
  const amplitude = Math.max(14, Math.min(height * 0.28, 22)); // Wave height
  const step = 2; // Fine resolution for silky smooth curves
  const pointCount = Math.ceil(width / step) + 1;
  const tTime = reducedMotion ? 0 : time;
  const centerX = width / 2;
  const halfWave = waveWidth / 2;

  let d = '';
  for (let i = 0; i < pointCount; i++) {
    const x = Math.min(i * step, width);
    const offsetFromCenter = x - centerX;

    let envelope = 0;
    if (Math.abs(offsetFromCenter) < halfWave) {
      // Smooth Hann window: exactly 1 at center, smoothly tapering to 0 at ±halfWave
      const norm = offsetFromCenter / halfWave; // -1 to +1
      envelope = 0.5 * (1 + Math.cos(norm * Math.PI));
    }

    // Sinusoidal wave flowing smoothly through the center
    const wave = Math.sin(
      (offsetFromCenter / waveWidth) * strand.freq * Math.PI * 2 -
      tTime * strand.speed +
      strand.phase
    );

    // Baseline is centerY for all strands; in the center they intertwine into thin waves
    const y = centerY + (wave * amplitude * strand.ampScale * envelope);

    if (i === 0) {
      d += `M ${x.toFixed(1)} ${y.toFixed(1)}`;
    } else {
      d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
    }
  }
  return d;
}

export default function NeonStrands({ darkMode = true }) {
  const svgRef = useRef(null);
  const animRef = useRef(null);
  const reducedMotionRef = useRef(false);

  // Direct DOM references to path elements for 60fps animations with zero React re-renders
  const pathRefs = useRef({
    redTop: { bloom: null, glow: null, core: null },
    whiteMid: { bloom: null, glow: null, core: null },
    redBottom: { bloom: null, glow: null, core: null },
  });

  const [dims, setDims] = useState(() => {
    if (typeof window !== 'undefined') {
      return { width: window.innerWidth || 1200, height: 80 };
    }
    return { width: 1200, height: 80 };
  });

  const middleColor = darkMode ? '#FFFFFF' : '#171717';

  /* ---- Reduced motion listener ---- */
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    try {
      const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (!mql) return;
      reducedMotionRef.current = mql.matches;
      const handler = (e) => {
        reducedMotionRef.current = e.matches;
      };
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', handler);
        return () => mql.removeEventListener('change', handler);
      }
    } catch {
      // Ignored in test / headless environments
    }
  }, []);

  /* ---- Resize listener ---- */
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    function handleResize() {
      const rect = svg.getBoundingClientRect();
      const w = Math.round(rect.width || window.innerWidth || 1200);
      const h = Math.round(rect.height || 80);
      setDims({ width: w, height: h });
    }

    handleResize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    if (ro) ro.observe(svg);
    window.addEventListener('resize', handleResize);

    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  /* ---- Smooth 60fps animation loop ---- */
  useEffect(() => {
    let startTime = null;

    function animate(timestamp) {
      if (!startTime) startTime = timestamp;
      const elapsed = (timestamp - startTime) / 1000;
      const time = reducedMotionRef.current ? 0 : elapsed;

      const { width, height } = dims;

      STRANDS_CONFIG.forEach((config) => {
        const strandColor = config.key === 'whiteMid' ? middleColor : config.color;
        const strandData = { ...config, color: strandColor };
        const d = generateStrandPath(width, height, time, strandData, reducedMotionRef.current);

        const refs = pathRefs.current[config.key];
        if (refs.bloom) refs.bloom.setAttribute('d', d);
        if (refs.glow) refs.glow.setAttribute('d', d);
        if (refs.core) refs.core.setAttribute('d', d);
      });

      animRef.current = requestAnimationFrame(animate);
    }

    animRef.current = requestAnimationFrame(animate);

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [dims, middleColor]);

  // Initial static paths for instant synchronous render
  const initialPaths = {
    redTop: generateStrandPath(dims.width, dims.height, 0, STRANDS_CONFIG[0], false),
    whiteMid: generateStrandPath(dims.width, dims.height, 0, { ...STRANDS_CONFIG[1], color: middleColor }, false),
    redBottom: generateStrandPath(dims.width, dims.height, 0, STRANDS_CONFIG[2], false),
  };

  return (
    <svg
      ref={svgRef}
      className="zb-loader-strands"
      viewBox={`0 0 ${dims.width} ${dims.height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        {/* Subtle ethereal outer bloom */}
        <filter id="zb-strand-bloom" x="-20%" y="-100%" width="140%" height="300%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>

        {/* Tight, sharp neon glow filter */}
        <filter id="zb-strand-glow" x="-20%" y="-100%" width="140%" height="300%">
          <feGaussianBlur stdDeviation="1.1" />
        </filter>
      </defs>

      {/* Red Wave 1 (Brand Red #F7374F) */}
      <g className="zb-strand-group">
        {/* Layer 1: Soft outer bloom */}
        <path
          ref={(el) => (pathRefs.current.redTop.bloom = el)}
          d={initialPaths.redTop}
          fill="none"
          stroke={BRAND_RED}
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.25"
          filter="url(#zb-strand-bloom)"
        />
        {/* Layer 2: Tight neon glow */}
        <path
          ref={(el) => (pathRefs.current.redTop.glow = el)}
          d={initialPaths.redTop}
          fill="none"
          stroke={BRAND_RED}
          strokeWidth="2.0"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.75"
          filter="url(#zb-strand-glow)"
        />
        {/* Layer 3: Razor-thin crisp core */}
        <path
          ref={(el) => (pathRefs.current.redTop.core = el)}
          d={initialPaths.redTop}
          fill="none"
          stroke={BRAND_RED}
          strokeWidth="0.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="1.0"
        />
      </g>

      {/* White Wave (Pure White #FFFFFF in Dark Mode / Dark #171717 in Light Mode) */}
      <g className="zb-strand-group">
        {/* Layer 1: Soft outer bloom */}
        <path
          ref={(el) => (pathRefs.current.whiteMid.bloom = el)}
          d={initialPaths.whiteMid}
          fill="none"
          stroke={middleColor}
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={darkMode ? '0.30' : '0.12'}
          filter="url(#zb-strand-bloom)"
        />
        {/* Layer 2: Tight neon glow */}
        <path
          ref={(el) => (pathRefs.current.whiteMid.glow = el)}
          d={initialPaths.whiteMid}
          fill="none"
          stroke={middleColor}
          strokeWidth="2.0"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={darkMode ? '0.80' : '0.45'}
          filter="url(#zb-strand-glow)"
        />
        {/* Layer 3: Razor-thin crisp core */}
        <path
          ref={(el) => (pathRefs.current.whiteMid.core = el)}
          d={initialPaths.whiteMid}
          fill="none"
          stroke={middleColor}
          strokeWidth="0.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="1.0"
        />
      </g>

      {/* Red Wave 2 (Brand Red #F7374F) */}
      <g className="zb-strand-group">
        {/* Layer 1: Soft outer bloom */}
        <path
          ref={(el) => (pathRefs.current.redBottom.bloom = el)}
          d={initialPaths.redBottom}
          fill="none"
          stroke={BRAND_RED}
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.25"
          filter="url(#zb-strand-bloom)"
        />
        {/* Layer 2: Tight neon glow */}
        <path
          ref={(el) => (pathRefs.current.redBottom.glow = el)}
          d={initialPaths.redBottom}
          fill="none"
          stroke={BRAND_RED}
          strokeWidth="2.0"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.75"
          filter="url(#zb-strand-glow)"
        />
        {/* Layer 3: Razor-thin crisp core */}
        <path
          ref={(el) => (pathRefs.current.redBottom.core = el)}
          d={initialPaths.redBottom}
          fill="none"
          stroke={BRAND_RED}
          strokeWidth="0.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="1.0"
        />
      </g>
    </svg>
  );
}
