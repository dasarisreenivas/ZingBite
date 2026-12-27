import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axios from 'axios';
import { BrowserRouter } from 'react-router-dom';
import { afterEach, describe, expect, test, vi } from 'vitest';
import RestaurantCard from './RestaurantCard';

vi.mock('axios');
vi.mocked(axios.get).mockResolvedValue({ data: [] });

afterEach(cleanup);

const mockRestaurant = {
  restaurantId: 42,
  restaurantName: 'Spice Garden',
  cusineType: 'South Indian · North Indian · Biryani',
  rating: 4.8,
  reviewCount: 320,
  deliveryTime: 25,
  minPrice: 99,
  maxPrice: 499,
  distance: '2.4 km',
  description: 'Authentic Indian flavors, freshly prepared dishes and rich aromatic spices in a warm dining experience.',
  isOpen: true,
};

describe('RestaurantCard Component', () => {
  test('calculates distance from customer coordinates instead of displaying a stale distance', () => {
    render(
      <BrowserRouter>
        <RestaurantCard
          restaurant={{ ...mockRestaurant, latitude: 13.01, longitude: 77 }}
          customerCoords={{ lat: 13, lng: 77 }}
        />
      </BrowserRouter>
    );
    expect(screen.getByText('1.1 km')).toBeInTheDocument();
  });

  test('renders restaurant name, eyebrow, cuisines, rating, and metadata dynamically', () => {
    render(
      <BrowserRouter>
        <RestaurantCard restaurant={mockRestaurant} />
      </BrowserRouter>
    );

    // Eyebrow Branding
    expect(screen.getByText('ZINGBITE')).toBeInTheDocument();
    expect(screen.getByText('FEATURED')).toBeInTheDocument();

    // Name & Cuisine
    expect(screen.getByRole('heading', { name: /spice garden/i })).toBeInTheDocument();
    expect(screen.getByText(/south indian · north indian · biryani/i)).toBeInTheDocument();

    // Rating
    expect(screen.getByText('4.8')).toBeInTheDocument();
    expect(screen.getByText('(320)')).toBeInTheDocument();

    // Metadata
    expect(screen.getByText(/25–30 min|25 mins|25 min/i)).toBeInTheDocument();
    expect(screen.getByText('₹99 – ₹499')).toBeInTheDocument();
    expect(screen.queryByText(/\d+(\.\d+)? km/i)).not.toBeInTheDocument();

    // Description
    expect(screen.getByText(/authentic indian flavors/i)).toBeInTheDocument();

    // Status & CTA
    expect(screen.getByText('Open now')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view restaurant/i })).toBeInTheDocument();
  });

  test('toggles wishlist and triggers onWishlist callback', async () => {
    const user = userEvent.setup();
    const handleWishlist = vi.fn();

    render(
      <BrowserRouter>
        <RestaurantCard
          restaurant={mockRestaurant}
          isWishlisted={false}
          onWishlist={handleWishlist}
        />
      </BrowserRouter>
    );

    const wishlistBtn = screen.getByRole('button', { name: /add spice garden to wishlist/i });
    expect(wishlistBtn).toBeInTheDocument();

    await user.click(wishlistBtn);

    expect(handleWishlist).toHaveBeenCalledTimes(1);
    expect(handleWishlist).toHaveBeenCalledWith(expect.objectContaining({ restaurantId: 42 }));
  });

  test('calls custom onViewRestaurant callback when clicking the CTA button', async () => {
    const user = userEvent.setup();
    const handleView = vi.fn();

    render(
      <BrowserRouter>
        <RestaurantCard
          restaurant={mockRestaurant}
          onViewRestaurant={handleView}
        />
      </BrowserRouter>
    );

    const ctaBtn = screen.getByRole('link', { name: /view restaurant/i });
    await user.click(ctaBtn);

    expect(handleView).toHaveBeenCalledTimes(1);
    expect(handleView).toHaveBeenCalledWith(expect.objectContaining({ restaurantId: 42 }));
  });

  test('renders closed badge and status indicator when isOpen is false', () => {
    render(
      <BrowserRouter>
        <RestaurantCard restaurant={{ ...mockRestaurant, isOpen: false }} />
      </BrowserRouter>
    );

    expect(screen.getAllByText('Closed').length).toBeGreaterThanOrEqual(1);
  });
});
