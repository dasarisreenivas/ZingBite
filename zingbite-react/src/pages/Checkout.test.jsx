import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import Checkout from './Checkout';

const mocks = vi.hoisted(() => ({
  useCart: vi.fn(),
  showAlert: vi.fn(),
  trackEvent: vi.fn()
}));

vi.mock('../context/CartContext', () => ({
  useCart: mocks.useCart
}));

vi.mock('../context/ModalContext', () => ({
  useModal: () => ({ showAlert: mocks.showAlert })
}));

vi.mock('../utils/analytics', () => ({
  trackEvent: mocks.trackEvent
}));

vi.mock('axios', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
    defaults: {},
    interceptors: {
      request: { use: vi.fn() },
      response: { use: vi.fn() }
    }
  }
}));

const cart = {
  items: [{ itemId: 7, quantity: 2, price: 120, restaurantId: 42 }],
  subtotal: 240,
  shipping: 40,
  tax: 12,
  discount: 0,
  total: 292,
  itemCount: 2,
  surgeMultiplier: 1,
  surgeFee: 0,
  surgeReason: 'Normal'
};

const installLeafletMock = () => {
  const handlers = {};
  const map = {
    setView: vi.fn(() => map),
    on: vi.fn((eventName, handler) => {
      handlers[eventName] = handler;
      return map;
    }),
    remove: vi.fn(),
    invalidateSize: vi.fn()
  };
  const tileLayer = { addTo: vi.fn(() => tileLayer) };
  const markerHandlers = {};
  let markerLatLng = null;
  const marker = {
    addTo: vi.fn(() => marker),
    on: vi.fn((eventName, handler) => {
      markerHandlers[eventName] = handler;
      return marker;
    }),
    setLatLng: vi.fn((latLng) => {
      markerLatLng = Array.isArray(latLng)
        ? { lat: latLng[0], lng: latLng[1] }
        : latLng;
      return marker;
    }),
    getLatLng: vi.fn(() => markerLatLng)
  };

  window.L = {
    map: vi.fn(() => map),
    tileLayer: vi.fn(() => tileLayer),
    divIcon: vi.fn((options) => options),
    marker: vi.fn((latLng) => {
      markerLatLng = Array.isArray(latLng)
        ? { lat: latLng[0], lng: latLng[1] }
        : latLng;
      return marker;
    })
  };

  return { handlers, map, marker };
};

const renderCheckout = (user = {}, cartValue = cart, coupon = null, cartLoading = false) => {
  const fetchSurge = vi.fn().mockResolvedValue(undefined);
  const fetchCart = vi.fn().mockResolvedValue(undefined);
  const clearCart = vi.fn().mockResolvedValue(undefined);
  const updateUser = vi.fn();

  mocks.useCart.mockReturnValue({
    cart: cartValue,
    loading: cartLoading,
    clearCart,
    fetchSurge,
    fetchCart,
    coupon
  });

  render(
    <MemoryRouter>
      <AuthContext.Provider value={{ user, updateUser, loading: false }}>
        <Checkout />
      </AuthContext.Provider>
    </MemoryRouter>
  );

  return { fetchSurge, fetchCart, clearCart, updateUser };
};

describe('Checkout manual delivery location', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    installLeafletMock();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      json: vi.fn().mockResolvedValue({})
    }));
  });

  afterEach(() => {
    cleanup();
    delete window.L;
    vi.unstubAllGlobals();
  });

  test('uses the selected delivery address and its own coordinates', async () => {
    const email = 'fixture@example.invalid';
    localStorage.setItem('addresses_' + email, JSON.stringify([{ id: 3, address: 'Selected street', latitude: 12, longitude: 78 }]));
    localStorage.setItem('selected_addresses_' + email, '3');
    try {
      const { fetchSurge } = renderCheckout({ email, address: 'Account address', latitude: 13, longitude: 77 });
      expect(screen.getByText('Selected street')).toBeVisible();
      await waitFor(() => expect(fetchSurge).toHaveBeenCalledWith(12, 78));
    } finally {
      localStorage.removeItem('addresses_' + email);
      localStorage.removeItem('selected_addresses_' + email);
    }
  });

  test('opens manual address mode on a neutral map without auto-filling Bangalore', async () => {
    const { fetchSurge, fetchCart } = renderCheckout({ address: 'Saved address' });

    fireEvent.click(screen.getByLabelText(/enter new address/i));

    await waitFor(() => expect(window.L.map).toHaveBeenCalled());

    expect(screen.getByPlaceholderText(/enter your delivery address/i)).toHaveValue('');
    expect(window.fetch).not.toHaveBeenCalled();
    expect(window.L.marker).not.toHaveBeenCalled();
    expect(window.L.map.mock.results[0].value.setView).toHaveBeenCalledWith([20.5937, 78.9629], 5);
    expect(fetchSurge).not.toHaveBeenCalled();
    expect(fetchCart).toHaveBeenCalled();
  });

  test('centers manual map on saved user coordinates without selecting them', async () => {
    const { fetchSurge } = renderCheckout({
      address: 'Saved address',
      latitude: '13.01234',
      longitude: '77.51234'
    });

    await waitFor(() => expect(fetchSurge).toHaveBeenCalledWith(13.01234, 77.51234));
    fetchSurge.mockClear();

    fireEvent.click(screen.getByLabelText(/enter new address/i));

    await waitFor(() => expect(window.L.map).toHaveBeenCalled());

    expect(screen.getByPlaceholderText(/enter your delivery address/i)).toHaveValue('');
    expect(window.fetch).not.toHaveBeenCalled();
    expect(window.L.marker).not.toHaveBeenCalled();
    expect(window.L.map.mock.results[0].value.setView).toHaveBeenCalledWith([13.01234, 77.51234], 14);
    expect(fetchSurge).not.toHaveBeenCalled();
  });

  test('refreshes surge and cart after the user selects a manual map point', async () => {
    const leaflet = installLeafletMock();
    window.fetch.mockResolvedValueOnce({
      json: vi.fn().mockResolvedValue({
        display_name: 'Selected delivery address',
        address: { city: 'Mysuru' }
      })
    });
    const { fetchSurge, fetchCart } = renderCheckout({ address: 'Saved address' });

    fireEvent.click(screen.getByLabelText(/enter new address/i));
    await waitFor(() => expect(window.L.map).toHaveBeenCalled());

    leaflet.handlers.click({ latlng: { lat: 12.29581, lng: 76.63938 } });

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/enter your delivery address/i)).toHaveValue('Selected delivery address');
      expect(fetchSurge).toHaveBeenCalledWith(12.29581, 76.63938);
    });
    expect(fetchCart).toHaveBeenCalled();
  });

  test('requires a selected manual map point before creating an order', async () => {
    const { updateUser } = renderCheckout({
      address: 'Saved address',
      latitude: 13.01234,
      longitude: 77.51234,
      userName: 'Test User',
      phoneNumber: '9999999999'
    });

    fireEvent.click(screen.getByLabelText(/enter new address/i));
    fireEvent.change(screen.getByPlaceholderText(/enter your delivery address/i), {
      target: { value: 'Typed address' }
    });
    fireEvent.click(screen.getByLabelText(/cash on delivery/i));
    fireEvent.click(screen.getByRole('button', { name: /secure pay/i }));

    expect(mocks.showAlert).toHaveBeenCalledWith(
      'Select your delivery location on the map or use auto-detect before placing the order.',
      'warning'
    );
    expect(axios.post).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  test('uses selected manual coordinates on the order payload without mutating the customer profile', async () => {
    const leaflet = installLeafletMock();
    window.fetch.mockResolvedValueOnce({
      json: vi.fn().mockResolvedValue({
        display_name: 'Selected delivery address',
        address: { city: 'Mysuru' }
      })
    });
    axios.post.mockResolvedValueOnce({ data: { success: true, orderId: 99, amount: 292 } });
    const { updateUser } = renderCheckout({
      address: 'Saved address',
      latitude: 13.01234,
      longitude: 77.51234,
      userName: 'Test User',
      phoneNumber: '9999999999'
    });

    fireEvent.click(screen.getByLabelText(/enter new address/i));
    await waitFor(() => expect(window.L.map).toHaveBeenCalled());

    leaflet.handlers.click({ latlng: { lat: 12.29581, lng: 76.63938 } });
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/enter your delivery address/i)).toHaveValue('Selected delivery address');
    });

    fireEvent.click(screen.getByLabelText(/cash on delivery/i));
    fireEvent.click(screen.getByRole('button', { name: /secure pay/i }));

    await waitFor(() => expect(axios.post).toHaveBeenCalledWith('/api/orders', expect.any(Object)));

    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(axios.post).toHaveBeenCalledWith('/api/orders', expect.objectContaining({
      action: 'createOrder',
      paymentMethod: 'COD',
      deliveryAddress: 'Selected delivery address',
      latitude: 12.29581,
      longitude: 76.63938,
      requestId: expect.any(String)
    }));
    expect(updateUser).not.toHaveBeenCalled();
  });

  test('loads runtime Razorpay public key when compile-time env variable is absent', async () => {
    vi.stubEnv('VITE_RAZORPAY_KEY_ID', '');
    axios.get.mockResolvedValueOnce({ data: { razorpayKeyId: 'rzp_test_runtime_key' } });
    axios.post.mockResolvedValueOnce({
      data: { success: true, orderId: 101, amount: 292, razorpayOrderId: 'order_runtime_101', requiresPayment: true }
    });
    const openMock = vi.fn();
    window.Razorpay = vi.fn(function RazorpayMock() {
      return { open: openMock };
    });

    try {
      renderCheckout({ address: 'Saved address', latitude: 13.01234, longitude: 77.51234 });

      fireEvent.click(screen.getByRole('button', { name: /secure pay/i }));

      await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/public-config'));
      await waitFor(() => expect(window.Razorpay).toHaveBeenCalledWith(expect.objectContaining({
        key: 'rzp_test_runtime_key',
        order_id: 'order_runtime_101'
      })));
      expect(openMock).toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
      delete window.Razorpay;
    }
  });

  test('passes the applied coupon when creating the order', async () => {
    axios.post.mockResolvedValueOnce({ data: { success: true, orderId: 99, amount: 142 } });

    renderCheckout(
      { address: 'Saved address' },
      { ...cart, discount: 150, total: 142 },
      { code: 'ZING50' }
    );

    fireEvent.click(screen.getByLabelText(/cash on delivery/i));
    fireEvent.click(screen.getByRole('button', { name: /secure pay/i }));

    await waitFor(() => expect(axios.post).toHaveBeenCalledWith('/api/orders', expect.objectContaining({
      couponCode: 'ZING50'
    })));
  });

  test('waits while cart is loading before redirecting empty carts', async () => {
    const emptyCart = { ...cart, items: [], itemCount: 0, total: 0 };
    mocks.useCart.mockReturnValue({
      cart: emptyCart,
      loading: true,
      clearCart: vi.fn().mockResolvedValue(undefined),
      fetchSurge: vi.fn().mockResolvedValue(undefined),
      fetchCart: vi.fn().mockResolvedValue(undefined),
      coupon: null
    });

    const LocationProbe = () => {
      const location = useLocation();
      return <span data-testid="route">{`${location.pathname}${location.search}`}</span>;
    };

    const { rerender } = render(
      <MemoryRouter initialEntries={['/checkout']}>
        <AuthContext.Provider value={{ user: { address: 'Saved address' }, updateUser: vi.fn(), loading: false }}>
          <Routes>
            <Route path="/checkout" element={<><Checkout /><LocationProbe /></>} />
            <Route path="/cart" element={<><div data-testid="cart-page">Cart Page</div><LocationProbe /></>} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    );

    expect(screen.getByText(/loading checkout/i)).toBeInTheDocument();
    expect(screen.getByTestId('route')).toHaveTextContent('/checkout');

    mocks.useCart.mockReturnValue({
      cart: emptyCart,
      loading: false,
      clearCart: vi.fn().mockResolvedValue(undefined),
      fetchSurge: vi.fn().mockResolvedValue(undefined),
      fetchCart: vi.fn().mockResolvedValue(undefined),
      coupon: null
    });

    rerender(
      <MemoryRouter initialEntries={['/checkout']}>
        <AuthContext.Provider value={{ user: { address: 'Saved address' }, updateUser: vi.fn(), loading: false }}>
          <Routes>
            <Route path="/checkout" element={<><Checkout /><LocationProbe /></>} />
            <Route path="/cart" element={<><div data-testid="cart-page">Cart Page</div><LocationProbe /></>} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByTestId('cart-page')).toBeInTheDocument());
    expect(screen.getByTestId('route')).toHaveTextContent('/cart');
  });

  test('redirects COD orders to normalized ZB- order tracking after clearing cart', async () => {
    const clearCart = vi.fn().mockResolvedValue(undefined);
    mocks.useCart.mockReturnValue({
      cart,
      loading: false,
      clearCart,
      fetchSurge: vi.fn().mockResolvedValue(undefined),
      fetchCart: vi.fn().mockResolvedValue(undefined),
      coupon: null
    });
    axios.post.mockResolvedValueOnce({
      data: { success: true, orderId: 123, amount: 292, requiresPayment: false }
    });

    const LocationProbe = () => {
      const location = useLocation();
      return <span data-testid="route">{`${location.pathname}${location.search}`}</span>;
    };

    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <AuthContext.Provider value={{ user: { address: 'Saved address' }, updateUser: vi.fn(), loading: false }}>
          <Routes>
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/track-order" element={<LocationProbe />} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByLabelText(/cash on delivery/i));
    fireEvent.click(screen.getByRole('button', { name: /secure pay/i }));

    await waitFor(() => expect(screen.getByTestId('route')).toHaveTextContent('/track-order?orderId=ZB-123'));
    expect(clearCart).toHaveBeenCalled();
    expect(mocks.trackEvent).toHaveBeenCalledWith('ORDER_PLACED', { orderId: 'ZB-123', amount: 292, method: 'COD' });
  });
});
