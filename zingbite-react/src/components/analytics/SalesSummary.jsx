import React from 'react';
import { TrendingUp } from 'lucide-react';

/**
 * SalesSummary: Neumorphic summary pill at bottom of Sales Trend card
 */
export default function SalesSummary({
  label = 'Total Delivered Sales (7 Days)',
  amount = 'Rs 0.00'
}) {
  return (
    <div
      className="pba-chart-summary pba-small-raised"
      role="region"
      aria-label={`${label}: ${amount}`}
    >
      <div className="pba-summary-left">
        <div className="pba-summary-icon-wrap" aria-hidden="true">
          <TrendingUp size={16} strokeWidth={2.2} />
        </div>
        <span className="pba-summary-text">{label}</span>
      </div>

      <span className="pba-summary-amount">{amount}</span>
    </div>
  );
}
