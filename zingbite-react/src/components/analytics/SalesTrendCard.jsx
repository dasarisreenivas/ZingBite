import React, { useState } from 'react';
import { ChartColumn } from 'lucide-react';
import PeriodSelector from './PeriodSelector';
import SalesChart from './SalesChart';
import SalesSummary from './SalesSummary';

/**
 * SalesTrendCard: Main left card of Analytics Grid
 */
export default function SalesTrendCard({
  title = 'Sales Trend',
  subtitle = 'Delivered sales by day',
  salesData,
  totalDeliveredSales = 'Rs 0.00',
  onPeriodChange
}) {
  const [selectedPeriod, setSelectedPeriod] = useState('Last 7 Days');

  const handlePeriodChange = (period) => {
    setSelectedPeriod(period);
    onPeriodChange?.(period);
  };

  return (
    <article className="pba-analytics-card pba-raised" aria-labelledby="sales-trend-title">
      
      {/* Card Header */}
      <div className="pba-card-header">
        <div className="pba-card-header-left">
          {/* Neumorphic 44px x 44px Icon Container */}
          <div className="pba-card-icon-wrap" aria-hidden="true">
            <ChartColumn size={20} strokeWidth={2} />
          </div>

          <div className="pba-card-header-text">
            <h2 id="sales-trend-title" className="pba-card-title">{title}</h2>
            <p className="pba-card-subtitle">{subtitle}</p>
          </div>
        </div>

        {/* Period Selector Dropdown */}
        <PeriodSelector
          selectedPeriod={selectedPeriod}
          onPeriodChange={handlePeriodChange}
        />
      </div>

      {/* Vertical Bar Chart */}
      <SalesChart salesData={salesData} />

      {/* Bottom Summary Control */}
      <SalesSummary
        label={`Total Delivered Sales (${selectedPeriod})`}
        amount={totalDeliveredSales}
      />
    </article>
  );
}
