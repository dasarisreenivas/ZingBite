import React from 'react';
import BestSellerItem from './BestSellerItem';

const DEFAULT_BEST_SELLERS = [];

/**
 * BestSellerList: Container rendering ranked best-selling dishes
 */
export default function BestSellerList({ items = DEFAULT_BEST_SELLERS }) {
  if (!items.length) return <p role="status">No bestselling items in this period.</p>;
  return (
    <div className="pba-best-seller-list" role="list" aria-label="Top delivered dishes list">
      {items.map((dish) => (
        <BestSellerItem
          key={dish.rank}
          rank={dish.rank}
          name={dish.name}
          portions={dish.portions}
          amount={dish.amount}
          progressPercent={dish.progressPercent}
        />
      ))}
    </div>
  );
}
