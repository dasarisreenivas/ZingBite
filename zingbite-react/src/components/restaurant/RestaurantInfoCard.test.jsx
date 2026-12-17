import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import RestaurantInfoCard, { DEFAULT_RESTAURANT_IMAGE } from './RestaurantInfoCard';
import { ThemeContext } from '../../context/ThemeContext';

describe('RestaurantInfoCard Component', () => {
  it('renders default image when restaurant has no image', () => {
    render(<RestaurantInfoCard restaurant={{ restaurantName: 'Spice Hub', imagePath: null }} />);

    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', DEFAULT_RESTAURANT_IMAGE);
  });

  it('renders default image when restaurant object is empty', () => {
    render(<RestaurantInfoCard restaurant={{}} />);

    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', DEFAULT_RESTAURANT_IMAGE);
  });

  it('falls back to default image when restaurant image fails to load', () => {
    render(
      <RestaurantInfoCard
        restaurant={{
          restaurantName: 'Spice Hub',
          imagePath: 'https://broken-domain.com/non-existent.jpg'
        }}
      />
    );

    const img = screen.getByRole('img');
    // Initially has custom path
    expect(img).toHaveAttribute('src', 'https://broken-domain.com/non-existent.jpg');

    // Trigger error event
    fireEvent.error(img);

    // Should now fall back to default image
    expect(img).toHaveAttribute('src', DEFAULT_RESTAURANT_IMAGE);
  });

  it('applies dark mode class when ThemeContext provides darkMode', () => {
    render(
      <ThemeContext.Provider value={{ darkMode: true, toggleTheme: vi.fn() }}>
        <RestaurantInfoCard restaurant={{ restaurantName: 'Night Diner' }} />
      </ThemeContext.Provider>
    );

    const main = screen.getByRole('main');
    expect(main).toHaveClass('is-dark');
  });

  it('renders custom restaurant props dynamically from database', () => {
    const customRestaurant = {
      restaurantName: 'Biryani Palace',
      address: '78 MG Road, Anantapur, 515001',
      cuisine: 'Hyderabadi',
      deliveryTime: '20 mins',
      rating: 4.8,
      imagePath: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5'
    };

    render(<RestaurantInfoCard restaurant={customRestaurant} isOpen={false} />);

    expect(screen.getByText('Biryani Palace')).toBeInTheDocument();
    expect(screen.getByText('78 MG Road, Anantapur, 515001')).toBeInTheDocument();
    expect(screen.getByText('Hyderabadi')).toBeInTheDocument();
    expect(screen.getByText('20 mins')).toBeInTheDocument();
    expect(screen.getByText('4.8 rating')).toBeInTheDocument();
    expect(screen.getByText('Closed')).toBeInTheDocument();

    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5');
  });

  it('handles button interactions and callbacks', () => {
    const handleToggleOpen = vi.fn();
    const handleRefresh = vi.fn();
    const handleLogout = vi.fn();

    render(
      <RestaurantInfoCard
        isOpen={true}
        onToggleOpen={handleToggleOpen}
        onRefresh={handleRefresh}
        onLogout={handleLogout}
      />
    );

    // Click Open button
    const openBtn = screen.getByRole('button', { name: /restaurant status: open/i });
    fireEvent.click(openBtn);
    expect(handleToggleOpen).toHaveBeenCalledTimes(1);

    // Click Refresh button
    const refreshBtn = screen.getByRole('button', { name: /refresh/i });
    fireEvent.click(refreshBtn);
    expect(handleRefresh).toHaveBeenCalledTimes(1);

    // Click Exit button
    const exitBtn = screen.getByRole('button', { name: /exit/i });
    fireEvent.click(exitBtn);
    expect(handleLogout).toHaveBeenCalledTimes(1);
  });
});
