import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IndianRupee, ClipboardList, Layers, Utensils, Clock } from 'lucide-react';
import AnalyticsDashboard from './AnalyticsDashboard';

const sampleMetrics = [
  { id: 'total-revenue', title: 'Total Revenue', value: 'Rs 0.00', icon: IndianRupee, trendPoints: [] },
  { id: 'active-orders', title: 'Active Orders', value: '0', icon: ClipboardList, trendPoints: [] },
  { id: 'quantity-requests', title: 'Quantity Requests', value: '0', icon: Layers, trendPoints: [] },
  { id: 'menu-items', title: 'Menu Items', value: '14', icon: Utensils, trendPoints: [] },
  { id: 'avg-order', title: 'Avg Order', value: 'Rs 0.00', icon: Clock, trendPoints: [] }
];

describe('AnalyticsDashboard Component', () => {
  it('renders the header title and subtitle correctly', () => {
    render(<AnalyticsDashboard />);
    expect(screen.getByText('Performance & Business Analytics')).toBeInTheDocument();
    expect(
      screen.getByText(/Real-time revenue metrics, order velocity, inventory health/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Refresh Analytics/i })).toBeInTheDocument();
  });

  it('preserves zero and empty states when no sales or best sellers exist', () => {
    render(<AnalyticsDashboard initialMetrics={sampleMetrics} />);

    expect(screen.getByRole('region', { name: /Total Revenue: Rs 0.00/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Active Orders: 0/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Quantity Requests: 0/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Menu Items: 14/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Avg Order: Rs 0.00/i })).toBeInTheDocument();

    expect(screen.getByText('No delivered sales in this period.')).toBeInTheDocument();
    expect(screen.getByText('No bestselling items in this period.')).toBeInTheDocument();
    expect(screen.getByText('Total Delivered Sales (Last 7 Days)')).toBeInTheDocument();
    expect(screen.getAllByText('Rs 0.00').length).toBeGreaterThanOrEqual(1);
  });

  it('renders bound sales data and best sellers from props', () => {
    const salesData = [
      { id: '0', date: '2026-12-01', numericValue: 1200, amount: 'Rs 1200.00', isPrimary: true },
      { id: '1', date: '2026-12-02', numericValue: 850, amount: 'Rs 850.00', isPrimary: true }
    ];
    const bestSellers = [
      { rank: 1, name: 'Butter Chicken', portions: 4, amount: 'Rs 1400.00', progressPercent: 100 },
      { rank: 2, name: 'Garlic Naan', portions: 2, amount: 'Rs 200.00', progressPercent: 50 }
    ];

    render(
      <AnalyticsDashboard
        initialMetrics={sampleMetrics}
        initialSalesData={salesData}
        initialBestSellers={bestSellers}
      />
    );

    expect(screen.getByText('2026-12-01')).toBeInTheDocument();
    expect(screen.getByText('Rs 1200.00')).toBeInTheDocument();
    expect(screen.getByText('2026-12-02')).toBeInTheDocument();
    expect(screen.getByText('Rs 850.00')).toBeInTheDocument();
    expect(screen.getByText('Rs 2050.00')).toBeInTheDocument();

    expect(screen.getByText('Butter Chicken')).toBeInTheDocument();
    expect(screen.getByText('4 portions')).toBeInTheDocument();
    expect(screen.getByText('Garlic Naan')).toBeInTheDocument();
    expect(screen.getByText('2 portions')).toBeInTheDocument();
  });

  it('notifies parent with numeric period when period selection changes', async () => {
    const onPeriodChange = vi.fn();
    render(<AnalyticsDashboard onPeriodChange={onPeriodChange} />);

    const periodBtn = screen.getByRole('button', { name: /Select analytics period/i });
    fireEvent.click(periodBtn);
    fireEvent.click(screen.getByRole('button', { name: 'Last 30 Days' }));

    await waitFor(() => {
      expect(onPeriodChange).toHaveBeenCalledWith(30);
    });
    expect(screen.getByText('Total Delivered Sales (Last 30 Days)')).toBeInTheDocument();
  });

  it('calls external refresh callback and shows confirmation toast', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    render(<AnalyticsDashboard onRefresh={onRefresh} />);

    fireEvent.click(screen.getByRole('button', { name: /Refresh Analytics/i }));

    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));
    await waitFor(() => {
      expect(screen.getByText('Analytics refreshed.')).toBeInTheDocument();
    });
  });

  it('does not render fake AI insight messages when FAB is enabled', () => {
    render(<AnalyticsDashboard showFab={true} />);

    fireEvent.click(screen.getByRole('button', { name: /AI Analytics Insights/i }));
    expect(screen.getByText('No AI insight is available for this report.')).toBeInTheDocument();
  });

  it('adapts to dark mode prop correctly', () => {
    const { container } = render(<AnalyticsDashboard darkMode={true} />);
    const dashboardRoot = container.querySelector('#analyticsDashboard');
    expect(dashboardRoot).toHaveAttribute('data-theme', 'dark');
    expect(dashboardRoot).toHaveClass('is-dark');
  });

  it('does not render manual theme switcher button in header', () => {
    render(<AnalyticsDashboard />);
    expect(screen.queryByRole('button', { name: /Switch to Dark Theme/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Switch to Light Theme/i })).not.toBeInTheDocument();
  });
});
