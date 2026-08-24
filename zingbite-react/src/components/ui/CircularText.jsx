import { useMemo, useState } from 'react';
import './CircularText.css';

/**
 * Inline ZingBite vector flame logo separator.
 * Uses exact SVG path requested and supports theme color or currentColor.
 */
export const ZingBiteLogo = ({ size = 15, color, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={`zingbite-logo-separator ${className}`}
    style={color ? { color } : undefined}
  >
    <path
      d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"
      fill={color || 'currentColor'}
    />
  </svg>
);

/**
 * CircularText Component
 * Renders category text repeating along a circle separated by ZingBiteLogo SVGs.
 *
 * @param {string} text - The category or phrase to repeat.
 * @param {number} spinDuration - Seconds per 360-degree revolution (default 20s).
 * @param {string} onHover - Hover behavior ('speedUp', 'pause', 'none').
 * @param {number} radius - Radius in pixels for the circular path (default 68).
 * @param {number} logoSize - Size in px for the ZingBiteLogo SVG (default 15).
 * @param {string} logoColor - Theme color for the logo separator (defaults to category accent / ZingBite brand red).
 * @param {React.ReactNode} children - Center element (e.g. 3D category image).
 * @param {string} className - Additional CSS class name.
 */
export default function CircularText({
  text = 'Category',
  spinDuration = 20,
  onHover = 'speedUp',
  radius = 68,
  logoSize = 15,
  logoColor,
  children,
  className = '',
}) {
  const [isHovered, setIsHovered] = useState(false);

  const tokens = useMemo(() => {
    const raw = String(text || '').trim().toUpperCase();
    if (!raw) return [];

    const cycleLength = raw.length + 3; // text + space + logo + space
    const repeatCount = Math.max(2, Math.min(6, Math.round(34 / cycleLength)));

    const result = [];
    for (let r = 0; r < repeatCount; r++) {
      for (let i = 0; i < raw.length; i++) {
        result.push({ type: 'char', value: raw[i], id: `c-${r}-${i}` });
      }
      result.push({ type: 'space', value: ' ', id: `s1-${r}` });
      result.push({ type: 'logo', value: null, id: `logo-${r}` });
      result.push({ type: 'space', value: ' ', id: `s2-${r}` });
    }

    const total = result.length;
    return result.map((token, idx) => ({
      ...token,
      angle: (idx / total) * 360,
    }));
  }, [text]);

  const speedClass = onHover === 'speedUp' && isHovered ? 'speed-up' : '';
  const pauseClass = onHover === 'pause' && isHovered ? 'paused' : '';

  return (
    <div
      className={`circular-text-container ${className}`}
      style={{
        '--radius': `${radius}px`,
        '--spin-duration': `${spinDuration}s`,
        ...(logoColor ? { '--logo-color': logoColor } : {}),
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Rotating Circular Ring */}
      <div
        className={`circular-text-ring ${speedClass} ${pauseClass}`}
        aria-hidden="true"
      >
        {tokens.map((token) => (
          <span
            key={token.id}
            className={`circular-text-item ${token.type}`}
            style={{
              transform: `translate(-50%, -50%) rotate(${token.angle}deg) translateY(-${radius}px)`,
            }}
          >
            {token.type === 'char' && token.value}
            {token.type === 'logo' && <ZingBiteLogo size={logoSize} color={logoColor} />}
            {token.type === 'space' && '\u00A0'}
          </span>
        ))}
      </div>

      {/* Accessible Screen-Reader Label */}
      <span className="sr-only">{text}</span>

      {/* Center 3D Content (e.g. food image) */}
      {children && <div className="circular-text-center">{children}</div>}
    </div>
  );
}
