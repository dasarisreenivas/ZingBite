const LOGO_PATH =
  'M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4';

export default function ZingBiteLogo({ size }) {
  return (
    <div className="zb-loader-logo">
      <svg
        viewBox="0 0 24 24"
        className="zb-loader-logo-svg"
        style={size ? { width: size, height: size } : undefined}
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        shapeRendering="geometricPrecision"
      >
        {/* Soft background glow trace underneath */}
        <path
          d={LOGO_PATH}
          fill="none"
          stroke="#F7374F"
          strokeWidth="3.0"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.25"
        />

        {/* Primary 4K razor-sharp vector outline — 100% crisp without destructive blur */}
        <path
          d={LOGO_PATH}
          fill="none"
          stroke="#F7374F"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Shimmer tail — smooth trailing highlight */}
        <path
          d={LOGO_PATH}
          fill="none"
          stroke="rgba(255, 170, 185, 0.45)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength="1"
          strokeDasharray="0.2 0.8"
          className="zb-logo-shimmer zb-logo-shimmer-tail"
        />

        {/* Shimmer highlight — bright leading core glint */}
        <path
          d={LOGO_PATH}
          fill="none"
          stroke="rgba(255, 245, 248, 0.95)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength="1"
          strokeDasharray="0.08 0.92"
          className="zb-logo-shimmer zb-logo-shimmer-head"
        />
      </svg>
    </div>
  );
}
