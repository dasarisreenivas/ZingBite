import React from 'react';
import { Sparkles } from 'lucide-react';

/**
 * FloatingActionButton: Fixed circular neumorphic FAB in accent red with sparkles icon
 */
export default function FloatingActionButton({ onClick, ariaLabel = 'AI Analytics Insights' }) {
  return (
    <button
      type="button"
      className="pba-fab-btn"
      onClick={onClick}
      aria-label={ariaLabel}
      title={ariaLabel}
    >
      <Sparkles size={24} strokeWidth={2.2} aria-hidden="true" />
    </button>
  );
}
