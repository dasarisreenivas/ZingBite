const BRAND_RED = '#F7374F';

export default function LoadingDots({ darkMode = true }) {
  const outer = darkMode ? '#A3A3A8' : '#52525B';
  const colors = [outer, BRAND_RED, outer];

  return (
    <div className="zb-loader-dots" aria-hidden="true">
      {colors.map((color, i) => (
        <span
          key={i}
          className={`zb-loader-dot ${i === 1 ? 'zb-loader-dot-active' : ''}`}
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  );
}
