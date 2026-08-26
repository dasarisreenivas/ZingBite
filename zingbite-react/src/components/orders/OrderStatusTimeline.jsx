import {
  FileText,
  Mail,
  Flame,
  Package,
  Bike,
  Truck,
  CheckCircle2
} from 'lucide-react';

const STAGE_ICONS = {
  PLACED: FileText,
  ACCEPTED: Mail,
  PREPARING: Flame,
  READY_FOR_PICKUP: Package,
  PICKED_UP: Bike,
  OUT_FOR_DELIVERY: Truck,
  DELIVERED: CheckCircle2
};

/**
 * OrderStatusTimeline Component
 * 7-stage delivery tracker with overhead dashed line and numbered badges
 * 100% mathematically centered directly above each status card column.
 */
export default function OrderStatusTimeline({ stages = [], currentStatus = 'DELIVERED' }) {
  return (
    <section className="zb-order-timeline-section" aria-label="Order delivery stages">
      <div className="zb-timeline-container">
        {/* Continuous Horizontal Red Dashed Line connecting badge centers */}
        <div className="zb-stepper-line" aria-hidden="true" />

        {/* 7 Columns: Each column has its step badge on top and card below, perfectly aligned */}
        <div className="zb-timeline-columns" role="list">
          {stages.map((stage, idx) => {
            const IconComponent = STAGE_ICONS[stage.key] || CheckCircle2;
            const isDelivered = stage.key === 'DELIVERED';
            const isCompleted = stage.completed;
            const isCurrent = stage.isCurrent;

            return (
              <div key={stage.key || idx} className="zb-stage-column" role="listitem">
                {/* 1. Centered Number Badge */}
                <div className="zb-step-badge-node" aria-hidden="true">
                  <span className={`zb-step-badge ${stage.completed ? 'is-completed' : ''}`}>
                    {stage.step || (idx + 1)}
                  </span>
                </div>

                {/* 2. Neumorphic Status Card directly underneath */}
                <div
                  className={`zb-status-card zb-stage-${idx + 1} ${
                    isCompleted ? 'is-completed' : 'is-pending'
                  } ${isCurrent ? 'is-active-step' : ''} ${isDelivered && isCompleted ? 'is-delivered-stage' : ''}`}
                >
                  <div className="zb-status-card-inner">
                    {/* SVG Line Icon */}
                    <div className="zb-status-icon-wrap" aria-hidden="true">
                      <IconComponent size={22} strokeWidth={2} />
                    </div>

                    {/* Status Name */}
                    <div className="zb-status-label-wrap">
                      <span className="zb-status-name">{stage.name}</span>
                    </div>

                    {/* Date & Time */}
                    <div className="zb-status-time-wrap">
                      <span className="zb-status-date">{stage.date || 'Aug 23'}</span>
                      <span className="zb-status-time">{stage.time || '—'}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
