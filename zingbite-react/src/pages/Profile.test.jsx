import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import Profile from './Profile';
import CustomerNav from '../components/CustomerNav';

const mocks = vi.hoisted(() => ({
  addToCart: vi.fn(),
  showAlert: vi.fn()
}));

vi.mock('../context/CartContext', () => ({
  useCart: () => ({ addToCart: mocks.addToCart })
}));

vi.mock('../context/ModalContext', () => ({
  useModal: () => ({ showAlert: mocks.showAlert })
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
    <MemoryRouter initialEntries={["/profile"]}>
      <AuthContext.Provider value={{ user, logout, updateUser, loading: false }}>
        <Routes>
          <Route path="/profile/:section?" element={<Profile />} />
          <Route path="/track-order" element={<p>Tracking destination</p>} />
          <Route path="/cart" element={<p>Cart destination</p>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  );

  return { logout, updateUser };
};

function openPage(name) {
  fireEvent.click(screen.getByRole('button', { name: 'Profile sections' }));
  fireEvent.click(screen.getByRole('link', { name }));
}

describe('Customer profile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    axios.get.mockResolvedValue({ data: orders });
  });

  afterEach(() => {
    cleanup();
  });

  test('opens delivery entry from the header and keeps older addresses below the form', async () => {
    render(
      <MemoryRouter initialEntries={['/home']}>
        <AuthContext.Provider value={{ user, loading: false }}>
          <CustomerNav user={user} count={0} />
          <Routes>
            <Route path="/home" element={null} />
            <Route path="/profile/:section" element={<Profile />} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('link', { name: /deliver to/i }));
    const form = await screen.findByRole('form', { name: 'New address' });
    const saved = within(screen.getByRole('article')).getByText(user.address);
    expect(form.compareDocumentPosition(saved) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const field = within(form).getByLabelText('Full address');
    fireEvent.change(field, { target: { value: '   ' } });
    fireEvent.submit(form);
    expect(mocks.showAlert).toHaveBeenCalledWith('Enter a delivery address.', 'error');
    fireEvent.change(field, { target: { value: '12 Garden Road' } });
    fireEvent.submit(form);
    expect(field).toHaveValue('');
    expect(screen.getByText('or')).toBeVisible();
    expect(screen.getByRole('link', { name: /Deliver to 12 Garden Road/ })).toBeVisible();
    expect(screen.getByRole('radio', { name: /12 Garden Road/ })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: /Deliver to Home/ }));
    expect(screen.getByRole('link', { name: /Deliver to Indiranagar/ })).toBeVisible();
    expect(saved).toBeVisible();
    expect(axios.post).not.toHaveBeenCalled();
  });

  test('renders one minimal navigation and no duplicate global controls', async () => {
    renderProfile();

    expect(await screen.findByRole('heading', { name: 'Asha Rao', level: 1 })).toBeInTheDocument();
    expect(screen.queryByText('Customer profile')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /restaurant partner/i })).toHaveAttribute('href', '/partner-with-us');
    expect(screen.getByRole('link', { name: /delivery partner/i })).toHaveAttribute('href', '/ride-with-us');
    const trigger = screen.getByRole('button', { name: 'Profile sections' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    expect(within(screen.getByRole('navigation', { name: 'Profile sections' })).getAllByRole('link').map(link => link.getAttribute('href'))).toEqual([
      '/profile', '/profile/edit', '/profile/orders', '/profile/addresses', '/wishlist', '/profile/preferences', '/help-faq'
    ]);
    fireEvent.keyDown(screen.getByText('Orders'), { key: 'Escape' });
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Edit profile' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /switch to dark mode/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /logout/i })).not.toBeInTheDocument();
  });

  test('opens the edit page by keyboard and restores focus on the name field', async () => {
    const keyboard = userEvent.setup();
    renderProfile();
    await keyboard.tab();
    await keyboard.keyboard('{Enter}{Tab}{Tab}{Enter}');
    expect(screen.getByLabelText('Full name')).toHaveFocus();
  });

  test('shows the order timeline on its own page', async () => {
    renderProfile();

    openPage('Orders');

    await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/orders', expect.objectContaining({ params: { limit: 6 }, timeout: 10000 })));
    expect(screen.getByText('Order timeline')).toBeInTheDocument();
    expect(await screen.findByText('Masala House')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reorder/i })).toBeInTheDocument();
  });

  test('distinguishes a timeout from empty history and retries', async () => {
    axios.get.mockRejectedValueOnce({ code: 'ECONNABORTED' }).mockResolvedValueOnce({ data: [] });
    renderProfile();
    expect(axios.get).not.toHaveBeenCalled();
    openPage('Orders');
    expect(await screen.findByRole('alert')).toHaveTextContent('too long');
    expect(screen.queryByText('No orders yet')).toBeNull();
    fireEvent.click(screen.getByText('Retry'));
    expect(await screen.findByText('No orders yet')).toBeVisible();
  });

  test('cancels a pending history request when leaving Orders', () => {
    axios.get.mockImplementationOnce(() => new Promise(() => {}));
    renderProfile();
    openPage('Orders');
    const { signal } = axios.get.mock.calls[0][1];
    openPage('Profile');
    expect(signal.aborted).toBe(true);
  });

  test('validates drafts, restores cancelled edits and sends the existing update payload', async () => {
    const { updateUser } = renderProfile();
    openPage('Edit profile');
    expect(screen.getByLabelText('Full name')).toHaveFocus();
    fireEvent.change(screen.getByLabelText('Mobile'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByText('Save changes'));
    expect(axios.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Cancel edit'));
    expect(screen.getByText(user.phoneNumber)).toBeVisible();
    openPage('Edit profile');
    axios.post.mockResolvedValueOnce({ data: { success: true, user } });
    fireEvent.click(screen.getByText('Save changes'));
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith(user));
    expect(axios.post).toHaveBeenCalledWith('/api/profile', expect.objectContaining({
      action: 'update', username: user.userName, mobile: user.phoneNumber
    }));
  });

  test('confirms removal and preserves the account address', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderProfile();
    openPage('Addresses');
    const remove = screen.getByLabelText('Remove Home address');
    fireEvent.click(remove);
    expect(remove).toBeVisible();
    fireEvent.click(remove);
    expect(screen.getByText('No saved addresses yet.')).toBeVisible();
    expect(localStorage.getItem('addresses_' + user.email)).toBe('[]');
    expect(axios.post).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  test('persists the local notification choice and confirms sign out', () => {
    const { logout } = renderProfile();
    openPage('Preferences');
    fireEvent.click(screen.getByLabelText(/order notifications/i));
    expect(localStorage.getItem('orderAlerts_' + user.email)).toBe('true');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(screen.getByText('Sign out'));
    expect(logout).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  test('uses the server limit and requests the next page only on demand', async () => {
    const history = Array.from({ length: 7 }, (_, id) => ({ ...orders[0], id: id + 1 }));
    axios.get.mockResolvedValueOnce({ data: history.slice(0, 6) }).mockResolvedValueOnce({ data: history });
    renderProfile();
    openPage('Orders');
    fireEvent.click(await screen.findByText('Show more orders'));
    expect(await screen.findByText('ID ZB-7')).toBeVisible();
    expect(axios.get.mock.lastCall[1].params.limit).toBe(11);
  });

  test('routes active orders to tracking', async () => {
    axios.get.mockResolvedValueOnce({ data: [{ ...orders[0], status: 'PREPARING' }] });
    renderProfile();
    openPage('Orders');
    fireEvent.click(await screen.findByText('Track'));
    expect(await screen.findByText('Tracking destination')).toBeVisible();
  });

  test('reorders through the existing cart integration', async () => {
    mocks.addToCart.mockResolvedValueOnce(true);
    renderProfile();
    openPage('Orders');
    fireEvent.click(await screen.findByText('Reorder'));
    expect(mocks.addToCart).toHaveBeenCalledWith(7, 2);
    expect(await screen.findByText('Cart destination')).toBeVisible();
  });

  test('changes the label when adding an address', async () => {
    const pageUser = userEvent.setup();
    renderProfile();

    openPage('Addresses');
    await pageUser.click(await screen.findByRole('button', { name: /add address/i }));
    expect(screen.getByRole('radio', { name: 'Other' })).toBeChecked();
    await pageUser.click(screen.getByRole('radio', { name: 'Work' }));
    expect(screen.getByRole('radio', { name: 'Work' })).toBeChecked();
    await pageUser.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Office' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Work' })).not.toBeChecked();
    await pageUser.type(screen.getByLabelText('Full address'), 'Office Road');
    await pageUser.click(screen.getByRole('button', { name: 'Save address' }));
    expect(screen.getByRole('radio', { name: /Deliver to Office, Office Road/ })).toBeChecked();
  });
});
