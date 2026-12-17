import React from 'react';
import './OrderReceiptScroll.css';

/**
 * Preview dataset for component preview / testing only
 */
export const SAMPLE_RECEIPT_ITEMS = [
  {
    id: 'sample-1',
    name: 'Mutton Bonanza',
    quantity: 1,
    qty: 1,
    price: 999.00,
    subTotal: 999.00
  },
  {
    id: 'sample-2',
    name: 'Mutton Rogan Josh',
    quantity: 1,
    qty: 1,
    price: 497.00,
    subTotal: 0.00
  },
  {
    id: 'sample-3',
    name: 'Mutton Keema Matar',
    quantity: 1,
    qty: 1,
    price: 400.00,
    subTotal: 0.00
  },
  {
    id: 'sample-4',
    name: 'Mutton Galouti Kebab',
    quantity: 1,
    qty: 1,
    price: 599.00,
    subTotal: 0.00
  }
];

/**
 * Fork & Knife Restaurant Icon
 */
function ForkAndKnifeIcon({ size = 20, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M18 2v6a2 2 0 0 1-2 2 2 2 0 0 1-2-2V2" />
      <path d="M16 10v12" />
      <path d="M6 2v10a3 3 0 0 0 3 3v7" />
      <path d="M9 2a3 3 0 0 1 0 6" />
    </svg>
  );
}

/**
 * Payment / Register Icon
 */
function PaymentReceiptIcon({ size = 18, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="5" width="20" height="14" rx="3" />
      <line x1="2" y1="10" x2="22" y2="10" />
      <line x1="6" y1="15" x2="10" y2="15" />
      <circle cx="17" cy="15" r="1" fill="currentColor" />
    </svg>
  );
}

/**
 * OrderReceiptScroll (Neumorphic Card Edition)
 * - 100% Dynamic: all totals, item rows, counts, and subtotals calculated from props
 * - No hardcoded prices, names, dates, or values
 * - Normal font weight (400-500)
 * - Uniform fixed height with smooth internal scrolling
 */
export default function OrderReceiptScroll({
  items,
  useSampleFallback = false,
  className = ''
}) {
  const sourceItems = Array.isArray(items) && items.length > 0
    ? items
    : (useSampleFallback ? SAMPLE_RECEIPT_ITEMS : []);

  const totalDishes = sourceItems.length;
  const totalPortions = sourceItems.reduce(
    (acc, it) => acc + (Number(it.quantity ?? it.qty) || 1),
    0
  );

  // Dynamically calculate subtotal from unit prices & quantities of actual items
  const calculatedSubtotal = sourceItems.reduce((acc, it) => {
    const qty = Number(it.quantity ?? it.qty ?? 1);
    const price = Number(it.price ?? 0);
    return acc + (price * qty);
  }, 0);

  return (
    <div
      className={`zb-neumorphic-items-card ${className}`}
      aria-label="Ordered food items neumorphic card"
    >
      {/* ── 1. Header Row ── */}
      <header className="zb-ncard-header">
        <div className="zb-ncard-header-left">
          <ForkAndKnifeIcon size={20} className="zb-ncard-fork-knife-icon" />
          <h3 className="zb-ncard-title">ORDERED ITEMS</h3>
        </div>

        <span className="zb-ncard-count-badge">
          {totalDishes === 0 ? (
            '0 items'
          ) : (
            `${totalDishes} ${totalDishes === 1 ? 'dish' : 'dishes'} (${totalPortions} ${totalPortions === 1 ? 'portion' : 'portions'})`
          )}
        </span>
      </header>

      {/* Dim Red Dashed Divider */}
      <div className="zb-ncard-dashed-line is-red" aria-hidden="true" />

      {/* ── 2. Subtotal Row ── */}
      <div className="zb-ncard-subtotal-row">
        <div className="zb-ncard-subtotal-left">
          <PaymentReceiptIcon size={18} className="zb-ncard-payment-icon" />
          <span className="zb-ncard-subtotal-label">SUBTOTAL</span>
        </div>

        <span className="zb-ncard-subtotal-amount">
          Rs {calculatedSubtotal.toFixed(2)}
        </span>
      </div>

      {/* Dim Red Dashed Divider */}
      <div className="zb-ncard-dashed-line is-red" aria-hidden="true" />

      {/* ── 3. Ordered Food Items List (Scrollable internally when items are more) ── */}
      {sourceItems.length === 0 ? (
        <div className="zb-ncard-empty-view">
          <p className="zb-items-empty-text">No item breakdown available for this order.</p>
        </div>
      ) : (
        <div className="zb-ncard-items-list" role="list">
          {sourceItems.map((item, idx) => {
            const qty = Number(item.quantity ?? item.qty ?? 1);
            const price = Number(item.price ?? 0);
            const lineTotal = Number(item.subTotal !== undefined && item.subTotal !== null ? item.subTotal : price * qty);
            const displayAmount = lineTotal.toFixed(2);
            const isRedPrice = Boolean(item.highlight || (idx === 0 && lineTotal > 0));

            return (
              <div
                key={item.id ? `ncard-item-${item.id}-${idx}` : `ncard-item-${idx}`}
                className="zb-ncard-item-block"
                role="listitem"
              >
                <div className="zb-ncard-item-row">
                  {/* Left Group: Dish Emblem + Vertical Divider + Details */}
                  <div className="zb-ncard-item-left-group">
                    <div className="zb-ncard-item-icon-box" aria-hidden="true">
                      <span className="zb-ncard-triangle-glyph" />
                    </div>

                    <div className="zb-ncard-item-v-divider" aria-hidden="true" />

                    <div className="zb-ncard-item-info">
                      <span className="zb-ncard-item-name">
                        {item.name || item.menuName || item.itemName || `Item #${idx + 1}`}
                      </span>

                      <div className="zb-ncard-item-meta">
                        <span className="zb-ncard-qty-badge">x {qty}</span>
                        <span className="zb-ncard-unit-price">@ Rs {price.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right Item Line Total */}
                  <div className="zb-ncard-item-right-group">
                    <span className={`zb-ncard-item-total ${isRedPrice ? 'is-red' : 'is-white'}`}>
                      Rs {displayAmount}
                    </span>
                  </div>
                </div>

                {/* Horizontal Separator: Gray between items, Red after final item */}
                {idx < sourceItems.length - 1 ? (
                  <div className="zb-ncard-dashed-line is-gray" aria-hidden="true" />
                ) : (
                  <div className="zb-ncard-dashed-line is-red" aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Internal scroll indicator if items exceed 4 */}
      {sourceItems.length > 4 && (
        <div className="zb-ncard-scroll-hint" aria-hidden="true">
          <span>Scroll inside for more items ({sourceItems.length} total) ↓</span>
        </div>
      )}

      {/* ── 4. Thank You Footer ── */}
      <footer className="zb-ncard-thankyou-section">
        <div className="zb-ncard-thankyou-banner" aria-hidden="true">
          <span className="zb-ncard-banner-line" />
          <span className="zb-ncard-star-icon">★</span>
          <span className="zb-ncard-thankyou-title">THANK YOU!</span>
          <span className="zb-ncard-star-icon">★</span>
          <span className="zb-ncard-banner-line" />
        </div>

        <p className="zb-ncard-thankyou-subtitle">
          We hope to serve you again.
        </p>
      </footer>
    </div>
  );
}
