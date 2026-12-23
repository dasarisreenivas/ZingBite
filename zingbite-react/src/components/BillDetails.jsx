import '../styles/purchase.css';

export function formatMoney(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
}

export default function BillDetails({ cart, coupon }) {
  const shipping = Number(cart.shipping || 0);
  const surge = cart.surgeMultiplier > 1 ? Number(cart.surgeFee || 0) : 0;
  const discount = Number(cart.discount || 0);
  // Older cart responses can represent free delivery as net shipping.
  const grossShipping = coupon?.type === 'free_delivery' && discount > 0 &&
    Math.abs(Number(cart.total) - (Number(cart.subtotal) + shipping + Number(cart.tax))) < 0.005
    ? shipping + discount : shipping;

  return (
    <section className="zb-bill" aria-label="Bill details">
      <h3>Bill details</h3>
      <dl>
        <div><dt>Item subtotal</dt><dd>&#8377;{formatMoney(cart.subtotal)}</dd></div>
        <div><dt>Delivery fee</dt><dd>&#8377;{formatMoney(Math.max(0, grossShipping - surge))}</dd></div>
        {surge > 0 && (
          <div><dt>Surge charge{cart.surgeReason && ' (' + cart.surgeReason + ')'}</dt><dd>&#8377;{formatMoney(surge)}</dd></div>
        )}
        <div><dt>Taxes</dt><dd>&#8377;{formatMoney(cart.tax)}</dd></div>
        {discount > 0 && (
          <div className="zb-saving"><dt>Discount {coupon?.code}</dt><dd>-&#8377;{formatMoney(discount)}</dd></div>
        )}
        <div className="zb-bill-total"><dt>To pay</dt><dd aria-live="polite">&#8377;{formatMoney(cart.total)}</dd></div>
      </dl>
    </section>
  );
}
