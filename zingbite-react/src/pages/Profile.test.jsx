import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import Profile from './Profile';

const mocks = vi.hoisted(() => ({
  addToCart: vi.fn(),
  showAlert: vi.fn(),
  toggleTheme: vi.fn()
}));

vi.mock('../context/CartContext', () => ({
  useCart: () => ({ addToCart: mocks.addToCart })
}));

vi.mock('../context/ModalContext', () => ({
  useModal: () => ({ showAlert: mocks.showAlert })
}));

vi.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ darkMode: false, toggleTheme: mocks.toggleTheme })
}));

vi.mock('../hooks/useLeaflet', () => ({
  default: () => ({ leafletLoaded: false, L: null })
}));

vi.mock('../hooks/useSSE', () => ({
  default: vi.fn()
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

const user = {
  userName: 'Asha Rao',
  email: 'asha@example.com',
  phoneNumber: '9876543210',
  address: 'Indiranagar, Bengaluru',
  city: 'Bengaluru',
  role: 'customer'
};

const orders = [
  {
    id: 42,
    restaurantName: 'Masala House',
    date: '12 Jul 2026',
    status: 'DELIVERED',
    total: 420,
    items: [{ id: 7, name: 'Paneer Bowl', quantity: 2 }]
  }
];

const renderProfile = () => {
  const logout = vi.fn();
  const updateUser = vi.fn();

  render(
    <MemoryRouter>
      <AuthContext.Provider value={{ user, logout, updateUser, loading: false }}>
        <Profile />
      </AuthContext.Provider>
    </MemoryRouter>
  );

  return { logout, updateUser };
};

describe('Customer profile account hub', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    axios.get.mockResolvedValue({ data: orders });
  });

  afterEach(() => {
    cleanup();
  });

  test('renders the profile workspace shell with account summary and quick actions', async () => {
    renderProfile();

    expect(await screen.findByText('Customer profile')).toBeInTheDocument();
    expect(screen.getByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('Profile progress')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /switch to dark mode/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /manage delivery addresses/i })).toBeInTheDocument();
  });

  test('shows the redesigned order timeline when the orders tab is selected', async () => {
    renderProfile();

    fireEvent.click(screen.getByRole('button', { name: /open orders section/i }));

    await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/orders'));
    expect(screen.getByText('Order timeline')).toBeInTheDocument();
    expect(screen.getByText('Masala House')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reorder/i })).toBeInTheDocument();
  });
});
