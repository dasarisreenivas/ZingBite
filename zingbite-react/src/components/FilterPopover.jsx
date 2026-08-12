import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Filter, RotateCcw, X } from 'lucide-react';
import './FilterPopover.css';

export const DEFAULT_FILTER_SECTIONS = [
  {
    key: 'type',
    title: 'Dietary Preference',
    options: [
      { id: 'veg', label: 'Vegetarian' },
      { id: 'non-veg', label: 'Non-Vegetarian' }
    ]
  },
  {
    key: 'rating',
    title: 'Rating',
    options: [
      { id: '4-plus', label: '4.0 Stars & Above' },
      { id: '4-5-plus', label: '4.5 Stars & Above' }
    ]
  },
  {
    key: 'delivery',
    title: 'Delivery Speed & Cost',
    options: [
      { id: 'fast-delivery', label: 'Fast Delivery (< 30 mins)' },
      { id: 'free-delivery', label: 'Free Delivery' }
    ]
  },
  {
    key: 'features',
    title: 'Special Features',
    options: [
      { id: 'offers', label: 'Special Offers' },
      { id: 'best-seller', label: 'Best Sellers' },
      { id: 'top-rated', label: 'Top Rated' }
    ]
  }
];

export function FilterPopover({
  value = [],
  onChange,
  onApply,
  onReset,
  sections = DEFAULT_FILTER_SECTIONS,
  triggerLabel = 'Filter',
  title = 'Filter options',
  subtitle = 'Refine your selection',
  className = ''
}) {
  const titleId = useId();
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const [draftFilters, setDraftFilters] = useState(() => (Array.isArray(value) ? [...value] : []));
  const [isResetSpinning, setIsResetSpinning] = useState(false);

  const selectedCount = Array.isArray(value) ? value.length : 0;
  const draftCount = draftFilters.length;

  // Sync draft filters when value prop updates
  useEffect(() => {
    if (Array.isArray(value)) {
      setDraftFilters([...value]);
    }
  }, [value]);

  const calculatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popoverWidth = 360;
    const margin = 16;
    const top = rect.bottom + 8;
    const left = Math.min(
      Math.max(margin, rect.right - popoverWidth),
      window.innerWidth - popoverWidth - margin
    );

    setPosition({
      top: `${Math.min(top, window.innerHeight - 300)}px`,
      left: `${Math.max(margin, left)}px`
    });
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    calculatePosition();

    const handleResize = () => calculatePosition();
    const handleOutsideClick = (e) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target)
      ) {
        closePopover();
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        closePopover();
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleResize, true);
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleResize, true);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const openPopover = () => {
    setDraftFilters(Array.isArray(value) ? [...value] : []);
    setIsOpen(true);
  };

  const closePopover = () => {
    setIsOpen(false);
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  };

  const toggleOption = (optionId) => {
    const next = draftFilters.includes(optionId)
      ? draftFilters.filter((id) => id !== optionId)
      : [...draftFilters, optionId];
    setDraftFilters(next);
    if (onChange) onChange(next);
  };

  const handleReset = () => {
    setIsResetSpinning(true);
    setDraftFilters([]);
    if (onReset) onReset();
    if (onChange) onChange([]);
    setTimeout(() => setIsResetSpinning(false), 400);
  };

  const handleApply = () => {
    if (onApply) onApply(draftFilters);
    closePopover();
  };

  const EASE_PREMIUM = [0.2, 0.75, 0.25, 1];

  return (
    <div className={`filter-popover-root ${className}`}>
      {/* Filter Button / Trigger */}
      <button
        ref={triggerRef}
        type="button"
        className={`filter-popover-trigger ${selectedCount > 0 ? 'is-active' : ''} ${isOpen ? 'is-open' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={triggerLabel}
        onClick={() => (isOpen ? closePopover() : openPopover())}
      >
        <span className="filter-popover-trigger-icon">
          <Filter size={17} />
        </span>
        <span>{triggerLabel}</span>
        {selectedCount > 0 && (
          <span className="filter-popover-trigger-count">{selectedCount}</span>
        )}
      </button>

      {/* Floating Popover Portal */}
      {createPortal(
        <AnimatePresence>
          {isOpen && position && (
            <div className="filter-popover-layer">
              <div
                className="filter-popover-layer-dismiss"
                onClick={closePopover}
                aria-hidden="true"
              />
              <motion.div
                ref={popoverRef}
                className="filter-popover-box"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                style={position}
                initial={{ opacity: 0, y: -8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.985 }}
                transition={{ duration: 0.22, ease: EASE_PREMIUM }}
              >
                <div className="filter-popover-content">
                  {/* Header - Stagger reveal step 1 */}
                  <motion.header
                    className="filter-popover-header"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: 0.03, ease: EASE_PREMIUM }}
                  >
                    <div>
                      <h3 id={titleId} className="filter-popover-header-title">
                        {title}
                      </h3>
                      {subtitle && (
                        <p className="filter-popover-header-subtitle">{subtitle}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      className="filter-popover-close-btn"
                      onClick={closePopover}
                      aria-label="Close filter panel"
                    >
                      <X size={16} />
                    </button>
                  </motion.header>

                  {/* Filter Category Sections */}
                  <div className="filter-popover-sections">
                    {sections.map((section, sectionIdx) => (
                      <fieldset key={section.key} className="filter-popover-section">
                        {/* Section Label - Stagger reveal step 2 */}
                        <motion.legend
                          className="filter-popover-section-label"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.2,
                            delay: 0.05 + sectionIdx * 0.03,
                            ease: EASE_PREMIUM
                          }}
                        >
                          {section.title}
                        </motion.legend>

                        {/* Category Rows & Custom Checkboxes - Stagger reveal step 3 */}
                        {section.options.map((option, optionIdx) => {
                          const isChecked = draftFilters.includes(option.id);
                          const totalIndex = sectionIdx * 3 + optionIdx;

                          return (
                            <motion.label
                              key={option.id}
                              className="filter-popover-row"
                              initial={{ opacity: 0, x: -6 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{
                                duration: 0.18,
                                delay: 0.08 + totalIndex * 0.035,
                                ease: EASE_PREMIUM
                              }}
                              whileTap={{ scale: 0.985 }}
                            >
                              <input
                                type="checkbox"
                                className="filter-popover-input"
                                checked={isChecked}
                                onChange={() => toggleOption(option.id)}
                              />
                              <span
                                className={`filter-popover-checkbox ${isChecked ? 'is-checked' : ''}`}
                              >
                                <AnimatePresence initial={false}>
                                  {isChecked && (
                                    <motion.span
                                      initial={{ opacity: 0, scale: 0.5 }}
                                      animate={{ opacity: 1, scale: 1 }}
                                      exit={{ opacity: 0, scale: 0.5 }}
                                      transition={{ duration: 0.18, ease: EASE_PREMIUM }}
                                    >
                                      <Check className="filter-popover-check-icon" />
                                    </motion.span>
                                  )}
                                </AnimatePresence>
                              </span>
                              <span className="filter-popover-row-text">{option.label}</span>
                            </motion.label>
                          );
                        })}
                      </fieldset>
                    ))}
                  </div>

                  {/* Action Area Footer - Stagger reveal step 4 */}
                  <motion.footer
                    className="filter-popover-footer"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: 0.22, ease: EASE_PREMIUM }}
                  >
                    <button
                      type="button"
                      className={`filter-popover-reset-btn ${isResetSpinning ? 'is-spinning' : ''}`}
                      onClick={handleReset}
                    >
                      <span className="filter-popover-reset-icon">
                        <RotateCcw size={14} />
                      </span>
                      Reset
                    </button>

                    <motion.button
                      type="button"
                      className="filter-popover-apply-btn"
                      onClick={handleApply}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <span className="filter-popover-apply-shine" />
                      Apply {draftCount > 0 ? `(${draftCount})` : ''}
                    </motion.button>
                  </motion.footer>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
