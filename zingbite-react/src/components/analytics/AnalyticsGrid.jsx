import React from 'react';
import SalesTrendCard from './SalesTrendCard';
import BestSellersCard from './BestSellersCard';

/**
 * AnalyticsGrid: 2-column main analytics section (Sales Trend + Best Sellers)
 */
export default function AnalyticsGrid({
  salesData,
  bestSellers,
  totalDeliveredSales,
  onPeriodChange
}) {
  return (
    <section className="pba-analytics-grid" aria-label="Detailed Sales and Performance Analytics">
      {/* 1. Left: Sales Trend Card */}
      <SalesTrendCard
        salesData={salesData}
        totalDeliveredSales={totalDeliveredSales}
        onPeriodChange={onPeriodChange}
      />

      {/* 2. Right: Best Sellers Card */}
      <BestSellersCard
        items={bestSellers}
      />
    </section>
  );
}
