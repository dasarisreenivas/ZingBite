import React from 'react';
import { Trophy } from 'lucide-react';
import BestSellerList from './BestSellerList';

/**
 * BestSellersCard: Right card of Analytics Grid displaying top-performing dishes
 */
export default function BestSellersCard({
  title = 'Best Sellers',
  subtitle = 'Top delivered dishes',
  items
}) {
  return (
    <article className="pba-analytics-card pba-best-sellers-card pba-raised" aria-labelledby="best-sellers-title">
      
      {/* Card Header */}
      <div className="pba-card-header">
        <div className="pba-card-header-left">
          {/* Neumorphic 44px x 44px Icon Container */}
          <div className="pba-card-icon-wrap" aria-hidden="true">
            <Trophy size={20} strokeWidth={2} />
          </div>

          <div className="pba-card-header-text">
            <h2 id="best-sellers-title" className="pba-card-title">{title}</h2>
            <p className="pba-card-subtitle">{subtitle}</p>
          </div>
        </div>
      </div>

      {/* Ranked Dishes List */}
      <BestSellerList items={items} />
    </article>
  );
}
