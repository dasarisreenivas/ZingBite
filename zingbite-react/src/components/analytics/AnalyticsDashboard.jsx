import React, { useState, useEffect, useContext } from 'react';
import './AnalyticsDashboard.css';
import DashboardHeader from './DashboardHeader';
import MetricsGrid from './MetricsGrid';
import AnalyticsGrid from './AnalyticsGrid';
import FloatingActionButton from './FloatingActionButton';
import { ThemeContext } from '../../context/ThemeContext';

export default function AnalyticsDashboard({
  initialSalesData = [],
  initialBestSellers = [],
  initialMetrics = [],
  onPeriodChange,
  darkMode: controlledDark,
  onRefresh: externalRefresh,
  showFab = false,
  className = ''
}) {
  const themeContext = useContext(ThemeContext);
  const [toastMessage, setToastMessage] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Dynamic theme detection that reacts to ThemeContext and document.documentElement
  const [isDark, setIsDark] = useState(() => {
    if (controlledDark !== undefined) return controlledDark;
    if (typeof document !== 'undefined') {
      const docTheme = document.documentElement.getAttribute('data-theme');
      if (docTheme === 'light') return false;
      if (docTheme === 'dark') return true;
      if (document.documentElement.classList.contains('dark')) return true;
    }
    if (themeContext?.darkMode !== undefined) return Boolean(themeContext.darkMode);
    if (typeof window !== 'undefined') {
      const saved = window.localStorage?.getItem('zingbite-theme') || window.localStorage?.getItem('zingbite_theme');
      if (saved) return saved === 'dark';
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    }
    return false;
  });

  // Sync with controlled prop if passed
  useEffect(() => {
    if (controlledDark !== undefined) {
      setIsDark(controlledDark);
    }
  }, [controlledDark]);

  // Sync with themeContext
  useEffect(() => {
    if (controlledDark === undefined && themeContext?.darkMode !== undefined) {
      setIsDark(Boolean(themeContext.darkMode));
    }
  }, [themeContext?.darkMode, controlledDark]);

  // Sync with document.documentElement (responds when header button toggles theme)
  useEffect(() => {
    if (controlledDark !== undefined || typeof document === 'undefined') return;

    const checkTheme = () => {
      const docTheme = document.documentElement.getAttribute('data-theme');
      if (docTheme === 'light') {
        setIsDark(false);
      } else if (docTheme === 'dark') {
        setIsDark(true);
      } else {
        setIsDark(document.documentElement.classList.contains('dark'));
      }
    };

    checkTheme();

    const observer = new MutationObserver(checkTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class']
    });

    const handleStorage = (e) => {
      if (e.key === 'zingbite-theme' || e.key === 'zingbite_theme') {
        setIsDark(e.newValue === 'dark');
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      observer.disconnect();
      window.removeEventListener('storage', handleStorage);
    };
  }, [controlledDark]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage('');
    }, 2400);
  };

  const handleRefresh = async () => {
    if (!externalRefresh || isRefreshing) return;
    setIsRefreshing(true);
    try {
      await externalRefresh();
      showToast('Analytics refreshed.');
    } catch {
      showToast('Analytics could not be refreshed. Please try again.');
    } finally { setIsRefreshing(false); }
  };

  const handlePeriodChange = (period) => onPeriodChange?.(Number(period.match(/\d+/)?.[0] || 7));
  const handleFabClick = () => showToast('No AI insight is available for this report.');

  return (
    <div
      className={`pba-dashboard-root ${isDark ? 'is-dark' : ''} ${className}`}
      data-theme={isDark ? 'dark' : 'light'}
      id="analyticsDashboard"
    >
      <div className="pba-canvas-inner">
        
        {/* 1. Page Header */}
        <DashboardHeader
          title="Performance & Business Analytics"
          subtitle="Real-time revenue metrics, order velocity, inventory health, and sales trends"
          onRefresh={handleRefresh}
          isRefreshing={isRefreshing}
        />

        {/* 2. 5-Card KPI Section */}
        <MetricsGrid metrics={initialMetrics} />

        {/* 3. Main Analytics Grid (Sales Trend + Best Sellers) */}
        <AnalyticsGrid
          salesData={initialSalesData}
          bestSellers={initialBestSellers}
          totalDeliveredSales={`Rs ${initialSalesData.reduce((sum, item) => sum + item.numericValue, 0).toFixed(2)}`}
          onPeriodChange={handlePeriodChange}
        />

      </div>

      {/* 4. Floating Action Button (FAB) */}
      {showFab && (
        <FloatingActionButton
          onClick={handleFabClick}
          ariaLabel="AI Analytics Insights"
        />
      )}

      {/* 5. Accessible Toast Feedback */}
      <div
        className={`pba-toast-notice ${toastMessage ? 'show' : ''}`}
        role="status"
        aria-live="polite"
      >
        {toastMessage}
      </div>
    </div>
  );
}
