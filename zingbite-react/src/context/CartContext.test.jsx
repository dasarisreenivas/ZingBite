import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import { AuthContext } from './AuthContext';
import { CartProvider, useCart } from './CartContext';

vi.mock('axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    defaults: {},
    interceptors: {
      request: { use: vi.fn() },
      response: { use: vi.fn() }
    }
  }
}));

const COUPON_STORAGE_KEY = 'zingbite_cart_coupon';

const filledCart = {
  items: [{ itemId: 1, quantity: 2, price: 200 }],
  subtotal: 400,
  shipping: 40,
  tax: 20,
  total: 460,
  itemCount: 2
};

const createDeferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
};

const CartProbe = () => {
  const { coupon, cart, loading, applyCoupon, removeCoupon } = useCart();

  return (
    <div>
      <span data-testid="coupon">{coupon?.code || 'none'}</span>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="discount">{cart.discount}</span>
      <span data-testid="total">{cart.total}</span>
      <button type="button" onClick={() => applyCoupon('FREEDEL')}>Apply FREEDEL</button>
      <button type="button" onClick={removeCoupon}>Remove coupon</button>
    </div>
  );
};

const renderCartProvider = () => render(
  <AuthContext.Provider value={{ user: { userID: 7, role: 'customer' }, loading: false }}>
    <CartProvider>
      <CartProbe />
    </CartProvider>
  </AuthContext.Provider>
);

describe('CartProvider coupon persistence', () => {
  let consoleErrorSpy;

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    consoleErrorSpy.mockRestore();
  });

  test('keeps a stored coupon through the initial cart refresh and recalculates totals', async () => {
    const cartRequest = createDeferred();
    window.localStorage.setItem(COUPON_STORAGE_KEY, JSON.stringify({ code: 'ZING50' }));
    axios.get.mockReturnValueOnce(cartRequest.promise);

    renderCartProvider();

    expect(screen.getByTestId('coupon')).toHaveTextContent('ZING50');

    await act(async () => {
      cartRequest.resolve({ data: filledCart });
      await cartRequest.promise;
    });

    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'));
    expect(screen.getByTestId('coupon')).toHaveTextContent('ZING50');
    expect(screen.getByTestId('discount')).toHaveTextContent('150');
    expect(screen.getByTestId('total')).toHaveTextContent('310');
    expect(window.localStorage.getItem(COUPON_STORAGE_KEY)).toBe(JSON.stringify({ code: 'ZING50' }));
  });

  test('persists an applied coupon and clears it when removed', async () => {
    axios.get.mockResolvedValueOnce({ data: filledCart });

    renderCartProvider();

    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'));
    fireEvent.click(screen.getByRole('button', { name: 'Apply FREEDEL' }));

    await waitFor(() => {
      expect(window.localStorage.getItem(COUPON_STORAGE_KEY)).toBe(JSON.stringify({ code: 'FREEDEL' }));
    });
    expect(screen.getByTestId('discount')).toHaveTextContent('40');
    expect(screen.getByTestId('total')).toHaveTextContent('420');

    fireEvent.click(screen.getByRole('button', { name: 'Remove coupon' }));

    await waitFor(() => {
      expect(window.localStorage.getItem(COUPON_STORAGE_KEY)).toBeNull();
    });
  });
});
