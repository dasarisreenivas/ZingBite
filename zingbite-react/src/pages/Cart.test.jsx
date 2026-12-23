import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import Cart from './Cart';
import axios from 'axios';

vi.mock('../context/CartContext', () => ({ useCart: vi.fn() }));
vi.mock('../hooks/useSSE', () => ({ default: vi.fn() }));
vi.mock('axios', () => ({
  default: {
    defaults: {},
    interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
    get: vi.fn(async () => ({ data: {} })),
    post: vi.fn(async () => ({ data: {} }))
  }
}));

const dish = { itemId: 17, itemName: 'Burger', price: 150, quantity: 1 };
const bill = { items: [dish], subtotal: 150, shipping: 70, surgeFee: 30,
  surgeMultiplier: 1.75, tax: 7.5, total: 227.5 };
const show = (props = {}) => {
  const context = { cart: bill, updateQuantity: vi.fn(), removeFromCart: vi.fn(),
    clearCart: vi.fn(), applyCoupon: vi.fn(), removeCoupon: vi.fn(), ...props };
  useCart.mockReturnValue(context);
  render(
    <MemoryRouter initialEntries={['/cart']}>
      <AuthContext.Provider value={{ user: { userID: 1 } }}>
        <Routes>
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<p>Checkout destination</p>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  );
  return context;
};

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

test('requests same-restaurant suggestions, skips duplicates and uses the existing add action', async () => {
  const side = { menuId: 21, menuName: 'Fries', price: 60, restaurant: { restaurantId: 4 } };
  axios.get.mockImplementation(async url => ({ data: url === '/api/recommendations' ? [
    side, side, { ...side, menuId: 17 }, { ...side, menuId: 22, isAvailable: false },
    { ...side, menuId: 23, restaurant: { restaurantId: 5 } }
  ] : [] }));
  const addToCart = vi.fn().mockResolvedValue(true);
  show({ cart: { ...bill, restaurantId: 4 }, addToCart });
  const button = await screen.findByRole('button', { name: 'Add Fries to cart' });
  expect(axios.get).toHaveBeenCalledWith('/api/recommendations', expect.objectContaining({
    params: { restaurantId: 4, cartItems: '17' }, timeout: 8000
  }));
  fireEvent.click(button);
  await waitFor(() => expect(button).toBeEnabled());
  expect(addToCart).toHaveBeenCalledWith(21, 1);
});

test('retries a failed recommendation request and hides an empty result', async () => {
  let tries = 0;
  axios.get.mockImplementation(async url => {
    if (url === '/api/recommendations' && !tries++) throw new Error('timeout');
    return { data: [] };
  });
  show({ cart: { ...bill, items: [{ ...dish, restaurantId: 4 }] } });
  fireEvent.click(await screen.findByText('Retry suggestions'));
  await waitFor(() => expect(screen.queryByLabelText('Recommended dishes')).toBeNull());
  expect(tries).toBe(2);
  expect(screen.getByText('Checkout summary')).toBeVisible();
});

test('shows a useful empty state', () => {
  show({ cart: { items: [] } });
  expect(screen.getByRole('heading', { name: 'Your cart is empty' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Browse restaurants' })).toHaveAttribute('href', '/');
});

test('sends quantity changes and confirms removal separately from clearing', () => {
  const { updateQuantity, removeFromCart, clearCart } = show();
  fireEvent.click(screen.getByLabelText('Increase quantity for Burger'));
  expect(updateQuantity).toHaveBeenCalledWith(17, 2);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  fireEvent.click(screen.getByLabelText('Remove Burger'));
  fireEvent.click(screen.getByText('Clear cart'));
  expect(removeFromCart).not.toHaveBeenCalled();
  expect(clearCart).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByLabelText('Remove Burger'));
  expect(removeFromCart).toHaveBeenCalledWith(17);
  expect(clearCart).not.toHaveBeenCalled();
});

test('shows validation, pending and rejected promotions and passes the existing code', async () => {
  const { applyCoupon } = show();
  fireEvent.click(screen.getByText('Apply'));
  expect(screen.getByRole('alert')).toHaveTextContent('Enter a promo code');
  applyCoupon.mockResolvedValue({ success: false, message: 'Coupon unavailable' });
  fireEvent.click(screen.getByText('ZING50'));
  expect(screen.getByText('Applying...')).toBeDisabled();
  expect(await screen.findByRole('alert')).toHaveTextContent('Coupon unavailable');
  expect(applyCoupon).toHaveBeenCalledWith('ZING50');
  fireEvent.change(screen.getByLabelText('Promo code'), { target: { value: ' FREEDEL ' } });
  fireEvent.click(screen.getByText('Apply'));
  await waitFor(() => expect(applyCoupon).toHaveBeenCalledWith('FREEDEL'));
});

test('separates delivery and surge and keeps checkout total intact when splitting', () => {
  show();
  expect(screen.getByText('\u20b940.00')).toBeVisible();
  expect(screen.getByText('\u20b930.00')).toBeVisible();
  fireEvent.click(screen.getByText('Calculate shares'));
  expect(screen.getByText('\u20b9113.75')).toBeVisible();
  fireEvent.click(screen.getByLabelText('Increase people splitting the bill'));
  expect(screen.getByText('\u20b975.83')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /Checkout.*227.50/ }));
  expect(screen.getByText('Checkout destination')).toBeVisible();
});

test('preserves stock approval gating', () => {
  show({ cart: { ...bill, items: [{ ...dish, stock: 0 }] } });
  expect(screen.getByRole('button', { name: /Pending Approval/ })).toBeDisabled();
});

test('uses the supplied discount and can remove a coupon', () => {
  const { removeCoupon } = show({ coupon: { code: 'ZING50' }, cart: { ...bill, discount: 75, total: 152.5 } });
  expect(screen.getByText('-\u20b975.00')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
  expect(removeCoupon).toHaveBeenCalled();
});
