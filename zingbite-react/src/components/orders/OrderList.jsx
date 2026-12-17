import { useState, useMemo } from 'react';
import { Search, AlertCircle } from 'lucide-react';
import NeumorphicOrderCard from './NeumorphicOrderCard';
import { DEFAULT_SAMPLE_ORDERS, normalizeOrder, normalizeOrderStatus } from './sampleOrdersData';
import './NeumorphicOrderCard.css';

const ORDER_FILTER_TABS = [
  'All',
  'Placed',
  'Accepted',
  'Preparing',
  'Ready For Pickup',
  'Picked Up',
  'Out For Delivery',
  'Delivered'
];

/**
 * OrderList Component
 * Multi-order container with independent accordion cards, search, status filters,
 * and reliable expand/collapse dropdown toggling.
 */
export default function OrderList({
  orders = [],
  onChat,
  onUpdateStatus,
  actionLoading = null,
  title = 'Orders Manager',
  subtitle = 'Active and historical restaurant customer orders',
  useSampleFallback = false
}) {
  const [selectedFilter, setSelectedFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Source orders: strictly use real live orders from database (no sample data fallback by default)
  const sourceOrders = useMemo(() => {
    if (Array.isArray(orders)) {
      if (orders.length > 0) {
        return orders;
      }
      return useSampleFallback ? DEFAULT_SAMPLE_ORDERS : [];
    }
    return useSampleFallback ? DEFAULT_SAMPLE_ORDERS : [];
  }, [orders, useSampleFallback]);

  // Normalized order list
  const normalizedList = useMemo(() => {
    return sourceOrders
      .map((ord, idx) => normalizeOrder(ord, idx))
      .filter(Boolean);
  }, [sourceOrders]);

  // Consistent key generator for state tracking
  const getOrderKey = (ord, idx) => String(ord.orderId ?? ord.id ?? idx);

  // Manage independent expanded state for every order card (default: first card expanded if available)
  const [expandedOrders, setExpandedOrders] = useState(() => {
    const firstOrder = (Array.isArray(orders) && orders.length > 0) ? orders[0] : null;
    const firstKey = firstOrder ? String(firstOrder.orderId ?? firstOrder.id ?? 0) : null;
    return firstKey ? new Set([firstKey]) : new Set();
  });

  // Filtered orders based on status and search query
  const filteredList = useMemo(() => {
    return normalizedList.filter(order => {
      // 1. Status Filter
      if (selectedFilter !== 'All') {
        const normFilter = normalizeOrderStatus(selectedFilter);
        const normStatus = normalizeOrderStatus(order.status);
        if (normFilter === 'READY_FOR_PICKUP') {
          if (normStatus !== 'READY_FOR_PICKUP' && normStatus !== 'WAITING_TO_DISPATCH') return false;
        } else if (normFilter === 'OUT_FOR_DELIVERY') {
          if (normStatus !== 'OUT_FOR_DELIVERY' && normStatus !== 'PICKED_UP') return false;
        } else if (normStatus !== normFilter) {
          return false;
        }
      }

      // 2. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchId = (order.id || '').toLowerCase().includes(q) || String(order.orderId || '').includes(q);
        const matchCustomer = (order.customer || '').toLowerCase().includes(q);
        const matchPhone = (order.phone || '').includes(q);
        const matchAddress = (order.address || '').toLowerCase().includes(q);
        const matchRider = (order.rider || '').toLowerCase().includes(q);
        if (!matchId && !matchCustomer && !matchPhone && !matchAddress && !matchRider) {
          return false;
        }
      }

      return true;
    });
  }, [normalizedList, selectedFilter, searchQuery]);

  // Independent expand/collapse toggle for a specific card
  const handleToggleCard = (key) => {
    setExpandedOrders(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleExpandAll = () => {
    const allKeys = new Set(filteredList.map((o, idx) => getOrderKey(o, idx)));
    setExpandedOrders(allKeys);
  };

  const handleCollapseAll = () => {
    setExpandedOrders(new Set());
  };

  return (
    <div className="zb-orders-management-wrapper">
      {/* ── Filter & Search Control Bar ── */}
      <div className="zb-orders-controls-bar">
        {/* Search Input with Recessed Styling */}
        <div className="zb-orders-search-box">
          <Search size={16} className="zb-search-icon" aria-hidden="true" />
          <input
            type="text"
            className="zb-search-input"
            placeholder="Search by order ID, customer, phone, address, rider..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search orders"
          />
        </div>

        {/* Status Filter Chips */}
        <div className="zb-orders-filter-chips" role="tablist" aria-label="Filter orders by stage">
          {ORDER_FILTER_TABS.map(tab => {
            const isActive = selectedFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`zb-filter-chip ${isActive ? 'is-active' : ''}`}
                onClick={() => setSelectedFilter(tab)}
              >
                {tab}
              </button>
            );
          })}
        </div>

        {/* Bulk Toggle Actions */}
        <div className="zb-orders-bulk-actions">
          <button
            type="button"
            className="zb-btn-subtle-link"
            onClick={handleExpandAll}
          >
            Expand All
          </button>
          <span className="zb-divider-dot">·</span>
          <button
            type="button"
            className="zb-btn-subtle-link"
            onClick={handleCollapseAll}
          >
            Collapse All
          </button>
        </div>
      </div>

      {/* ── Multi-Order List (Vertical Reflow) ── */}
      {filteredList.length === 0 ? (
        <div className="zb-orders-empty-card">
          <AlertCircle size={28} className="zb-empty-icon" />
          <h3>{sourceOrders.length === 0 ? 'No customer orders yet' : 'No matching orders found'}</h3>
          <p>
            {sourceOrders.length === 0
              ? 'Customer orders placed for this restaurant will appear here dynamically from the database.'
              : 'Try adjusting your search terms or status filter tab.'}
          </p>
        </div>
      ) : (
        <main className="zb-order-list-container">
          {filteredList.map((order, idx) => {
            const orderKey = getOrderKey(order, idx);
            const isCardExpanded = expandedOrders.has(orderKey);

            return (
              <NeumorphicOrderCard
                key={orderKey}
                order={order}
                index={idx}
                isExpanded={isCardExpanded}
                onToggle={() => handleToggleCard(orderKey)}
                onChat={onChat}
                onNextAction={(ord) => onUpdateStatus?.(ord.orderId, ord.nextAction?.nextStatus)}
                actionLoading={actionLoading === `order-${order.orderId}`}
              />
            );
          })}
        </main>
      )}
    </div>
  );
}
