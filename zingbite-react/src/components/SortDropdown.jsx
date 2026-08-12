import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Check,
  ChevronDown,
  SlidersHorizontal
} from 'lucide-react';
import { MENU_SORT_OPTIONS } from '../constants/sortOptions';

export const SORT_OPTIONS = MENU_SORT_OPTIONS;

const EASE_PREMIUM = [0.2, 0.75, 0.25, 1];

const numericValue = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'string' ? Number.parseFloat(value) : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const dateValue = (value) => {
  if (typeof value !== 'string' && !(value instanceof Date)) return null;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
};

const SORT_RULES = {
  recommended: { direction: 1, value: item => numericValue(item?.recommendedRank) },
  popular: { direction: -1, value: item => numericValue(item?.popularity) },
  rating: { direction: -1, value: item => numericValue(item?.rating ?? item?.restaurant?.rating) },
  'price-low': { direction: 1, value: item => numericValue(item?.price) },
  'price-high': { direction: -1, value: item => numericValue(item?.price) },
  delivery: { direction: 1, value: item => numericValue(item?.deliveryTime ?? item?.restaurant?.deliveryTime) },
  distance: { direction: 1, value: item => numericValue(item?.distance ?? item?.distanceKm ?? item?.restaurant?.distance ?? item?.restaurant?.distanceKm) },
  newest: { direction: -1, value: item => dateValue(item?.createdAt) ?? numericValue(item?.menuId) },
  orders: { direction: -1, value: item => numericValue(item?.orderCount) },
  offers: { direction: -1, value: item => numericValue(item?.discount) }
};

const getMenuPosition = (trigger, optionCount) => {
  const rect = trigger.getBoundingClientRect();
  const margin = window.innerWidth <= 576 ? 12 : 16;
  const width = Math.min(360, window.innerWidth - (margin * 2));
  const desiredHeight = Math.min((optionCount * 64) + 112, 620, window.innerHeight * 0.78);
  const spaceBelow = window.innerHeight - rect.bottom - margin;
  const spaceAbove = rect.top - margin;
  const openAbove = spaceBelow < Math.min(desiredHeight, 260) && spaceAbove > spaceBelow;
  const maxHeight = Math.max(160, Math.min(desiredHeight, openAbove ? spaceAbove : spaceBelow));

  return {
    top: `${openAbove ? Math.max(margin, rect.top - maxHeight - 8) : rect.bottom + 8}px`,
    left: `${Math.min(Math.max(margin, rect.right - width), window.innerWidth - width - margin)}px`,
    width: `${width}px`,
    maxHeight: `${maxHeight}px`,
    transformOrigin: openAbove ? 'bottom right' : 'top right'
  };
};

export const sortMenuItems = (items, sortOption = 'recommended') => {
  if (!Array.isArray(items)) return [];
  const rule = SORT_RULES[sortOption] || SORT_RULES.recommended;

  return items
    .map((item, index) => ({ item, index, value: rule.value(item) }))
    .sort((a, b) => {
      if (a.value === null && b.value === null) return a.index - b.index;
      if (a.value === null) return 1;
      if (b.value === null) return -1;
      return ((a.value - b.value) * rule.direction) || (a.index - b.index);
    })
    .map(({ item }) => item);
};

const SortDropdown = ({
  value,
  onChange,
  options = SORT_OPTIONS,
  label = 'Sort by',
  ariaLabel = 'Sort items',
  triggerAriaLabel,
  fullWidth = false,
  icon: TriggerIcon = SlidersHorizontal,
  disabled = false
}) => {
  const listboxId = useId();
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const reduceMotion = useReducedMotion();
  const selectedIndex = Math.max(0, options.findIndex(option => option.value === value));
  const [isOpen, setIsOpen] = useState(false);
  const [motionAllowed, setMotionAllowed] = useState(true);
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const [menuPosition, setMenuPosition] = useState(null);
  const selectedOption = options[selectedIndex] || options[0];
  const motionEnabled = motionAllowed && !reduceMotion;
  const menuTitle = triggerAriaLabel ? label : 'Sort options';
  const menuSubtitle = triggerAriaLabel ? ariaLabel : 'Choose how results are ordered';

  useEffect(() => {
    if (!isOpen) return undefined;

    const focusFrame = requestAnimationFrame(() => {
      menuRef.current?.querySelector(`[data-sort-index="${activeIndex}"]`)?.focus();
    });
    const closeOnOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) {
        setMotionAllowed(true);
        setIsOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      setMotionAllowed(false);
      setIsOpen(false);
      triggerRef.current?.focus();
    };
    const updatePosition = () => setMenuPosition(getMenuPosition(triggerRef.current, options.length));

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [activeIndex, isOpen, options.length]);

  const openAt = (index, animate = true) => {
    setMotionAllowed(animate);
    setActiveIndex(index);
    setMenuPosition(getMenuPosition(triggerRef.current, options.length));
    setIsOpen(true);
  };

  const selectOption = (index, animate = true) => {
    const option = options[index];
    if (option.value !== value && onChange) onChange(option.value);
    setMotionAllowed(animate);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (event) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Home') openAt(0, false);
    else if (event.key === 'End') openAt(options.length - 1, false);
    else openAt(event.key === 'ArrowUp' ? options.length - 1 : selectedIndex, false);
  };

  const handleListKeyDown = (event) => {
    let nextIndex;
    if (event.key === 'ArrowDown') nextIndex = (activeIndex + 1) % options.length;
    else if (event.key === 'ArrowUp') nextIndex = (activeIndex - 1 + options.length) % options.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = options.length - 1;
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectOption(activeIndex, false);
      return;
    } else if (event.key === 'Tab') {
      setMotionAllowed(false);
      setIsOpen(false);
      return;
    } else {
      return;
    }

    event.preventDefault();
    setActiveIndex(nextIndex);
    menuRef.current?.querySelector(`[data-sort-index="${nextIndex}"]`)?.focus();
  };

  if (!selectedOption) return null;

  return (
    <div className={`sort-dropdown ${fullWidth ? 'sort-dropdown--full' : ''}`} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`sort-dropdown__trigger ${isOpen ? 'is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-label={triggerAriaLabel ? `${triggerAriaLabel}: ${selectedOption.label}` : undefined}
        disabled={disabled}
        onClick={() => {
          if (isOpen) {
            setMotionAllowed(true);
            setIsOpen(false);
          } else {
            openAt(selectedIndex);
          }
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <TriggerIcon size={17} aria-hidden="true" />
        <span className="sort-dropdown__label">{label}:</span>
        <strong>{selectedOption.label}</strong>
        <ChevronDown className="sort-dropdown__chevron" size={17} aria-hidden="true" />
      </button>

      {menuPosition && createPortal(
        <AnimatePresence>
          {isOpen && (
            <motion.div
              ref={menuRef}
              className="sort-dropdown__menu"
              style={menuPosition}
              initial={motionEnabled ? { opacity: 0, y: -8, scale: 0.97 } : false}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                transition: { duration: motionEnabled ? 0.22 : 0, ease: EASE_PREMIUM }
              }}
              exit={{
                opacity: 0,
                y: motionEnabled ? -6 : 0,
                scale: motionEnabled ? 0.985 : 1,
                transition: { duration: motionEnabled ? 0.18 : 0, ease: EASE_PREMIUM }
              }}
              onKeyDown={handleListKeyDown}
            >
              <motion.header
                className="sort-dropdown__header"
                initial={motionEnabled ? { opacity: 0, y: 7 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: motionEnabled ? 0.18 : 0, delay: motionEnabled ? 0.03 : 0, ease: EASE_PREMIUM }}
              >
                <strong>{menuTitle}</strong>
                <span>{menuSubtitle}</span>
              </motion.header>
              <motion.div
                className="sort-dropdown__section-label"
                initial={motionEnabled ? { opacity: 0, y: 7 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: motionEnabled ? 0.18 : 0, delay: motionEnabled ? 0.065 : 0, ease: EASE_PREMIUM }}
              >
                {triggerAriaLabel ? 'Available choices' : 'Sort order'}
              </motion.div>
              <div id={listboxId} className="sort-dropdown__options" role="listbox" aria-label={ariaLabel}>
                {options.map((option, index) => {
                  const Icon = option.icon;
                  const isSelected = option.value === selectedOption.value;
                  return (
                    <motion.button
                      key={option.value}
                      type="button"
                      data-sort-index={index}
                      className={`sort-dropdown__option ${isSelected ? 'is-selected' : ''}`}
                      role="option"
                      aria-selected={isSelected}
                      tabIndex={index === activeIndex ? 0 : -1}
                      initial={motionEnabled ? { opacity: 0, x: -6 } : false}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{
                        duration: motionEnabled ? 0.17 : 0,
                        delay: motionEnabled ? 0.09 + (index * 0.035) : 0,
                        ease: EASE_PREMIUM
                      }}
                      onClick={(event) => selectOption(index, event.detail !== 0)}
                      onPointerMove={() => setActiveIndex(index)}
                    >
                      <span className="sort-dropdown__option-icon">
                        {Icon && <Icon size={17} aria-hidden="true" />}
                      </span>
                      <span className="sort-dropdown__option-copy">
                        <strong>{option.label}</strong>
                        {option.description && <small>{option.description}</small>}
                      </span>
                      <span className="sort-dropdown__check" aria-hidden="true">
                        <Check size={13} />
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

export default SortDropdown;
