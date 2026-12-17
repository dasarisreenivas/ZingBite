import React from 'react';

const DEFAULT_SALES_DATA = [];

/**
 * SalesChart: Responsive vertical bar chart with 3D neumorphic pillars and exact reference layout
 */
export default function SalesChart({ salesData = DEFAULT_SALES_DATA }) {
  if (!salesData.length) return <p role="status">No delivered sales in this period.</p>;
  const maxScale = Math.max(1, ...salesData.map(item => item.numericValue));
  const axisSteps = [1, 0.75, 0.5, 0.25, 0].map(ratio => Math.round(maxScale * ratio).toLocaleString('en-IN'));
  return (
    <div className="pba-chart-container" role="region" aria-label="Delivered sales vertical bar chart">
      <div className="pba-chart-viewport">
        
        {/* Y-Axis scale labels */}
        <div className="pba-chart-y-axis" aria-hidden="true">
          {axisSteps.map((step) => (
            <span key={step} className="pba-y-label">{step}</span>
          ))}
        </div>

        {/* Plot Area */}
        <div className="pba-chart-plot-area">
          
          {/* Subtle Horizontal Dotted Gridlines */}
          <div className="pba-chart-gridlines" aria-hidden="true">
            {axisSteps.map((step, idx) => (
              <div key={idx} className="pba-gridline" />
            ))}
          </div>

          {/* Bar Columns */}
          <div className="pba-bars-row">
            {salesData.map((item) => {
              // Calculate proportion based on 8000 max scale
              const heightPercent = Math.min(Math.max((item.numericValue / maxScale) * 100, 4), 98);

              return (
                <div key={item.id} className="pba-bar-column">
                  {/* Amount above bar */}
                  <span className="pba-bar-amount">{item.amount}</span>

                  {item.isPrimary ? (
                    /* Primary Tall Dominant Bar (August 23) */
                    <div
                      className="pba-bar-pillar pba-bar-primary"
                      style={{ height: `${heightPercent}%` }}
                      title={`${item.date}: ${item.amount}`}
                    />
                  ) : (
                    /* Slot Pillar with Red Fill (Sept 01, 02, 03) */
                    <div
                      className="pba-bar-pillar pba-bar-slot"
                      style={{ height: `${heightPercent}%` }}
                      title={`${item.date}: ${item.amount}`}
                    >
                      <div
                        className="pba-bar-slot-fill"
                        style={{ height: '100%' }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

        </div>

      </div>

      {/* X-Axis Dates */}
      <div className="pba-chart-x-axis" aria-hidden="true">
        {salesData.map((item) => (
          <span key={item.id} className="pba-x-label">
            {item.date}
          </span>
        ))}
      </div>
    </div>
  );
}
