import React from 'react';

/**
 * BestSellerItem: Ranked dish row with rank badge, dish details, progress bar, and revenue amount
 */
export default function BestSellerItem({
  rank,
  name,
  portions,
  amount,
  progressPercent = 50
}) {
  return (
    <div
      className="pba-best-seller-item pba-small-raised"
      role="listitem"
      aria-label={`Rank ${rank}: ${name}, ${portions} portions, total ${amount}`}
    >
      {/* 1. Left: Rank Badge */}
      <div className="pba-rank-badge" aria-hidden="true">
        <span>{rank}</span>
      </div>

      {/* 2. Center: Dish Information */}
      <div className="pba-dish-info">
        <span className="pba-dish-name">{name}</span>
        <span className="pba-dish-portions">{portions} portions</span>
      </div>

      {/* 3. Right: Progress Bar + Amount */}
      <div className="pba-dish-metric-wrap">
        <div
          className="pba-progress-track"
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${name} relative sales volume`}
        >
          <div
            className="pba-progress-fill"
            style={{ width: `${Math.min(Math.max(progressPercent, 4), 100)}%` }}
          />
        </div>

        <span className="pba-dish-amount">{amount}</span>
      </div>
    </div>
  );
}
