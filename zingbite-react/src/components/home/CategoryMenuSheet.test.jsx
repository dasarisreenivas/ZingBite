import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { CategoryCartOverlays, CategoryMenuSheet } from './CategoryMenuSheet';
import { filterCategoryMenuItems } from './MegaFilterDropdown';

const fallbackImage = '/fallback.jpg';

const buildProps = (overrides = {}) => ({
  categorySheet: { open: true, category: 'Biryani' },
  categoryMenuItems: [],
  categoryMenuLoading: false,
  categoryMenuError: '',
  fallbackImage,
  closeCategoryMenu: vi.fn(),
  handleCategoryAddClick: vi.fn(),
  handleCategoryWishlistClick: vi.fn(),
  handleCategoryViewDetails: vi.fn(),
  ...overrides
});

afterEach(() => {
  cleanup();
});

describe('CategoryMenuSheet', () => {
  test('does not render when closed', () => {
    render(<CategoryMenuSheet {...buildProps({ categorySheet: { open: false, category: 'Biryani' } })} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('renders loading and dialog accessibility state', () => {
    render(<CategoryMenuSheet {...buildProps({ categoryMenuLoading: true })} />);

    const dialog = screen.getByRole('dialog', { name: 'Biryani' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Loading dishes...')).toBeInTheDocument();
  });

  test('adds an available item from the sheet', () => {
    const item = {
      menuId: 11,
      menuName: 'Chicken Biryani',
      description: 'Hyderabadi style',
      price: 249,
      restaurant: { restaurantId: 7, restaurantName: 'Biryani House', isOpen: true },
      isAvailable: true
    };
    const handleCategoryAddClick = vi.fn();

    render(
      <CategoryMenuSheet
        {...buildProps({
          categoryMenuItems: [item],
          handleCategoryAddClick
        })}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Biryani House, Chicken Biryani/ }));

    expect(screen.getByText('Chicken Biryani')).toBeInTheDocument();
    expect(screen.getByText('Biryani House')).toBeInTheDocument();
    expect(screen.getByText('NON-VEG')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Add to Wishlist' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'View Details' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Order Again' }));

    expect(handleCategoryAddClick).toHaveBeenCalledWith(item);
  });

  test('keeps wishlist and details actions on category cards', () => {
    const item = {
      menuId: 12,
      menuName: 'Paneer Roll',
      price: 149,
      restaurant: { restaurantId: 8, restaurantName: 'Roll Point', isOpen: true },
      isAvailable: true
    };
    const handleCategoryWishlistClick = vi.fn();
    const handleCategoryViewDetails = vi.fn();

    render(
      <CategoryMenuSheet
        {...buildProps({
          categoryMenuItems: [item],
          handleCategoryWishlistClick,
          handleCategoryViewDetails
        })}
      />
    );

    const card = screen.getByRole('button', { name: /Roll Point, Paneer Roll/ });
    expect(screen.getByText('VEG')).toBeInTheDocument();
    fireEvent.click(card);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add to Wishlist' }));
    fireEvent.click(card);
    fireEvent.click(screen.getByRole('menuitem', { name: 'View Details' }));

    expect(handleCategoryWishlistClick).toHaveBeenCalledWith(item);
    expect(handleCategoryViewDetails).toHaveBeenCalledWith(item);
  });

  test('applies mega filters only after confirmation and preserves them when reopened', () => {
    const items = [
      {
        menuId: 1,
        menuName: 'Paneer Wrap',
        price: 180,
        deliveryTime: 20,
        rating: 4.7,
        restaurant: { restaurantName: 'Green Bowl' }
      },
      {
        menuId: 2,
        menuName: 'Chicken Wrap',
        price: 320,
        deliveryTime: 35,
        rating: 4.2,
        restaurant: { restaurantName: 'Grill House' }
      }
    ];

    render(<CategoryMenuSheet {...buildProps({ categoryMenuItems: items })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Veg' }));
    expect(screen.getByText('Chicken Wrap')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Apply Filters (1)' }));
    expect(screen.queryByText('Chicken Wrap')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.getByRole('radio', { name: 'Veg' })).toBeChecked();
  });

  test('combines rating, cost and additional filters with stable sorting', () => {
    const quickOffer = {
      menuId: 1,
      menuName: 'Paneer Wrap',
      price: 180,
      rating: 4.7,
      deliveryTime: 20,
      discount: 10,
      popularity: 80
    };
    const premiumOffer = {
      menuId: 2,
      menuName: 'Veg Platter',
      price: 520,
      rating: 4.9,
      deliveryTime: 25,
      discount: 15,
      recommendedRank: 2
    };
    const slowerDish = {
      menuId: 3,
      menuName: 'Paneer Curry',
      price: 300,
      rating: 4.8,
      deliveryTime: 40,
      discount: 12
    };

    expect(filterCategoryMenuItems([quickOffer, premiumOffer, slowerDish], {
      type: 'veg',
      rating: 'high-low',
      cost: 'low-high',
      additional: ['fast-delivery', 'offers', 'best-seller']
    })).toEqual([premiumOffer, quickOffer]);
  });
});

describe('CategoryCartOverlays', () => {
  test('renders cart error and resolves conflict action', () => {
    const setConflictPopup = vi.fn();
    const clearAndAdd = vi.fn();

    render(
      <CategoryCartOverlays
        cartError="Cart update failed"
        conflictPopup={{ itemId: 21, quantity: 2 }}
        setConflictPopup={setConflictPopup}
        clearAndAdd={clearAndAdd}
      />
    );

    expect(screen.getByRole('status')).toHaveTextContent('Cart update failed');
    expect(screen.getByRole('dialog', { name: 'Start a new cart?' })).toHaveAttribute('aria-modal', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start fresh' }));

    expect(setConflictPopup).toHaveBeenCalledWith(null);
    expect(clearAndAdd).toHaveBeenCalledWith(21, 2);
  });
});
