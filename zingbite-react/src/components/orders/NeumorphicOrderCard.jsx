import { useState } from 'react';
import { ChevronRight, Calendar, MessageSquare, Check, Loader } from 'lucide-react';
import CustomerInfoGrid from './CustomerInfoGrid';
import OrderItemsGrid from './OrderItemsGrid';
import OrderStatusTimeline from './OrderStatusTimeline';
import { normalizeOrder } from './sampleOrdersData';
import './NeumorphicOrderCard.css';

/**
 * NeumorphicOrderCard Component
 * Implements the exact convex neumorphic order card matching reference screenshots:
 * - Collapsed Header: ID + solid Delivered pill + summary + Amount + recessed red chevron button
 * - Striped Ribbon Divider
 * - Expanded Header: Large ID + solid checkmark Delivered pill + large Amount
 * - 4-Box Customer Info Grid
 * - 7-Stage Stepper Track & Status Cards (100% Centered Number Badges)
 * - Footer with Ordered Date Capsule and Solid Brand-Red Chat Button
 */
export default function NeumorphicOrderCard({
  order = {},
  isExpanded: controlledExpanded,
  onToggle,
  onChat,
  onNextAction,
  actionLoading = false,
  index = 0,
  className = ''
}) {
  const [internalExpanded, setInternalExpanded] = useState(false);
  const isExpanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  const orderData = normalizeOrder(order, index) || order;
  const isDelivered = orderData.status === 'DELIVERED';

  const handleToggle = (e) => {
    e?.preventDefault?.();
    if (onToggle) {
      onToggle(orderData.orderId || orderData.id);
    } else {
      setInternalExpanded(prev => !prev);
    }
  };

  const handleChatClick = (e) => {
    e.stopPropagation();
    onChat?.(orderData.rawOrder || orderData);
  };

  const handleNextActionClick = (e) => {
    e.stopPropagation();
    onNextAction?.(orderData.rawOrder || orderData);
  };

  return (
    <article
      id={`order-card-${orderData.orderId || index}`}
      className={`zb-neumorphic-order-card ${isExpanded ? 'is-expanded' : 'is-collapsed'} ${className}`}
      aria-labelledby={`order-heading-${orderData.orderId || index}`}
    >
      {/* ── 1. Collapsed Header Bar ── */}
      <header
        className="zb-order-header"
        onClick={handleToggle}
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        aria-controls={`order-body-${orderData.orderId || index}`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleToggle(e);
          }
        }}
      >
        {/* Left Side: Order ID + Status Pill + Summary Text */}
        <div className="zb-order-header-left">
          <h2 id={`order-heading-${orderData.orderId || index}`} className="zb-order-id">
            {orderData.id || orderData.formattedId}
          </h2>

          <div
            className={`zb-order-status-pill ${isDelivered ? 'is-delivered' : `is-${String(orderData.status || '').toLowerCase()}`}`}
            aria-label={`Status: ${orderData.status}`}
          >
            <span className="zb-status-dot" aria-hidden="true" />
            <span>{String(orderData.status || 'DELIVERED').replace(/_/g, ' ')}</span>
          </div>

          <span className="zb-order-summary-text">
            {orderData.summary || '7 delivery stages'}
          </span>
        </div>

        {/* Right Side: Total Amount + Recessed Red Chevron Button */}
        <div className="zb-order-header-right">
          <div className="zb-order-amount-wrap">
            <span className="zb-order-amount">{orderData.formattedAmount || `Rs ${orderData.amount || orderData.total || '0.00'}`}</span>
          </div>

          <button
            type="button"
            className={`zb-order-chevron-btn ${isExpanded ? 'is-open' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              handleToggle(e);
            }}
            aria-label={isExpanded ? `Collapse order ${orderData.id}` : `Expand order ${orderData.id}`}
            aria-expanded={isExpanded}
          >
            <ChevronRight size={18} strokeWidth={2.6} className="zb-chevron-icon" />
          </button>
        </div>
      </header>

      {/* ── 2. Expandable Body (Auto-shrinks cleanly when collapsed) ── */}
      {isExpanded && (
        <div id={`order-body-${orderData.orderId || index}`} className="zb-order-card-body">
          {/* Striped Diagonal Hazard Ribbon Separator */}
          <div className="zb-striped-ribbon-divider" aria-hidden="true" />

          {/* ── Split Layout: Animated Receipt Scroll on Left, Total Cost & Order Details beside it on Right ── */}
          <div className="zb-order-split-layout">
            {/* Left Column: Receipt Scroll with Physical Opening & Closing Animations */}
            <div className="zb-order-split-left">
              <OrderItemsGrid items={orderData.items} />
            </div>

            {/* Right Column: Order Details with Total Cost (Rs 963.95) beside the scroll */}
            <div className="zb-order-split-right">
              {/* Inner Title Row with Order ID, Status, and Total Amount (Rs 963.95) */}
              <div className="zb-inner-title-row">
                <div className="zb-inner-title-left">
                  <h1 className="zb-inner-order-id">{orderData.id || orderData.formattedId}</h1>
                  <div className="zb-inner-status-pill">
                    <Check size={14} strokeWidth={3} className="zb-inner-check-icon" />
                    <span>{String(orderData.status || 'DELIVERED').replace(/_/g, ' ')}</span>
                  </div>
                </div>
                <div className="zb-inner-title-right">
                  <span className="zb-inner-amount">{orderData.formattedAmount || `Rs ${orderData.amount || orderData.total || '0.00'}`}</span>
                </div>
              </div>

              {/* Customer / Phone / Address / Rider 4-Box Grid */}
              <CustomerInfoGrid
                customer={orderData.customer || orderData.userName}
                phone={orderData.phone || orderData.userPhone}
                address={orderData.address || orderData.userAddress}
                rider={orderData.rider || orderData.riderName}
              />

              {/* 7-Stage Horizontal Delivery Timeline */}
              <OrderStatusTimeline
                stages={orderData.stages}
                currentStatus={orderData.status}
              />

              {/* Card Footer: Ordered Date Capsule & Solid Brand Red Chat CTA */}
              <footer className="zb-order-card-footer">
                <div className="zb-order-date-capsule">
                  <Calendar size={16} strokeWidth={2} className="zb-date-icon" />
                  <span className="zb-order-date-text">
                    Ordered {orderData.orderDate || orderData.time || (orderData.createdAt ? new Date(orderData.createdAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }))}
                  </span>
                </div>

                <div className="zb-order-actions-group">
                  {/* Next Action for ongoing orders */}
                  {orderData.nextAction && orderData.status !== 'DELIVERED' && (
                    <button
                      type="button"
                      className="zb-btn-next-action"
                      disabled={Boolean(actionLoading)}
                      onClick={handleNextActionClick}
                    >
                      {actionLoading ? (
                        <Loader size={14} className="zb-spin" />
                      ) : (
                        <ChevronRight size={14} strokeWidth={2.4} />
                      )}
                      <span>{orderData.nextAction.label || 'Next Step'}</span>
                    </button>
                  )}

                  {/* Solid Brand-Red Chat Button */}
                  <button
                    type="button"
                    className="zb-btn-chat"
                    onClick={handleChatClick}
                    aria-label={`Chat with support for order ${orderData.id}`}
                  >
                    <MessageSquare size={16} strokeWidth={2} className="zb-chat-icon" />
                    <span>Chat with Support</span>
                  </button>
                </div>
              </footer>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
