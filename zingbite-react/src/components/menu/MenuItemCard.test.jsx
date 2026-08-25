import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MenuItemCard from './MenuItemCard';

const mockDish = {
  menuId: 101,
  menuName: 'Falooda',
  price: 100,
  description: 'Royal dessert drink with rose syrup, vermicelli, and ice cream.',
  isAvailable: true,
  rating: 4.8,
  type: 'Drink',
  serves: '1 Glass',
  deliveryTime: 10,
  spiceLevel: 'Mild',
  imagePath: 'https://images.unsplash.com/falooda.jpg'
};

const mockNonVegDish = {
  menuId: 102,
  menuName: 'Chicken Biryani',
  price: 250,
  description: 'Aromatic basmati rice cooked with tender chicken and spices.',
  isAvailable: true,
  rating: 4.9,
  type: 'Main Course',
  serves: '1 Person',
  deliveryTime: 25,
  spiceLevel: 'Medium'
};

const mockComboDish = {
  menuId: 103,
  menuName: 'Family Feast Combo',
  price: 699,
  description: 'Includes 2 Biryanis, 2 Drinks, and 2 Desserts.',
  itemType: 'COMBO',
  isAvailable: true,
  rating: 4.7
};

describe('MenuItemCard', () => {
  it('renders dish details including title, price, veg badge, rating, and 4 metadata columns', () => {
    const { container } = render(
      <MenuItemCard
        item={mockDish}
        quantity={0}
        index={0}
      />
    );

    expect(screen.getByText('Falooda')).toBeInTheDocument();
    expect(container.querySelector('.price-value')?.textContent).toBe('100');
    expect(screen.getByText('VEG')).toBeInTheDocument();
    expect(screen.getByText('4.8')).toBeInTheDocument();
    expect(screen.getByText('Drink')).toBeInTheDocument();
    expect(screen.getByText('1 Glass')).toBeInTheDocument();
    expect(screen.getByText('10 mins')).toBeInTheDocument();
    expect(screen.getByText('Mild')).toBeInTheDocument();
    expect(screen.getByText(/Royal dessert drink/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /\+ ADD/i })).toBeInTheDocument();
  });

  it('renders NON-VEG badge for non-vegetarian dishes', () => {
    render(
      <MenuItemCard
        item={mockNonVegDish}
        quantity={0}
      />
    );

    expect(screen.getByText('Chicken Biryani')).toBeInTheDocument();
    expect(screen.getByText('NON-VEG')).toBeInTheDocument();
  });

  it('renders combo bundle tag and metadata for combo items', () => {
    render(
      <MenuItemCard
        item={mockComboDish}
        quantity={0}
      />
    );

    expect(screen.getByText('Family Feast Combo')).toBeInTheDocument();
    expect(screen.getAllByText(/Combo Bundle/i).length).toBeGreaterThanOrEqual(1);
  });

  it('calls onAddToCart when clicking the ADD button', () => {
    const handleAddToCart = vi.fn();
    render(
      <MenuItemCard
        item={mockDish}
        quantity={0}
        onAddToCart={handleAddToCart}
      />
    );

    const addBtn = screen.getByRole('button', { name: /\+ ADD/i });
    fireEvent.click(addBtn);
    expect(handleAddToCart).toHaveBeenCalledWith(101);
  });

  it('renders QuantityStepper and updates quantity when quantity > 0', () => {
    const handleUpdateQuantity = vi.fn();
    render(
      <MenuItemCard
        item={mockDish}
        quantity={2}
        onUpdateQuantity={handleUpdateQuantity}
      />
    );

    expect(screen.queryByRole('button', { name: /\+ ADD/i })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Quantity for Falooda/i })).toBeInTheDocument();

    const incBtn = screen.getByRole('button', { name: /Increase Quantity for Falooda/i });
    fireEvent.click(incBtn);
    expect(handleUpdateQuantity).toHaveBeenCalledWith(101, 3);
  });

  it('calls onToggleWishlist when heart button is clicked by a customer', () => {
    const handleToggleWishlist = vi.fn();
    render(
      <MenuItemCard
        item={mockDish}
        user={{ role: 'customer' }}
        isWishlisted={false}
        onToggleWishlist={handleToggleWishlist}
      />
    );

    const heartBtn = screen.getByLabelText(/Add Falooda to wishlist/i);
    fireEvent.click(heartBtn);
    expect(handleToggleWishlist).toHaveBeenCalledWith(mockDish);
  });

  it('disables add button when dish is sold out', () => {
    const unavailableDish = { ...mockDish, isAvailable: false };
    render(
      <MenuItemCard
        item={unavailableDish}
        isAvailable={false}
      />
    );

    const btn = screen.getByRole('button', { name: /SOLD OUT/i });
    expect(btn).toBeDisabled();
  });

  it('disables add button when restaurant is closed', () => {
    render(
      <MenuItemCard
        item={mockDish}
        isRestaurantOpen={false}
      />
    );

    const btn = screen.getByRole('button', { name: /CLOSED/i });
    expect(btn).toBeDisabled();
  });

  it('applies zigzag-reverse class on odd index items and standard on even index', () => {
    const { container: evenContainer } = render(
      <MenuItemCard
        item={mockDish}
        index={0}
      />
    );
    expect(evenContainer.querySelector('.menu-dish-card')).not.toHaveClass('zigzag-reverse');

    const { container: oddContainer } = render(
      <MenuItemCard
        item={mockDish}
        index={1}
      />
    );
    expect(oddContainer.querySelector('.menu-dish-card')).toHaveClass('zigzag-reverse');
  });

  it('renders ...more link for long descriptions and toggles expansion without changing card structure', () => {
    const longDescDish = {
      ...mockDish,
      menuName: 'Butter Chicken (Murg Makhani)',
      description: 'A rich and creamy authentic Indian Mughlai delicacy prepared with succulent roasted boneless chicken, fresh vine tomatoes, churned butter, slow-ground cashew paste, and signature whole aromatic spices.'
    };
    render(<MenuItemCard item={longDescDish} quantity={0} />);

    expect(screen.getByText('Butter Chicken (Murg Makhani)')).toBeInTheDocument();

    const moreBtn = screen.getByRole('button', { name: /more/i });
    expect(moreBtn).toBeInTheDocument();

    // Click more
    fireEvent.click(moreBtn);
    expect(screen.getByRole('button', { name: /less/i })).toBeInTheDocument();
    expect(screen.getByText(/cashew paste/i)).toBeInTheDocument();

    // Click less
    const lessBtn = screen.getByRole('button', { name: /less/i });
    fireEvent.click(lessBtn);
    expect(screen.getByRole('button', { name: /more/i })).toBeInTheDocument();
  });
});
