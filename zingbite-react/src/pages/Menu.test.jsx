import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import Menu from './Menu';

const mocks = vi.hoisted(() => ({
  fetchCart: vi.fn().mockResolvedValue(undefined),
  addToCart: vi.fn().mockResolvedValue(true),
  updateQuantity: vi.fn().mockResolvedValue(undefined),
  clearAndAdd: vi.fn(),
  setConflictPopup: vi.fn(),
  setCartError: vi.fn(),
  toggleWishlist: vi.fn()
}));

vi.mock('../hooks/useSSE', () => ({
  default: vi.fn()
}));

vi.mock('../hooks/useSDUI', () => ({
  useSDUI: () => ({ sduiConfig: null, loading: false, refetch: vi.fn() })
}));

vi.mock('../context/CartContext', () => ({
  useCart: () => ({
    cart: { items: [], itemCount: 0 },
    fetchCart: mocks.fetchCart,
    addToCart: mocks.addToCart,
    updateQuantity: mocks.updateQuantity,
    conflictPopup: null,
    clearAndAdd: mocks.clearAndAdd,
    setConflictPopup: mocks.setConflictPopup,
    cartError: null,
    setCartError: mocks.setCartError
  })
}));

vi.mock('../context/WishlistContext', () => ({
  useWishlist: () => ({
    wishlistIds: new Set(),
    toggleWishlist: mocks.toggleWishlist
  })
}));

vi.mock('../components/ReviewsSection', () => ({
  default: () => <div data-testid="reviews-section" />
}));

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

class MockWebSocket {
  static OPEN = 1;
  static instances = [];

  constructor(url) {
    this.url = url;
    this.readyState = MockWebSocket.OPEN;
    this.send = vi.fn();
    this.close = vi.fn();
    MockWebSocket.instances.push(this);
  }
}

const LocationProbe = () => {
  const location = useLocation();
  return <span data-testid="location">{`${location.pathname}${location.search}`}</span>;
};

describe('Menu group order checkout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    MockWebSocket.instances = [];
    globalThis.WebSocket = MockWebSocket;

    axios.get.mockImplementation((url) => {
      if (url.startsWith('/api/menu')) {
        return Promise.resolve({
          data: {
            menuList: [
              {
                menuId: 10,
                menuName: 'Paneer Wrap',
                price: 180,
                category: 'Veg',
                isAvailable: true,
                restaurant: { restaurantId: 5, restaurantName: 'Spice Hub', isOpen: true }
              }
            ]
          }
        });
      }
      if (url.startsWith('/api/orders')) {
        return Promise.resolve({ data: [] });
      }
      if (url.startsWith('/api/group-order/details')) {
        return Promise.resolve({
          data: {
            roomId: 88,
            roomCode: 'GRP88',
            restaurantId: 5,
            hostId: 7,
            participants: [{ userId: 7, username: 'Host User' }]
          }
        });
      }
      return Promise.resolve({ data: {} });
    });

    axios.post.mockImplementation((url) => {
      if (url === '/api/group-order/create') {
        return Promise.resolve({ data: { success: true, roomId: 88, roomCode: 'GRP88' } });
      }
      if (url === '/api/group-order/checkout') {
        return Promise.resolve({ data: { success: true, checkoutReady: true } });
      }
      return Promise.resolve({ data: {} });
    });
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  test('refreshes cart via fetchCart and navigates to /checkout via SPA routing', async () => {
    render(
      <MemoryRouter initialEntries={['/menu?restaurantId=5&restaurantName=Spice%20Hub']}>
        <AuthContext.Provider value={{ user: { userID: 7, username: 'Host User', role: 'customer' }, loading: false }}>
          <Routes>
            <Route path="/menu" element={<Menu />} />
            <Route path="/checkout" element={<><div data-testid="checkout-page">Checkout</div><LocationProbe /></>} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    );

    const createBtn = await screen.findByRole('button', { name: 'Create Group Order' });
    fireEvent.click(createBtn);

    const checkoutBtn = await screen.findByRole('button', { name: 'Checkout Group Order' });
    await waitFor(() => expect(MockWebSocket.instances).toHaveLength(1));

    await act(async () => {
      MockWebSocket.instances[0].onmessage?.({
        data: JSON.stringify({
          type: 'cart_update',
          items: [{ menuId: 10, itemName: 'Paneer Wrap', price: 180, quantity: 2, userName: 'Host User' }]
        })
      });
    });

    await waitFor(() => expect(checkoutBtn).toBeEnabled());

    fireEvent.click(checkoutBtn);

    await waitFor(() => expect(axios.post).toHaveBeenCalledWith('/api/group-order/checkout', { roomId: 88 }));
    await waitFor(() => expect(mocks.fetchCart).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByTestId('checkout-page')).toBeInTheDocument());
    expect(screen.getByTestId('location')).toHaveTextContent('/checkout');
  });
});
