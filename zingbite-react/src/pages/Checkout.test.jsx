import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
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

const renderCheckout = (user = {}, cartValue = cart, coupon = null) => {
  const fetchSurge = vi.fn().mockResolvedValue(undefined);
  const fetchCart = vi.fn().mockResolvedValue(undefined);
  const clearCart = vi.fn().mockResolvedValue(undefined);
  const updateUser = vi.fn();

  mocks.useCart.mockReturnValue({
    cart: cartValue,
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

  test('uses selected manual coordinates for profile updates and order payloads', async () => {
    const leaflet = installLeafletMock();
    window.fetch.mockResolvedValueOnce({
      json: vi.fn().mockResolvedValue({
        display_name: 'Selected delivery address',
        address: { city: 'Mysuru' }
      })
    });
    axios.post
      .mockResolvedValueOnce({ data: { success: true, user: { address: 'Selected delivery address' } } })
      .mockResolvedValueOnce({ data: { success: true, orderId: 99, amount: 292 } });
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

    expect(axios.post).toHaveBeenNthCalledWith(1, '/api/profile', expect.objectContaining({
      address: 'Selected delivery address',
      latitude: 12.29581,
      longitude: 76.63938,
      city: 'Mysuru'
    }));
    expect(axios.post).toHaveBeenNthCalledWith(2, '/api/orders', expect.objectContaining({
      action: 'createOrder',
      paymentMethod: 'COD',
      latitude: 12.29581,
      longitude: 76.63938
    }));
    expect(updateUser).toHaveBeenCalledWith({ address: 'Selected delivery address' });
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
});
