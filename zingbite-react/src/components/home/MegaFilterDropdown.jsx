import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { BsCheckLg } from 'react-icons/bs';
import { PiFunnelSimpleBold } from 'react-icons/pi';
import { X } from 'lucide-react';
import { isVegDish } from '../../utils/menuDisplay';
import './MegaFilterDropdown.css';

const SPRING = { type: 'spring', stiffness: 260, damping: 24, mass: 0.8 };

export const DEFAULT_MEGA_FILTERS = {
  type: 'all',
  rating: 'all',
  cost: 'all',
  additional: []
};

const FILTER_SECTIONS = [
  {
    key: 'type',
    title: 'Type',
    options: [
      ['all', 'All'],
      ['veg', 'Veg'],
      ['non-veg', 'Non-Veg']
    ]
  },
  {
    key: 'rating',
    title: 'Rating',
    options: [
      ['all', 'All'],
      ['low-high', 'Low to High'],
      ['high-low', 'High to Low'],
      ['4-plus', '4 Stars and Above'],
      ['4-5-plus', '4.5 Stars and Above']
    ]
  },
  {
    key: 'cost',
    title: 'Cost',
    options: [
      ['all', 'All'],
      ['low-high', 'Low to High'],
      ['high-low', 'High to Low'],
      ['under-200', 'Under ₹200'],
      ['200-500', '₹200 to ₹500'],
      ['above-500', 'Above ₹500']
    ]
  }
];

const ADDITIONAL_OPTIONS = [
  ['fast-delivery', 'Fast Delivery'],
  ['free-delivery', 'Free Delivery'],
  ['offers', 'Offers Available'],
  ['best-seller', 'Best Seller'],
  ['top-rated', 'Top Rated']
];

const copyFilters = (filters = DEFAULT_MEGA_FILTERS) => ({
  ...DEFAULT_MEGA_FILTERS,
  ...filters,
  additional: [...(filters.additional || [])]
});

const numberValue = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const itemRating = (item) => numberValue(item?.rating ?? item?.restaurant?.rating);
const itemPrice = (item) => numberValue(item?.price);

export const getActiveMegaFilterCount = (filters = DEFAULT_MEGA_FILTERS) => (
  ['type', 'rating', 'cost'].filter((key) => filters[key] && filters[key] !== 'all').length
  + (filters.additional || []).length
);

export const filterCategoryMenuItems = (items, filters = DEFAULT_MEGA_FILTERS) => {
  if (!Array.isArray(items)) return [];

  const filtered = items.filter((item) => {
    const rating = itemRating(item);
    const price = itemPrice(item);
    const restaurant = item.restaurant || {};

    if (filters.type === 'veg' && !isVegDish(item)) return false;
    if (filters.type === 'non-veg' && isVegDish(item)) return false;
    if (filters.rating === '4-plus' && (rating === null || rating < 4)) return false;
    if (filters.rating === '4-5-plus' && (rating === null || rating < 4.5)) return false;
    if (filters.cost === 'under-200' && (price === null || price >= 200)) return false;
    if (filters.cost === '200-500' && (price === null || price < 200 || price > 500)) return false;
    if (filters.cost === 'above-500' && (price === null || price <= 500)) return false;

    return (filters.additional || []).every((filter) => {
      if (filter === 'fast-delivery') {
        const minutes = numberValue(restaurant.deliveryTime ?? item.deliveryTime);
        return minutes !== null && minutes <= 30;
      }
      if (filter === 'free-delivery') {
        const fee = numberValue(item.deliveryFee ?? restaurant.deliveryFee);
        return item.freeDelivery === true || restaurant.freeDelivery === true || fee === 0;
      }
      if (filter === 'offers') return numberValue(item.discount) > 0 || Boolean(item.offer || item.offerAvailable);
      if (filter === 'best-seller') {
        const popularity = numberValue(item.popularity);
        const rank = numberValue(item.recommendedRank);
        return item.isBestSeller === true || item.bestSeller === true
          || (popularity !== null && popularity >= 75) || (rank !== null && rank <= 3);
      }
      if (filter === 'top-rated') return rating !== null && rating >= 4.5;
      return true;
    });
  });

  const sortRules = [];
  if (filters.rating === 'low-high') sortRules.push([itemRating, 1]);
  if (filters.rating === 'high-low') sortRules.push([itemRating, -1]);
  if (filters.cost === 'low-high') sortRules.push([itemPrice, 1]);
  if (filters.cost === 'high-low') sortRules.push([itemPrice, -1]);
  if (sortRules.length === 0) return filtered;

  return filtered
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      for (const [readValue, direction] of sortRules) {
        const first = readValue(a.item);
        const second = readValue(b.item);
        if (first === null && second !== null) return 1;
        if (first !== null && second === null) return -1;
        if (first !== second) return (first - second) * direction;
      }
      return a.index - b.index;
    })
    .map(({ item }) => item);
};

export function MegaFilterDropdown({ value = DEFAULT_MEGA_FILTERS, onApply }) {
  const titleId = useId();
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState(() => copyFilters(value));
  const [position, setPosition] = useState(null);
  const appliedCount = getActiveMegaFilterCount(value);
  const draftCount = getActiveMegaFilterCount(draft);

  const updatePosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(920, window.innerWidth - 32);
    const top = Math.min(rect.bottom + 10, Math.max(16, window.innerHeight - 560));
    setPosition({
      top,
      left: Math.min(Math.max(16, rect.right - width), window.innerWidth - width - 16),
      width,
      maxHeight: window.innerHeight - top - 16
    });
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    updatePosition();
    const focusFrame = requestAnimationFrame(() => panelRef.current?.focus());
    window.addEventListener('resize', updatePosition);
    return () => {
      cancelAnimationFrame(focusFrame);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen]);

  const open = () => {
    setDraft(copyFilters(value));
    setIsOpen(true);
  };

  const close = () => {
    setIsOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const handlePanelKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = [...panelRef.current.querySelectorAll('button, input')].filter((control) => !control.disabled);
    if (event.shiftKey && document.activeElement === controls[0]) {
      event.preventDefault();
      controls.at(-1)?.focus();
    } else if (!event.shiftKey && document.activeElement === controls.at(-1)) {
      event.preventDefault();
      controls[0]?.focus();
    }
  };

  const setSingleFilter = (key, option) => setDraft((current) => ({ ...current, [key]: option }));
  const toggleAdditional = (option) => setDraft((current) => ({
    ...current,
    additional: current.additional.includes(option)
      ? current.additional.filter((value) => value !== option)
      : [...current.additional, option]
  }));

  return (
    <MotionConfig transition={SPRING} reducedMotion="user">
      <div className="mega-filter-root">
        <motion.button
          ref={triggerRef}
          type="button"
          className={`mega-filter-trigger ${appliedCount ? 'is-active' : ''}`}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-label="Filters"
          onClick={() => isOpen ? close() : open()}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.94 }}
        >
          <PiFunnelSimpleBold aria-hidden="true" />
        </motion.button>
        <motion.span
          className={`mega-filter-trigger-count ${appliedCount ? 'is-active' : ''}`}
          aria-hidden="true"
          initial={{ x: -24, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          key={appliedCount}
        >
          {appliedCount}
        </motion.span>

        {createPortal(
          <AnimatePresence initial={false}>
            {isOpen && position && (
              <motion.div
                className="mega-filter-layer"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onMouseDown={(event) => event.target === event.currentTarget && close()}
              >
                <motion.section
                  ref={panelRef}
                  className="mega-filter-panel"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={titleId}
                  tabIndex={-1}
                  style={position}
                  initial={{ opacity: 0, y: 26, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 18, scale: 0.96 }}
                  onKeyDown={handlePanelKeyDown}
                >
            <header className="mega-filter-header">
              <div>
                <span>Personalise your picks</span>
                <h3 id={titleId}>Filter dishes</h3>
              </div>
              <motion.button
                type="button"
                className="mega-filter-close"
                onClick={close}
                aria-label="Close filters"
                whileHover={{ rotate: 8, scale: 1.06 }}
                whileTap={{ scale: 0.9 }}
              >
                <X size={20} />
              </motion.button>
            </header>

            <div className="mega-filter-grid">
              {FILTER_SECTIONS.map((section, sectionIndex) => (
                <motion.fieldset
                  className="mega-filter-section"
                  key={section.key}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...SPRING, delay: 0.08 + sectionIndex * 0.05 }}
                >
                  <legend>{section.title}</legend>
                  <div className="mega-filter-options">
                    {section.options.map(([option, label], optionIndex) => {
                      const selected = draft[section.key] === option;
                      return (
                        <motion.label
                          className={`mega-filter-option ${selected ? 'is-selected' : ''}`}
                          key={option}
                          initial={{ opacity: 0, y: 24, scale: 1.03 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ ...SPRING, delay: 0.12 + (sectionIndex * 5 + optionIndex) * 0.025 }}
                          whileHover={{ x: 3 }}
                          whileTap={{ scale: 0.985 }}
                        >
                          <input
                            className="mega-filter-input"
                            type="radio"
                            name={`${titleId}-${section.key}`}
                            value={option}
                            checked={selected}
                            onChange={() => setSingleFilter(section.key, option)}
                          />
                          <motion.span
                            className="mega-filter-check"
                            animate={{
                              backgroundColor: selected ? '#f7374f' : 'rgba(0, 0, 0, 0)',
                              borderColor: selected ? '#f7374f' : 'rgba(148, 148, 158, 0.55)'
                            }}
                          >
                            <motion.span animate={{ scale: selected ? 1 : 0, opacity: selected ? 1 : 0 }}>
                              <BsCheckLg aria-hidden="true" />
                            </motion.span>
                          </motion.span>
                          <span>{label}</span>
                        </motion.label>
                      );
                    })}
                  </div>
                </motion.fieldset>
              ))}

              <motion.fieldset
                className="mega-filter-section"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...SPRING, delay: 0.23 }}
              >
                <legend>Additional Filters</legend>
                <div className="mega-filter-options">
                  {ADDITIONAL_OPTIONS.map(([option, label], optionIndex) => {
                    const selected = draft.additional.includes(option);
                    return (
                      <motion.label
                        className={`mega-filter-option ${selected ? 'is-selected' : ''}`}
                        key={option}
                        initial={{ opacity: 0, y: 24, scale: 1.03 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ ...SPRING, delay: 0.32 + optionIndex * 0.025 }}
                        whileHover={{ x: 3 }}
                        whileTap={{ scale: 0.985 }}
                      >
                        <input
                          className="mega-filter-input"
                          type="checkbox"
                          value={option}
                          checked={selected}
                          onChange={() => toggleAdditional(option)}
                        />
                        <motion.span
                          className="mega-filter-check"
                          animate={{
                            backgroundColor: selected ? '#f7374f' : 'rgba(0, 0, 0, 0)',
                            borderColor: selected ? '#f7374f' : 'rgba(148, 148, 158, 0.55)'
                          }}
                        >
                          <motion.span animate={{ scale: selected ? 1 : 0, opacity: selected ? 1 : 0 }}>
                            <BsCheckLg aria-hidden="true" />
                          </motion.span>
                        </motion.span>
                        <span>{label}</span>
                      </motion.label>
                    );
                  })}
                </div>
              </motion.fieldset>
            </div>

            <footer className="mega-filter-footer">
              <motion.button
                type="button"
                className="mega-filter-clear"
                onClick={() => setDraft(copyFilters())}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.96 }}
              >
                Clear All
              </motion.button>
              <motion.button
                type="button"
                className="mega-filter-apply"
                onClick={() => {
                  onApply(copyFilters(draft));
                  close();
                }}
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
              >
                Apply Filters ({draftCount})
              </motion.button>
            </footer>
                </motion.section>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
      </div>
    </MotionConfig>
  );
}
