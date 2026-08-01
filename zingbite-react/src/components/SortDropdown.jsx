import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  SlidersHorizontal
} from 'lucide-react';
import { MENU_SORT_OPTIONS } from '../constants/sortOptions';

export const SORT_OPTIONS = MENU_SORT_OPTIONS;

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
  const width = Math.min(310, window.innerWidth - 32);
  const desiredHeight = Math.min((optionCount * 53) + 16, 560, window.innerHeight * 0.7);
  const spaceBelow = window.innerHeight - rect.bottom - 16;
  const spaceAbove = rect.top - 16;
  const openAbove = spaceBelow < Math.min(desiredHeight, 240) && spaceAbove > spaceBelow;
  const maxHeight = Math.max(120, Math.min(desiredHeight, openAbove ? spaceAbove : spaceBelow));

  return {
    top: `${openAbove ? Math.max(16, rect.top - maxHeight - 8) : rect.bottom + 8}px`,
    left: `${Math.min(Math.max(16, rect.right - width), window.innerWidth - width - 16)}px`,
    width: `${width}px`,
    maxHeight: `${maxHeight}px`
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
  const optionRefs = useRef([]);
  const selectedIndex = Math.max(0, options.findIndex(option => option.value === value));
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const [menuPosition, setMenuPosition] = useState(null);
  const selectedOption = options[selectedIndex];

  useEffect(() => {
    if (!isOpen) return undefined;

    const focusFrame = requestAnimationFrame(() => optionRefs.current[activeIndex]?.focus());
    const closeOnOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setIsOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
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

  const openAt = (index) => {
    setActiveIndex(index);
    setMenuPosition(getMenuPosition(triggerRef.current, options.length));
    setIsOpen(true);
  };

  const selectOption = (index) => {
    const option = options[index];
    if (option.value !== value) onChange(option.value);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (event) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Home') openAt(0);
    else if (event.key === 'End') openAt(options.length - 1);
    else openAt(event.key === 'ArrowUp' ? options.length - 1 : selectedIndex);
  };

  const handleListKeyDown = (event) => {
    let nextIndex;
    if (event.key === 'ArrowDown') nextIndex = (activeIndex + 1) % options.length;
    else if (event.key === 'ArrowUp') nextIndex = (activeIndex - 1 + options.length) % options.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = options.length - 1;
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectOption(activeIndex);
      return;
    } else if (event.key === 'Tab') {
      setIsOpen(false);
      return;
    } else {
      return;
    }

    event.preventDefault();
    setActiveIndex(nextIndex);
    optionRefs.current[nextIndex]?.focus();
  };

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
        onClick={() => isOpen ? setIsOpen(false) : openAt(selectedIndex)}
        onKeyDown={handleTriggerKeyDown}
      >
        <TriggerIcon size={17} aria-hidden="true" />
        <span className="sort-dropdown__label">{label}:</span>
        <strong>{selectedOption.label}</strong>
        <ChevronDown className="sort-dropdown__chevron" size={17} aria-hidden="true" />
      </button>

      {isOpen && menuPosition && createPortal(
        <div
          ref={menuRef}
          id={listboxId}
          className="sort-dropdown__menu"
          role="listbox"
          aria-label={ariaLabel}
          style={menuPosition}
          onKeyDown={handleListKeyDown}
        >
          {options.map((option, index) => {
            const Icon = option.icon;
            const isSelected = option.value === selectedOption.value;
            return (
              <button
                key={option.value}
                ref={element => { optionRefs.current[index] = element; }}
                type="button"
                className={`sort-dropdown__option ${isSelected ? 'is-selected' : ''}`}
                role="option"
                aria-selected={isSelected}
                tabIndex={index === activeIndex ? 0 : -1}
                onClick={() => selectOption(index)}
                onPointerMove={() => setActiveIndex(index)}
              >
                <span className="sort-dropdown__option-icon"><Icon size={17} aria-hidden="true" /></span>
                <span className="sort-dropdown__option-copy">
                  <strong>{option.label}</strong>
                  <small>{option.description}</small>
                </span>
                <Check className="sort-dropdown__check" size={17} aria-hidden="true" />
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
};

export default SortDropdown;
