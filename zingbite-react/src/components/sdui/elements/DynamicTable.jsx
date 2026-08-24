import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { LayoutList, Table as TableIcon } from 'lucide-react';
import { useActionDispatcher } from '../ActionDispatcher';
import { AnimatedSearchBar } from '../../ui/AnimatedSearchBar';
import { AnimatedList } from '../../ui/AnimatedList';

const DynamicTable = ({ props, context, refreshPage }) => {
  const { executeAction } = useActionDispatcher();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('list'); // 'list' or 'table'

  useEffect(() => {
    if (!props.dataSource) return;

    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await axios.get(props.dataSource);
        if (props.dataKey && response.data && Array.isArray(response.data[props.dataKey])) {
          setData(response.data[props.dataKey]);
        } else if (Array.isArray(response.data)) {
          setData(response.data);
        } else if (response.data && Array.isArray(response.data.items)) {
          setData(response.data.items);
        } else if (response.data && typeof response.data === 'object') {
          // If the payload returns keys like users or restaurants, extract array values
          const possibleArr = Object.values(response.data).find(val => Array.isArray(val));
          setData(possibleArr || []);
        } else {
          setData([]);
        }
      } catch (err) {
        console.error('DynamicTable failed to fetch data:', err);
        setError('Failed to load table entries.');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [props.dataSource]);

  const handleRowClick = (row) => {
    if (!props.rowAction) return;
    const rowContext = { ...context, row };
    executeAction(props.rowAction, rowContext, refreshPage);
  };

  const columns = props.columns || [];

  const filteredData = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data;
    return data.filter(row =>
      columns.some(col => {
        const val = row[col.key];
        if (val === null || val === undefined) return false;
        return String(val).toLowerCase().includes(q);
      })
    );
  }, [data, searchQuery, columns]);

  const formatCellValue = (val, col) => {
    if (val === null || val === undefined) return '-';

    switch (col.type) {
      case 'currency':
        return `₹${Number(val).toLocaleString('en-IN')}`;
      case 'date':
        return new Date(val).toLocaleDateString('en-IN', {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        });
      case 'badge': {
        const isTrue = val === true || String(val).toLowerCase() === 'active' || String(val).toLowerCase() === 'approved';
        return (
          <span className="sdui-table-badge" data-status={isTrue ? 'positive' : 'negative'}>
            {String(val)}
          </span>
        );
      }
      default:
        return String(val);
    }
  };

  return (
    <div className="sdui-table-wrap">
      <style>{`
        .sdui-table-wrap {
          background: var(--surface-card, rgba(255, 255, 255, 0.94));
          border-radius: 16px;
          border: 1px solid var(--border-medium, #e0e0e0);
          box-shadow: var(--shadow-sm, 0 2px 8px rgba(28,28,28,0.08));
          width: 100%;
          margin-bottom: 24px;
          overflow: hidden;
          isolation: isolate;
        }
        .sdui-table-header-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 14px 20px;
          gap: 16px;
          border-bottom: 1px solid var(--border-light, #f0f0f0);
        }
        .sdui-table-left-title-group {
          display: inline-flex;
          align-items: center;
          gap: 14px;
          flex-shrink: 0;
          white-space: nowrap;
        }
        .sdui-table-title {
          font-family: 'Outfit', sans-serif;
          font-size: 1.15rem;
          font-weight: 800;
          color: var(--text-primary, #1c1c1c);
          margin: 0;
          white-space: nowrap;
        }
        .sdui-table-right-group {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .sdui-table-search-count {
          font-size: 0.8rem;
          color: var(--text-muted, #9e9e9e);
          white-space: nowrap;
          font-weight: 600;
        }
        .sdui-view-toggle {
          display: inline-flex;
          align-items: center;
          padding: 3px;
          border-radius: 10px;
          background: var(--bg-surface, #f8f9fa);
          border: 1px solid var(--border-medium, #e0e0e0);
          gap: 2px;
        }
        .sdui-toggle-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 10px;
          border-radius: 7px;
          border: none;
          background: transparent;
          color: var(--text-secondary, #696969);
          font-size: 0.78rem;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .sdui-toggle-btn:hover {
          color: var(--text-primary, #1c1c1c);
        }
        .sdui-toggle-btn.is-active {
          background: var(--bg-card, #ffffff);
          color: var(--brand-red, #f7374f);
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
        }

        .sdui-table-scroll {
          max-height: 520px;
          overflow: auto;
          clip-path: inset(0 round 14px);
        }
        .sdui-table-scroll::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        .sdui-table-scroll::-webkit-scrollbar-track {
          background: transparent;
        }
        .sdui-table-scroll::-webkit-scrollbar-thumb {
          background: var(--border-medium, #d0d0d0);
          border-radius: 10px;
        }
        .sdui-table-scroll::-webkit-scrollbar-thumb:hover {
          background: var(--text-muted, #9e9e9e);
        }
        .sdui-table-inner {
          width: 100%;
          border-collapse: separate;
          border-spacing: 0;
          text-align: left;
          font-size: 0.9rem;
        }
        /* ── Sticky glassmorphism header ── */
        .sdui-table-inner thead {
          position: sticky;
          top: 0;
          z-index: 20;
        }
        .sdui-table-inner thead tr {
          background: transparent;
        }
        .sdui-table-inner thead th {
          height: 48px;
          padding: 0 20px;
          font-size: 0.76rem;
          font-weight: 800;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: var(--text-secondary, #696969);
          background: var(--bg-surface, #f8f9fa);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          border-bottom: 1.5px solid var(--border-medium, #e0e0e0);
          white-space: nowrap;
          vertical-align: middle;
          transition: background 0.25s ease;
        }
        /* ── Body rows ── */
        .sdui-table-inner tbody tr {
          transition: background 0.22s cubic-bezier(0.25, 0.1, 0.25, 1),
                      transform 0.22s cubic-bezier(0.25, 0.1, 0.25, 1);
        }
        .sdui-table-inner tbody tr:hover {
          background: var(--brand-tint-soft, rgba(247, 55, 79, 0.025));
        }
        .sdui-table-inner tbody td {
          height: 58px;
          padding: 10px 20px;
          font-size: 0.9rem;
          color: var(--text-primary, #333);
          border-bottom: 1px solid var(--border-light, #f0f0f0);
          vertical-align: middle;
          white-space: nowrap;
          transition: color 0.2s ease;
        }
        .sdui-table-inner tbody tr:last-child td {
          border-bottom: none;
        }
        /* currency column style */
        .sdui-table-inner td[data-type="currency"] {
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          font-family: 'Outfit', 'Inter', sans-serif;
        }
        /* ── Badge styles ── */
        .sdui-table-badge {
          display: inline-block;
          padding: 4px 12px;
          border-radius: 20px;
          font-size: 0.76rem;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.02em;
          transition: transform 0.2s ease, box-shadow 0.2s ease;
        }
        .sdui-table-badge:hover {
          transform: scale(1.06);
        }
        .sdui-table-badge[data-status="positive"] {
          background: rgba(16, 185, 129, 0.1);
          color: #10b981;
          box-shadow: 0 0 0 0 rgba(16, 185, 129, 0);
        }
        .sdui-table-badge[data-status="positive"]:hover {
          box-shadow: 0 0 8px rgba(16, 185, 129, 0.2);
        }
        .sdui-table-badge[data-status="negative"] {
          background: rgba(247, 55, 79, 0.08);
          color: var(--brand-red, #f7374f);
          box-shadow: 0 0 0 0 rgba(247, 55, 79, 0);
        }
        .sdui-table-badge[data-status="negative"]:hover {
          box-shadow: 0 0 8px rgba(247, 55, 79, 0.15);
        }
        /* ── Footer summary ── */
        .sdui-table-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 12px 20px;
          background: var(--bg-surface, #f8f9fa);
          border-top: 1px solid var(--border-medium, #e0e0e0);
          font-size: 0.82rem;
          color: var(--text-secondary, #696969);
        }
        .sdui-table-footer strong {
          color: var(--text-primary, #1c1c1c);
        }

        /* ── States ── */
        .sdui-table-loading,
        .sdui-table-error,
        .sdui-table-empty {
          padding: 48px 24px;
          text-align: center;
          font-weight: 600;
          font-size: 0.92rem;
        }
        .sdui-table-loading {
          color: var(--text-muted, #9e9e9e);
        }
        .sdui-table-loading::after {
          content: '';
          display: inline-block;
          width: 16px;
          height: 16px;
          margin-left: 8px;
          border: 2px solid var(--border-medium, #e0e0e0);
          border-top-color: var(--brand-red, #f7374f);
          border-radius: 50%;
          animation: sdui-spin 0.7s linear infinite;
          vertical-align: middle;
        }
        @keyframes sdui-spin {
          to { transform: rotate(360deg); }
        }
        .sdui-table-error {
          color: var(--danger, #e23744);
        }
        .sdui-table-empty {
          color: var(--text-muted, #9e9e9e);
          font-style: italic;
        }

        /* ── Clickable row cursor ── */
        .sdui-table-row-clickable {
          cursor: pointer;
        }

        /* ── Dark mode ── */
        [data-theme="dark"] .sdui-table-wrap {
          background: var(--surface-card, rgba(10, 10, 12, 0.94));
        }
        [data-theme="dark"] .sdui-table-inner thead th {
          background: var(--bg-surface, #0a0a0c);
        }
        [data-theme="dark"] .sdui-table-footer {
          background: var(--bg-surface, #0a0a0c);
        }
        [data-theme="dark"] .sdui-toggle-btn.is-active {
          background: var(--bg-card, #101014);
        }
      `}</style>

      <div className="sdui-table-header-top">
        <div className="sdui-table-left-title-group">
          {props.title && (
            <h3 className="sdui-table-title">
              {props.title}
            </h3>
          )}

          {!loading && !error && data.length > 0 && (
            <AnimatedSearchBar
              placeholder="Search entries..."
              value={searchQuery}
              onSearch={(val) => setSearchQuery(val)}
            />
          )}
        </div>

        <div className="sdui-table-right-group">
          {searchQuery && (
            <span className="sdui-table-search-count">
              {filteredData.length} of {data.length} matches
            </span>
          )}

          {!loading && !error && data.length > 0 && (
            <div className="sdui-view-toggle">
              <button
                type="button"
                className={`sdui-toggle-btn ${viewMode === 'list' ? 'is-active' : ''}`}
                onClick={() => setViewMode('list')}
                title="Animated List View"
              >
                <LayoutList size={15} />
                <span>List</span>
              </button>
              <button
                type="button"
                className={`sdui-toggle-btn ${viewMode === 'table' ? 'is-active' : ''}`}
                onClick={() => setViewMode('table')}
                title="Table View"
              >
                <TableIcon size={15} />
                <span>Table</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="sdui-table-loading">
          Loading entries
        </div>
      ) : error ? (
        <div className="sdui-table-error">
          {error}
        </div>
      ) : data.length === 0 ? (
        <div className="sdui-table-empty">
          No records found.
        </div>
      ) : filteredData.length === 0 ? (
        <div className="sdui-table-empty">
          No matches for &ldquo;{searchQuery}&rdquo;
        </div>
      ) : viewMode === 'list' ? (
        <AnimatedList
          items={filteredData}
          showGradients={true}
          enableArrowNavigation={true}
          displayScrollbar={true}
          initialSelectedIndex={-1}
          onItemSelect={(row) => handleRowClick(row)}
          renderItem={(row, idx) => {
            const titleText = row.name || row.menuName || row.title || row.id || `Item #${idx + 1}`;
            const subtitleText = row.description || row.subtitle || row.cuisine || row.category || row.itemType;
            const duplicateKeys = ['name', 'menuName', 'title', 'description', 'subtitle'];

            return (
              <div className="animated-list-item-content">
                <div className="animated-list-item-main">
                  <div>
                    <div className="animated-list-item-title">
                      {titleText}
                    </div>
                    {subtitleText && subtitleText !== titleText && (
                      <div className="animated-list-item-subtitle">
                        {subtitleText}
                      </div>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  {columns.map(col => {
                    if (duplicateKeys.includes(col.key)) return null;
                    return (
                      <span key={col.key} style={{ fontSize: '0.86rem', fontWeight: col.type === 'currency' ? 700 : 500, color: 'var(--text-primary, #1c1c1c)' }}>
                        {formatCellValue(row[col.key], col)}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          }}
        />
      ) : (
        <>
          <div className="sdui-table-scroll">
            <table className="sdui-table-inner">
              <thead>
                <tr>
                  {columns.map(col => (
                    <th key={col.key}>
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredData.map((row, idx) => (
                  <tr
                    key={row.id || idx}
                    onClick={() => handleRowClick(row)}
                    className={props.rowAction ? 'sdui-table-row-clickable' : ''}
                  >
                    {columns.map(col => (
                      <td key={col.key} data-type={col.type || 'text'}>
                        {formatCellValue(row[col.key], col)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="sdui-table-footer">
            <span>
              Showing <strong>{filteredData.length}</strong> of <strong>{data.length}</strong> {data.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>
        </>
      )}
    </div>
  );
};

export default DynamicTable;
