import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import SortDropdown, { sortMenuItems } from './SortDropdown';
import { MENU_SORT_OPTIONS, RESTAURANT_SORT_OPTIONS } from '../constants/sortOptions';

afterEach(cleanup);

const items = Object.freeze([
  { id: 'a', recommendedRank: 2, popularity: 4, rating: 4.2, price: 300, deliveryTime: '35 mins', distance: 3, createdAt: '2026-07-01', orderCount: 10, discount: 5 },
  { id: 'b', recommendedRank: 1, popularity: 9, price: 100, distanceKm: 1, createdAt: '2026-07-28', orderCount: 100, discount: 30, restaurant: { rating: 4.9, deliveryTime: '20 mins' } },
  { id: 'c', recommendedRank: null, popularity: 'unknown', rating: null, price: 'invalid', deliveryTime: '', distance: undefined, createdAt: 'not-a-date', orderCount: null, discount: NaN },
  { id: 'd', recommendedRank: 1, popularity: 9, rating: 4.9, price: 100, deliveryTime: 20, distance: 1, createdAt: '2026-07-28', orderCount: 100, discount: 30 }
]);

describe('sortMenuItems', () => {
  test.each([
    ['recommended', ['b', 'd', 'a', 'c']],
    ['popular', ['b', 'd', 'a', 'c']],
    ['rating', ['b', 'd', 'a', 'c']],
    ['price-low', ['b', 'd', 'a', 'c']],
    ['price-high', ['a', 'b', 'd', 'c']],
    ['delivery', ['b', 'd', 'a', 'c']],
    ['distance', ['b', 'd', 'a', 'c']],
    ['newest', ['b', 'd', 'a', 'c']],
    ['orders', ['b', 'd', 'a', 'c']],
    ['offers', ['b', 'd', 'a', 'c']]
  ])('sorts %s stably and puts invalid values last', (sortOption, expectedIds) => {
    const result = sortMenuItems(items, sortOption);

    expect(result.map(item => item.id)).toEqual(expectedIds);
    expect(items.map(item => item.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(result).not.toBe(items);
  });
});

const ControlledDropdown = () => {
  const [value, setValue] = useState('recommended');
  return <SortDropdown value={value} onChange={setValue} />;
};

describe('SortDropdown', () => {
  test('selects an option immediately and closes with the premium panel intact', async () => {
    const user = userEvent.setup();
    render(<ControlledDropdown />);

    const trigger = screen.getByRole('button', { name: /Sort by: Recommended/i });
    await user.click(trigger);
    expect(screen.getByText('Sort options')).toBeInTheDocument();
    expect(screen.getByRole('listbox', { name: 'Sort items' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Recommended/ })).toHaveAttribute('aria-selected', 'true');

    await user.click(screen.getByRole('option', { name: /Most Popular/ }));

    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(trigger).toHaveTextContent('Sort by:Most Popular');
    expect(trigger).toHaveFocus();
  });

  test('supports arrow, Home, End, Enter and Escape with focus restoration', async () => {
    const user = userEvent.setup();
    render(<ControlledDropdown />);
    const trigger = screen.getByRole('button', { name: /Sort by: Recommended/i });

    trigger.focus();
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.getByRole('option', { name: /Recommended/ })).toHaveFocus());
    await user.keyboard('{End}{Enter}');
    expect(trigger).toHaveTextContent('Best Offers');

    await user.keyboard('{Home}');
    await waitFor(() => expect(screen.getByRole('option', { name: /Recommended/ })).toHaveFocus());
    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  test('closes when clicking outside and does not reapply the current option', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<><SortDropdown value="recommended" onChange={onChange} /><button type="button">Outside</button></>);
    const trigger = screen.getByRole('button', { name: /Sort by: Recommended/i });

    await user.click(trigger);
    await user.click(screen.getByRole('option', { name: /Recommended/ }));
    expect(onChange).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());

    await user.click(trigger);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }));
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  });

  test('renders only the option list supplied by the page', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SortDropdown
        value="default"
        onChange={onChange}
        options={RESTAURANT_SORT_OPTIONS}
        ariaLabel="Sort restaurants"
      />
    );

    await user.click(screen.getByRole('button', { name: /Sort by: Recommended/i }));

    const listbox = screen.getByRole('listbox', { name: 'Sort restaurants' });
    expect(listbox).toBeInTheDocument();
    expect(listbox.closest('.sort-dropdown__menu').parentElement).toBe(document.body);
    expect(screen.getAllByRole('option')).toHaveLength(3);
    expect(screen.queryByRole('option', { name: /Price/ })).not.toBeInTheDocument();

    await waitFor(() => expect(screen.getByRole('option', { name: /Recommended/ })).toHaveFocus());
    await user.keyboard('{End}{Enter}');
    expect(onChange).toHaveBeenCalledWith('time');
  });

  test('keeps a disabled dropdown closed', async () => {
    const user = userEvent.setup();
    render(<SortDropdown value="recommended" onChange={vi.fn()} disabled />);

    const trigger = screen.getByRole('button', { name: /Sort by: Recommended/i });
    await user.click(trigger);

    expect(trigger).toBeDisabled();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  test('keeps restaurant-level choices out of menu-item sorting', () => {
    expect(MENU_SORT_OPTIONS.map(option => option.label)).toEqual([
      'Recommended',
      'Most Popular',
      'Price: Low to High',
      'Price: High to Low',
      'Newest Items',
      'Most Ordered',
      'Best Offers'
    ]);
  });
});
