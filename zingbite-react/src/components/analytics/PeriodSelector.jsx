import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';

const PERIOD_OPTIONS = ['Last 7 Days', 'Last 30 Days', 'Last 90 Days'];

/**
 * PeriodSelector: Neumorphic dropdown for selecting analytics date ranges
 */
export default function PeriodSelector({
  selectedPeriod = 'Last 7 Days',
  onPeriodChange
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Handle keyboard navigation
  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
    } else if (e.key === 'ArrowDown' && !isOpen) {
      setIsOpen(true);
    }
  };

  const handleSelect = (period) => {
    onPeriodChange?.(period);
    setIsOpen(false);
  };

  return (
    <div className="pba-period-dropdown-wrap" ref={dropdownRef} onKeyDown={handleKeyDown}>
      <button
        type="button"
        className={`pba-period-trigger ${isOpen ? 'is-active' : ''}`}
        onClick={() => setIsOpen(prev => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Select analytics period. Current selection: ${selectedPeriod}`}
      >
        <span>{selectedPeriod}</span>
        <ChevronDown
          size={16}
          className={`pba-period-chevron ${isOpen ? 'is-open' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <ul className="pba-dropdown-menu" role="listbox" aria-label="Available time periods">
          {PERIOD_OPTIONS.map((period) => (
            <li key={period} role="option" aria-selected={selectedPeriod === period}>
              <button
                type="button"
                className={`pba-dropdown-item ${selectedPeriod === period ? 'is-selected' : ''}`}
                onClick={() => handleSelect(period)}
              >
                {period}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
