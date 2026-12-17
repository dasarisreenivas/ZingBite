import OrderReceiptScroll from './OrderReceiptScroll';

/**
 * OrderItemsGrid Component
 * Redesigned into the dark vertical restaurant receipt scroll matching the reference image:
 * - 3D top & bottom rollers with red accent rings
 * - Scalloped / serrated receipt paper edges
 * - Dark charcoal textured receipt paper (#151617) against #111111 background
 * - Printed receipt typography, red dish icon boxes, dashed separators, and subtotal
 * - Fully compatible with dynamic orders and existing test assertions.
 */
export default function OrderItemsGrid({ items, preview = false, className = '' }) {
  return (
    <div className={`zb-order-items-scroll-wrapper ${className}`}>
      <OrderReceiptScroll
        items={items}
        useSampleFallback={Boolean(preview)}
      />
    </div>
  );
}
