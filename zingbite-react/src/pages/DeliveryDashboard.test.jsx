import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import DeliveryDashboard from './DeliveryDashboard';

const mocks = vi.hoisted(() => ({
  showAlert: vi.fn(),
  useSSE: vi.fn(),
  chatWidget: vi.fn(({ targetId }) => <div role="dialog">Chat open for {targetId}</div>)
}));

vi.mock('../context/ModalContext', () => ({
  useModal: () => ({ showAlert: mocks.showAlert })
}));

vi.mock('../hooks/useLeaflet', () => ({
  default: () => ({ leafletLoaded: false, leafletError: true, L: null })
}));

vi.mock('../hooks/useSSE', () => ({
  default: (...args) => mocks.useSSE(...args)
}));

vi.mock('../components/ChatWidget', () => ({
  default: (props) => mocks.chatWidget(props)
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

const deliveryData = {
  riderStatus: 'Inactive',
  totalEarnings: 315,
  completedCount: 7,
  dailyEarnings: { '2026-07-12': 135 },
  weeklyEarnings: { '2026-W28': 315 },
  available: [
    {
      orderId: 1001,
      formattedId: 'ZB-1001',
      restaurantName: 'Masala House',
      total: 420,
      status: 'PLACED'
    }
  ],
  active: [
    {
      orderId: 2002,
      formattedId: 'ZB-2002',
      restaurantName: 'Tandoori Trail',
      customerName: 'Riya Shah',
      customerId: 77,
      customerAddress: 'Indiranagar, Bengaluru',
      total: 680,
      payment: 'COD',
      status: 'OUT_FOR_DELIVERY',
      gpsProgress: 42,
      gpsCoordinates: '12.9716,77.5946',
      pathLM1: [[12.9716, 77.5946], [12.975, 77.6]]
    }
  ],
  completed: [
    {
      orderId: 3003,
      formattedId: 'ZB-3003',
      restaurantName: 'Dosa Junction',
      customerAddress: 'Koramangala',
      completedAt: '2026-07-12',
      payoutBreakdown: {
        baseFare: 30,
        distanceIncentive: 10,
        surgeIncentive: 5,
        totalCommission: 45
      }
    }
  ]
};

const user = {
  userID: 9,
  userId: 9,
  userName: 'Asha Rider',
  username: 'Asha Rider',
  role: 'delivery_partner',
  riderStatus: 'Inactive'
};

const renderDashboard = (initialUser = user) => {
  const logout = vi.fn();
  const updateUser = vi.fn();

  const AuthHarness = () => {
    const [currentUser, setCurrentUser] = useState(initialUser);
    const handleUpdateUser = (nextUser) => {
      updateUser(nextUser);
      setCurrentUser(nextUser);
    };

    return (
      <MemoryRouter>
        <AuthContext.Provider value={{ user: currentUser, logout, updateUser: handleUpdateUser, loading: false }}>
          <DeliveryDashboard />
        </AuthContext.Provider>
      </MemoryRouter>
    );
  };

  render(<AuthHarness />);

  return { logout, updateUser };
};

describe('DeliveryDashboard route-first shift cockpit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    axios.get.mockResolvedValue({ data: deliveryData });
    axios.post.mockResolvedValue({ data: { success: true, riderStatus: 'Active' } });
    globalThis.Audio = vi.fn(() => ({ play: vi.fn().mockResolvedValue(undefined) }));
    Object.defineProperty(globalThis.navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: vi.fn(),
        clearWatch: vi.fn()
      }
    });
  });

  afterEach(() => {
    cleanup();
  });

  test('renders the route-first shift cockpit after delivery data loads', async () => {
    renderDashboard();

    expect(await screen.findByRole('heading', { name: /good to see you, asha/i })).toBeInTheDocument();
    expect(screen.getByText('Next best action')).toBeInTheDocument();
    expect(screen.getByText('Continue active delivery')).toBeInTheDocument();
    expect(screen.getByLabelText('Shift summary')).toHaveTextContent('₹315.00');
    expect(screen.getByRole('navigation', { name: 'Delivery portal sections' })).toBeInTheDocument();
    expect(screen.getAllByText('Tandoori Trail').length).toBeGreaterThan(0);
    expect(screen.getByText('Available runs')).toBeInTheDocument();
    expect(screen.getByText('Masala House')).toBeInTheDocument();
  });

  test('availability toggle calls the delivery API and updates visible status', async () => {
    const { updateUser } = renderDashboard();

    fireEvent.click(await screen.findByRole('button', { name: /go active/i }));

    await waitFor(() => expect(axios.post).toHaveBeenCalledWith('/api/delivery', { action: 'toggleAvailability' }));
    expect(updateUser).toHaveBeenCalledWith({ ...user, riderStatus: 'Active' });
    expect(screen.getByText('Online & accepting runs')).toBeInTheDocument();
  });

  test('does not refetch when rider status syncs into the auth user', async () => {
    axios.get.mockResolvedValue({ data: { ...deliveryData, riderStatus: 'Active' } });
    const { updateUser } = renderDashboard({ ...user, riderStatus: 'Inactive' });

    expect(await screen.findByText('Online & accepting runs')).toBeInTheDocument();
    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1));
    await new Promise(resolve => setTimeout(resolve, 20));

    expect(axios.get).toHaveBeenCalledTimes(1);
  });

  test('runs tab exposes active chat and offer acceptance actions', async () => {
    renderDashboard();

    fireEvent.click(await screen.findByRole('button', { name: /chat with customer for zb-2002/i }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Chat open for 2002');

    fireEvent.click(screen.getByRole('button', { name: /accept run zb-1001/i }));
    await waitFor(() => expect(axios.post).toHaveBeenCalledWith('/api/delivery', { action: 'acceptOrder', orderId: 1001 }, { timeout: 15000 }));
  });

  test('real GPS updates route progress from coordinates', async () => {
    let emitPosition;
    navigator.geolocation.watchPosition.mockImplementation((success) => {
      emitPosition = success;
      return 12;
    });

    renderDashboard();

    fireEvent.click(await screen.findByRole('button', { name: /use real location/i }));
    emitPosition({ coords: { latitude: 12.975, longitude: 77.6 } });

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith('/api/delivery', expect.objectContaining({
        action: 'updateGPS',
        orderId: 2002,
        latitude: 12.975,
        longitude: 77.6
      }));
    });
    const gpsPayload = axios.post.mock.calls.find(([, payload]) => payload?.action === 'updateGPS')?.[1];
    expect(gpsPayload.progress).toBeGreaterThan(90);
  });

  test('earnings tab shows payout summaries and filters completed trips', async () => {
    renderDashboard();

    fireEvent.click(await screen.findByRole('button', { name: /open earnings tab/i }));

    expect(screen.getByText('Payout center')).toBeInTheDocument();
    expect(screen.getByText('Dosa Junction')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Search completed trips...'), { target: { value: 'missing' } });
    expect(screen.getByText('No matching trips')).toBeInTheDocument();
  });
});
