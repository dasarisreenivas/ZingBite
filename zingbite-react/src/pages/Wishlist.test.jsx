import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter } from 'react-router-dom';
import { afterEach, describe, expect, test, vi } from 'vitest';
import Wishlist from './Wishlist';
import { WishlistContext } from '../context/WishlistContext';
import { CartContext } from '../context/CartContext';

afterEach(cleanup);

const mockDishes = [
  {
    menuId: 101,
    name: 'Paneer Butter Masala',
    price: 240,
    isVeg: true,
    isAvailable: true,
    restaurantName: 'Spice Garden',
    imagePath: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c'
  },
  {
    menuId: 102,
    name: 'Chicken Biryani',
    price: 320,
    isVeg: false,
    isAvailable: true,
    restaurantName: 'Grand Biryani Palace',
    imagePath: 'https://images.unsplash.com/photo-1563379926898-05f4575a45d8'
  }
];

const mockRestaurants = [
  {
    restaurantId: 42,
    restaurantName: 'Spice Garden',
    cusineType: 'South Indian · North Indian',
    rating: 4.8,
    reviewCount: 320,
    deliveryTime: 25,
    distance: '2.4 km',
    priceRange: '₹₹',
    isOpen: true
  }
];

const renderWishlistWithContext = (wishlistValue = {}) => {
  const defaultWishlist = {
    wishlist: mockDishes,
    favoriteRestaurants: mockRestaurants,
    wishlistIds: new Set([101, 102]),
    restaurantWishlistIds: new Set([42]),
    toggleWishlist: vi.fn(),
    toggleRestaurantWishlist: vi.fn(),
    loading: false,
    wishlistError: null,
    fetchWishlist: vi.fn(),
    ...wishlistValue
  };

  const defaultCart = {
    cart: { items: [] },
    addToCart: vi.fn(),
    updateQuantity: vi.fn(),
    conflictPopup: null,
    clearAndAdd: vi.fn(),
    setConflictPopup: vi.fn()
  };

  return render(
    <BrowserRouter>
      <WishlistContext.Provider value={defaultWishlist}>
        <CartContext.Provider value={defaultCart}>
          <Wishlist />
        </CartContext.Provider>
      </WishlistContext.Provider>
    </BrowserRouter>
  );
};

describe('Wishlist Page with Dishes and Restaurants Sections', () => {
  test('renders both Favorite Dishes and Favorite Restaurants sections', () => {
    renderWishlistWithContext();

    // Headers & Tabs
    expect(screen.getByRole('heading', { name: /your wishlist/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /all saves/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /favorite dishes/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /favorite restaurants/i })).toBeInTheDocument();

    // Section Titles
    expect(screen.getByRole('heading', { name: /favorite dishes/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /favorite restaurants/i })).toBeInTheDocument();

    // Dishes Rendered
    expect(screen.getByText('Paneer Butter Masala')).toBeInTheDocument();
    expect(screen.getByText('Chicken Biryani')).toBeInTheDocument();

    // Restaurant Rendered
    expect(screen.getByRole('heading', { name: /spice garden/i })).toBeInTheDocument();
  });

  test('switches tabs to show only dishes or only restaurants', async () => {
    const user = userEvent.setup();
    renderWishlistWithContext();

    const dishesTab = screen.getByRole('button', { name: /favorite dishes/i });
    await user.click(dishesTab);

    // Dishes visible, Restaurants hidden
    expect(screen.getByRole('heading', { name: /favorite dishes/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /favorite restaurants/i })).not.toBeInTheDocument();

    const restaurantsTab = screen.getByRole('button', { name: /favorite restaurants/i });
    await user.click(restaurantsTab);

    // Restaurants visible, Dishes hidden
    expect(screen.getByRole('heading', { name: /favorite restaurants/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /favorite dishes/i })).not.toBeInTheDocument();
  });

  test('filters dishes when selecting filter chips', async () => {
    const user = userEvent.setup();
    renderWishlistWithContext();

    const vegFilter = screen.getByRole('button', { name: /^veg/i });
    await user.click(vegFilter);

    expect(screen.getByText('Paneer Butter Masala')).toBeInTheDocument();
    expect(screen.queryByText('Chicken Biryani')).not.toBeInTheDocument();
  });
});
