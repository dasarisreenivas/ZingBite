import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Search, X } from 'lucide-react';

export function AnimatedSearchBar({
  placeholder = 'Search...',
  onSearch,
  value,
  onChange,
  className = '',
  autoCollapseOnScroll = true,
  showDropdown = false,
  results
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [internalQuery, setInternalQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const lastScrollYRef = useRef(0);

  // Controlled vs Uncontrolled value sync
  const query = value !== undefined ? value : internalQuery;

  // Refs for scroll listener to prevent stale closures
  const isExpandedRef = useRef(isExpanded);
  const queryRef = useRef(query);

  useEffect(() => {
    isExpandedRef.current = isExpanded;
  }, [isExpanded]);

  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  // Handle Query Changes
  const handleQueryChange = (newVal) => {
    if (value === undefined) {
      setInternalQuery(newVal);
    }
    onChange?.(newVal);
    onSearch?.(newVal);
  };

  // Expand search bar
  const handleExpand = () => {
    if (!isExpanded) {
      setIsExpanded(true);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 80);
    }
  };

  // Clear query
  const handleClear = (e) => {
    e?.stopPropagation();
    handleQueryChange('');
    inputRef.current?.focus();
  };

  // Collapse search bar
  const handleCollapse = useCallback(() => {
    setIsExpanded(false);
    setIsFocused(false);
    handleQueryChange('');
    inputRef.current?.blur();
  }, []);

  // Performant scroll listener using requestAnimationFrame
  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentScrollY = window.scrollY || document.documentElement.scrollTop;
          const isScrollingDown = currentScrollY > lastScrollYRef.current + 5;

          // SCROLL REQUIREMENT:
          // Expanded AND input is empty AND user scrolls downward -> collapse search bar.
          // If input has text OR user scrolls upward -> do NOT collapse/expand automatically.
          if (
            autoCollapseOnScroll &&
            isExpandedRef.current &&
            !queryRef.current.trim() &&
            isScrollingDown
          ) {
            handleCollapse();
          }

          lastScrollYRef.current = currentScrollY;
          ticking = false;
        });
        ticking = true;
      }
    };

    lastScrollYRef.current = window.scrollY || document.documentElement.scrollTop;
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [autoCollapseOnScroll, handleCollapse]);

  // Keyboard shortcut listener (Escape to collapse)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isExpandedRef.current) {
        handleCollapse();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleCollapse]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsFocused(false);
        // Collapse if empty when clicking outside
        if (isExpandedRef.current && !queryRef.current.trim()) {
          setIsExpanded(false);
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div
      ref={containerRef}
      className={`asb-wrapper ${isExpanded ? 'is-expanded' : 'is-collapsed'} ${isFocused ? 'is-focused' : ''} ${className}`}
    >
      <style>{`
        .asb-wrapper {
          position: relative;
          display: inline-flex;
          align-items: center;
          vertical-align: middle;
          font-family: inherit;
          z-index: 20;
          flex-shrink: 0;
          white-space: nowrap;
        }

        .asb-bar {
          height: 40px;
          border-radius: 9999px;
          background: var(--bg-card, #ffffff);
          border: 1.5px solid var(--border-medium, #e0e0e0);
          box-shadow: var(--shadow-sm, 0 2px 8px rgba(0, 0, 0, 0.06));
          display: inline-flex;
          align-items: center;
          padding: 0 4px;
          width: 40px;
          overflow: hidden;
          transition: width 480ms cubic-bezier(0.22, 1, 0.36, 1),
                      border-color 300ms ease,
                      box-shadow 300ms ease,
                      background-color 300ms ease;
          box-sizing: border-box;
          cursor: pointer;
        }

        .asb-wrapper.is-expanded .asb-bar {
          width: min(280px, calc(100vw - 48px));
          padding: 0 12px 0 4px;
          cursor: default;
          border-color: var(--brand-red, #f7374f);
          box-shadow: 0 0 0 3px var(--brand-tint-medium, rgba(247, 55, 79, 0.12)), var(--shadow-md, 0 4px 14px rgba(0,0,0,0.08));
        }

        .asb-wrapper.is-focused .asb-bar {
          border-color: var(--brand-red, #f7374f);
          box-shadow: 0 0 0 3px var(--brand-tint-medium, rgba(247, 55, 79, 0.15)), var(--shadow-md, 0 4px 16px rgba(0,0,0,0.1));
        }

        .asb-btn-trigger {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          border: none;
          background: transparent;
          color: var(--brand-red, #f7374f);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          cursor: pointer;
          outline: none;
          transition: transform 480ms cubic-bezier(0.22, 1, 0.36, 1), color 200ms ease, background-color 200ms ease;
        }

        .asb-btn-trigger:hover {
          background: var(--brand-tint-medium, rgba(247, 55, 79, 0.09));
        }

        .asb-wrapper.is-expanded .asb-btn-trigger {
          transform: rotate(90deg) scale(1.05);
          color: var(--brand-red, #f7374f);
        }

        .asb-input-container {
          flex: 1;
          display: flex;
          align-items: center;
          margin-left: 6px;
          opacity: 0;
          transform: translateX(-8px);
          transition: opacity 250ms ease 100ms, transform 300ms cubic-bezier(0.22, 1, 0.36, 1) 100ms;
          pointer-events: none;
          min-width: 0;
        }

        .asb-wrapper.is-expanded .asb-input-container {
          opacity: 1;
          transform: translateX(0);
          pointer-events: auto;
        }

        .asb-input,
        .asb-input:focus,
        .asb-input:hover,
        .asb-wrapper input.asb-input {
          border: 0 !important;
          border-style: none !important;
          outline: none !important;
          box-shadow: none !important;
          background: transparent !important;
          padding: 0 !important;
          margin: 0 !important;
          border-radius: 0 !important;
          color: var(--text-primary, #1c1c1c);
          font-size: 0.88rem;
          font-weight: 500;
          font-family: inherit;
        }

        .asb-input::-webkit-search-cancel-button,
        .asb-input::-webkit-search-decoration {
          -webkit-appearance: none;
          appearance: none;
        }

        .asb-input::placeholder {
          color: var(--text-muted, #9e9e9e);
          font-weight: 400;
        }

        .asb-btn-clear {
          width: 24px;
          height: 24px;
          border-radius: 50%;
          border: none;
          background: var(--bg-surface, #f8f9fa);
          color: var(--text-muted, #9e9e9e);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          cursor: pointer;
          outline: none;
          margin-left: 6px;
          opacity: 0;
          transform: scale(0.7);
          transition: opacity 200ms ease, transform 200ms ease, background-color 200ms ease, color 200ms ease;
        }

        .asb-btn-clear.is-visible {
          opacity: 1;
          transform: scale(1);
        }

        .asb-btn-clear:hover {
          background: var(--brand-tint-medium, rgba(247, 55, 79, 0.12));
          color: var(--brand-red, #f7374f);
          transform: scale(1.1) rotate(90deg);
        }

        /* ── Theme Overrides (Dark theme support) ── */
        [data-theme="dark"] .asb-bar {
          background: var(--bg-card, #101014);
          border-color: var(--border-medium, #222228);
        }
        [data-theme="dark"] .asb-btn-clear {
          background: var(--bg-surface, #18181f);
        }
      `}</style>

      {/* Main Compact Animated Search Bar */}
      <div className="asb-bar" onClick={handleExpand}>
        <button
          type="button"
          className="asb-btn-trigger"
          aria-label={isExpanded ? 'Search active' : 'Open search'}
          onClick={(e) => {
            if (isExpanded) {
              e.stopPropagation();
              inputRef.current?.focus();
            }
          }}
        >
          <Search size={18} />
        </button>

        <div className="asb-input-container">
          <input
            ref={inputRef}
            type="search"
            className="asb-input"
            placeholder={placeholder}
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            aria-label="Search input"
          />

          <button
            type="button"
            className={`asb-btn-clear ${query ? 'is-visible' : ''}`}
            onClick={handleClear}
            aria-label="Clear search text"
            tabIndex={query ? 0 : -1}
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

export default AnimatedSearchBar;
