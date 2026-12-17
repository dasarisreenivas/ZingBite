import { User, Phone, MapPin } from 'lucide-react';

/**
 * CustomerInfoGrid Component
 * Displays 4 distinct neumorphic boxes: Customer, Phone, Address, Rider
 * matching the exact visual specifications from both Light and Dark mode images.
 */
export default function CustomerInfoGrid({
  customer = '',
  phone = '',
  address = '',
  rider = ''
}) {
  return (
    <section className="zb-order-customer-panel" aria-label="Customer and delivery details">
      <div className="zb-order-customer-grid">
        {/* 1. Customer */}
        <div className="zb-customer-box">
          <div className="zb-box-icon" aria-hidden="true">
            <User size={18} strokeWidth={2.2} />
          </div>
          <div className="zb-box-content">
            <span className="zb-box-label">CUSTOMER</span>
            <span className="zb-box-value">{customer || 'Customer'}</span>
          </div>
        </div>

        {/* 2. Phone */}
        <div className="zb-customer-box">
          <div className="zb-box-icon" aria-hidden="true">
            <Phone size={18} strokeWidth={2.2} />
          </div>
          <div className="zb-box-content">
            <span className="zb-box-label">PHONE</span>
            {phone ? (
              <a href={`tel:${phone}`} className="zb-box-value zb-phone-link" aria-label={`Call customer at ${phone}`}>
                {phone}
              </a>
            ) : (
              <span className="zb-box-value zb-muted">Not provided</span>
            )}
          </div>
        </div>

        {/* 3. Address */}
        <div className="zb-customer-box zb-address-box">
          <div className="zb-box-icon" aria-hidden="true">
            <MapPin size={18} strokeWidth={2.2} />
          </div>
          <div className="zb-box-content">
            <span className="zb-box-label">ADDRESS</span>
            <span className="zb-box-value zb-address-text" title={address || 'Not provided'}>
              {address || 'Not provided'}
            </span>
          </div>
        </div>

        {/* 4. Rider */}
        <div className="zb-customer-box">
          <div className="zb-box-icon" aria-hidden="true">
            <User size={18} strokeWidth={2.2} />
          </div>
          <div className="zb-box-content">
            <span className="zb-box-label">RIDER</span>
            <span className="zb-box-value">{rider || 'Awaiting rider'}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
