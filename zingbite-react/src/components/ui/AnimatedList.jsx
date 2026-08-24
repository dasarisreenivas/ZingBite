import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, useInView } from 'motion/react';
import './AnimatedList.css';

/**
 * Directional animated list item component.
 * Uses useInView with triggerOnce: false to continuously animate items
 * from below (downward scroll) or from above (upward scroll).
 */
function AnimatedListItem({
  item,
  index,
  scrollDirection,
  isSelected,
  onSelect,
  renderItem,
  itemClassName
}) {
  const itemRef = useRef(null);
  const inView = useInView(itemRef, { amount: 0.25, triggerOnce: false });

  const isReducedMotion = typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Directional entrance calculation
  const hiddenState = isReducedMotion
    ? { opacity: 0 }
    : scrollDirection === 'down'
      ? { opacity: 0, y: 45, scale: 0.96, filter: 'blur(5px)' }
      : { opacity: 0, y: -45, scale: 0.96, filter: 'blur(5px)' };

  const visibleState = isReducedMotion
    ? { opacity: 1 }
    : { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' };

  const transition = isReducedMotion
    ? { duration: 0.15 }
    : {
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1],
        delay: Math.min((index % 4) * 0.05, 0.2)
      };

  return (
    <motion.div
      ref={itemRef}
      data-index={index}
      className={`animated-list-item ${isSelected ? 'selected' : ''} ${itemClassName || ''}`}
      initial={hiddenState}
      animate={inView ? visibleState : hiddenState}
      transition={transition}
      whileHover={isReducedMotion ? {} : { y: -2, scale: 1.01 }}
      onClick={() => onSelect(item, index)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(item, index);
        }
      }}
      tabIndex={0}
      role="option"
      aria-selected={isSelected}
    >
      {renderItem ? (
        renderItem(item, index, isSelected)
      ) : (
        <div className="animated-list-item-content">
          <div className="animated-list-item-main">
            <div>
              <div className="animated-list-item-title">
                {item.name || item.menuName || item.title || item.label || `Item #${index + 1}`}
              </div>
              {(item.description || item.subtitle || item.category || item.type || item.cuisine) && (
                <div className="animated-list-item-subtitle">
                  {item.description || item.subtitle || item.category || item.type || item.cuisine}
                </div>
              )}
            </div>
          </div>
          {(item.price !== undefined || item.status || item.badge) && (
            <div className="animated-list-item-badge">
              {item.price !== undefined ? `₹${item.price}` : item.status || item.badge}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}

/**
 * AnimatedList Component
 * Upgraded React Bits AnimatedList with scroll-direction awareness,
 * repeatable entrances, smooth blur/scale/y movement, top/bottom gradients,
 * and keyboard navigation.
 */
export function AnimatedList({
  items = [],
  onItemSelect,
  showGradients = true,
  enableArrowNavigation = true,
  displayScrollbar = true,
  initialSelectedIndex = -1,
  className = '',
  itemClassName = '',
  renderItem
}) {
  const listRef = useRef(null);
  const [scrollDirection, setScrollDirection] = useState('down');
  const lastScrollTopRef = useRef(0);
  const scrollDirectionRef = useRef('down');

  const [selectedIndex, setSelectedIndex] = useState(initialSelectedIndex);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(true);

  // Sync initial index if prop changes
  useEffect(() => {
    setSelectedIndex(initialSelectedIndex);
  }, [initialSelectedIndex]);

  // Track container scroll direction and gradient states
  const handleScroll = useCallback(() => {
    const container = listRef.current;
    if (!container) return;

    const currentScrollTop = container.scrollTop;
    const scrollHeight = container.scrollHeight;
    const clientHeight = container.clientHeight;

    // Detect scroll direction with a 3px noise threshold
    if (currentScrollTop > lastScrollTopRef.current + 3) {
      if (scrollDirectionRef.current !== 'down') {
        scrollDirectionRef.current = 'down';
        setScrollDirection('down');
      }
    } else if (currentScrollTop < lastScrollTopRef.current - 3) {
      if (scrollDirectionRef.current !== 'up') {
        scrollDirectionRef.current = 'up';
        setScrollDirection('up');
      }
    }
    lastScrollTopRef.current = currentScrollTop;

    // Gradient visibility
    if (showGradients) {
      setCanScrollUp(currentScrollTop > 8);
      setCanScrollDown(currentScrollTop < scrollHeight - clientHeight - 8);
    }
  }, [showGradients]);

  // Performant scroll listener using requestAnimationFrame
  const onScrollHandler = useCallback(() => {
    window.requestAnimationFrame(handleScroll);
  }, [handleScroll]);

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;

    handleScroll();
    container.addEventListener('scroll', onScrollHandler, { passive: true });
    return () => container.removeEventListener('scroll', onScrollHandler);
  }, [handleScroll, onScrollHandler]);

  // Scroll to index helper
  const scrollToIndex = useCallback((idx) => {
    const container = listRef.current;
    if (!container) return;
    const targetItem = container.querySelector(`[data-index="${idx}"]`);
    if (targetItem) {
      targetItem.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, []);

  // Keyboard navigation listener
  const handleKeyDown = useCallback((e) => {
    if (!enableArrowNavigation || !items || items.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIndex = Math.min(selectedIndex + 1, items.length - 1);
      setSelectedIndex(nextIndex);
      scrollToIndex(nextIndex);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIndex = Math.max(selectedIndex - 1, 0);
      setSelectedIndex(prevIndex);
      scrollToIndex(prevIndex);
    } else if (e.key === 'Enter') {
      if (selectedIndex >= 0 && selectedIndex < items.length) {
        e.preventDefault();
        onItemSelect?.(items[selectedIndex], selectedIndex);
      }
    }
  }, [enableArrowNavigation, items, selectedIndex, onItemSelect, scrollToIndex]);

  const handleSelect = (item, index) => {
    setSelectedIndex(index);
    onItemSelect?.(item, index);
  };

  return (
    <div className={`animated-list-container ${className}`}>
      {/* Top Gradient */}
      {showGradients && (
        <div
          className="top-gradient"
          style={{ opacity: canScrollUp ? 1 : 0 }}
          aria-hidden="true"
        />
      )}

      {/* Main Scroll Container */}
      <div
        ref={listRef}
        className={`animated-list-scroll ${displayScrollbar ? 'display-scrollbar' : 'no-scrollbar'}`}
        onKeyDown={handleKeyDown}
        tabIndex={0}
        role="listbox"
        aria-label="Animated List"
      >
        {items.map((item, index) => (
          <AnimatedListItem
            key={item.id || item.menuId || index}
            item={item}
            index={index}
            scrollDirection={scrollDirection}
            isSelected={index === selectedIndex}
            onSelect={handleSelect}
            renderItem={renderItem}
            itemClassName={itemClassName}
          />
        ))}
      </div>

      {/* Bottom Gradient */}
      {showGradients && (
        <div
          className="bottom-gradient"
          style={{ opacity: canScrollDown ? 1 : 0 }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

export default AnimatedList;
