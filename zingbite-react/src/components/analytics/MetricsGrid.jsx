import React from 'react';
import { IndianRupee, ClipboardList, Layers, Utensils, Clock } from 'lucide-react';
import MetricCard from './MetricCard';

const DEFAULT_METRICS = [];

/**
 * MetricsGrid: 5-column responsive KPI metric cards section
 */
export default function MetricsGrid({ metrics = DEFAULT_METRICS }) {
  return (
    <section className="pba-metrics-grid" aria-label="Key Performance Indicators">
      {metrics.map((metric) => (
        <MetricCard
          key={metric.id}
          title={metric.title}
          value={metric.value}
          icon={metric.icon}
          trendPoints={metric.trendPoints}
        />
      ))}
    </section>
  );
}
