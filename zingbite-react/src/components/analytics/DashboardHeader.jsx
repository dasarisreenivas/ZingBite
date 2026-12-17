import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';

/**
 * DashboardHeader: Top header with title, subtitle, and refresh button
 */
export default function DashboardHeader({
  title = 'Performance & Business Analytics',
  subtitle = 'Real-time revenue metrics, order velocity, inventory health, and sales trends',
  onRefresh,
  isRefreshing = false
}) {
  const [internalSpin, setInternalSpin] = useState(false);

  const handleRefreshClick = () => {
    setInternalSpin(true);
    onRefresh?.();
    setTimeout(() => {
      setInternalSpin(false);
    }, 750);
  };

  const spinning = isRefreshing || internalSpin;

  return (
    <header className="pba-header" role="banner">
      {/* Left: Titles */}
      <div className="pba-header-left">
        <h1 className="pba-header-title">{title}</h1>
        <p className="pba-header-subtitle">{subtitle}</p>
      </div>

      {/* Right: Actions */}
      <div className="pba-header-right">
        {/* Refresh Analytics Button */}
        <button
          type="button"
          className="pba-refresh-btn"
          onClick={handleRefreshClick}
          disabled={spinning}
          aria-label="Refresh Analytics"
        >
          <RefreshCw
            size={18}
            strokeWidth={2.4}
            className={`pba-refresh-icon ${spinning ? 'is-spinning' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh Analytics</span>
        </button>
      </div>
    </header>
  );
}
