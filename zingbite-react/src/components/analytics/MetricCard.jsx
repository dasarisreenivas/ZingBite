import React from 'react';

/**
 * Generates an SVG path string from an array of normalized trend points (0 - 100)
 */
function generateSparklinePath(points, width = 80, height = 22) {
  if (!points || points.length < 2) return '';
  const step = width / (points.length - 1);
  return points
    .map((val, i) => {
      const x = (i * step).toFixed(1);
      // Invert Y coordinate so higher values are higher visually
      const y = (height - (val / 100) * (height - 4) - 2).toFixed(1);
      return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
    })
    .join(' ');
}

/**
 * MetricCard: Reusable KPI metric card with neumorphic raised depth and subtle sparkline
 */
export default function MetricCard({
  title,
  value,
  icon: Icon,
  trendPoints = [],
  className = ''
}) {
  const pathD = generateSparklinePath(trendPoints, 80, 22);

  return (
    <div
      className={`pba-metric-card pba-raised ${className}`}
      role="region"
      aria-label={`${title}: ${value}`}
    >
      <div className="pba-metric-main-content">
        {/* Neumorphic 56px x 56px icon container */}
        <div className="pba-icon-container" aria-hidden="true">
          {Icon && <Icon size={24} strokeWidth={2} />}
        </div>

        {/* Text Details */}
        <div className="pba-metric-details">
          <span className="pba-metric-label">{title}</span>
          <span className="pba-metric-value">{value}</span>
        </div>
      </div>

      {/* Subtle Trend Sparkline */}
      <svg
        className="pba-metric-sparkline"
        viewBox="0 0 80 22"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path d={pathD} className="pba-sparkline-path" />
      </svg>
    </div>
  );
}
