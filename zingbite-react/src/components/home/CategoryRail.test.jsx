import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { CategoryRail } from './CategoryRail';

import { FOOD_CATEGORIES as categories } from '../../constants/foodCategories';

describe('CategoryRail', () => {
  test('renders category buttons and marks the active category', () => {
    const { container } = render(
      <CategoryRail
        title="Browse by craving"
        categories={categories}
        activeCategory="Burger"
        railRef={createRef()}
        onScroll={vi.fn()}
        onOpenCategory={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { name: 'Browse by craving' })).toBeInTheDocument();
    expect(screen.getByText('Biryani')).toBeInTheDocument();
    expect(screen.getByText('Burger').closest('button')).toHaveClass('active');
    expect(container.querySelectorAll('.category-dish')).toHaveLength(categories.length);
    expect(container.querySelector('.category-ingredient')).toBeNull();
  });

  test('pins on an upward swipe at the top and restores navigation on the first reverse pixel', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('scrollY', 300);
    const root = document.documentElement;
    Object.defineProperty(root, 'scrollHeight', { configurable: true, value: window.innerHeight + 1000 });
    try {
      const { container } = render(<CategoryRail categories={categories} railRef={createRef()} />);
      const rail = container.querySelector('.category-rail');
      const scroll = (y) => {
        vi.stubGlobal('scrollY', y);
        fireEvent.scroll(window);
      };
      rail.style.top = '-46px';
      vi.spyOn(rail, 'getBoundingClientRect').mockReturnValue({ top: 120 });
      scroll(350);
      expect(rail).not.toHaveClass('is-pinned');
      rail.getBoundingClientRect.mockReturnValue({ top: -46 });
      scroll(500);
      expect(rail).toHaveClass('is-pinned');
      scroll(499);
      expect(rail).not.toHaveClass('is-pinned');
      expect(rail).toHaveClass('is-covered');
      scroll(500);
      expect(rail).toHaveClass('is-pinned');
      rail.getBoundingClientRect.mockReturnValue({ top: 80 });
      scroll(300);
      expect(rail).not.toHaveClass('is-covered');
    } finally {
      delete root.scrollHeight;
      vi.unstubAllGlobals();
    }
  });

  test('calls rail and category handlers', () => {
    const onScroll = vi.fn();
    const onOpenCategory = vi.fn();

    render(
      <CategoryRail
        categories={categories}
        activeCategory=""
        railRef={createRef()}
        onScroll={onScroll}
        onOpenCategory={onOpenCategory}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Scroll food categories left' }));
    fireEvent.click(screen.getByRole('button', { name: 'Scroll food categories right' }));
    fireEvent.click(screen.getByText('Biryani').closest('button'));

    expect(onScroll).toHaveBeenNthCalledWith(1, 'left');
    expect(onScroll).toHaveBeenNthCalledWith(2, 'right');
    expect(onOpenCategory).toHaveBeenCalledWith('Biryani');
  });
});
