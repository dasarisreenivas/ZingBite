import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import Mailbox from './Mailbox';

vi.mock('../hooks/useSSE', () => ({
  default: () => ({ connected: false, reconnecting: false })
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
  userID: 7,
  userId: 7,
  userName: 'Mira Customer',
  username: 'Mira Customer',
  email: 'mira@example.com',
  role: 'customer'
};

const renderMailbox = () => render(
  <AuthContext.Provider value={{ user, loading: false }}>
    <Mailbox />
  </AuthContext.Provider>
);

describe('Mailbox admin compose', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    axios.get.mockResolvedValue({ data: [] });
    axios.post.mockResolvedValue({ data: { success: true } });
  });

  afterEach(() => {
    cleanup();
  });

  test('sends a mailbox message to ZingBite admin', async () => {
    renderMailbox();

    expect(await screen.findByRole('heading', { name: 'Mailbox' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Subject'), {
      target: { value: 'Refund question' }
    });
    fireEvent.change(screen.getByLabelText('Message'), {
      target: { value: 'Need help with order ZB-10.' }
    });
    fireEvent.click(screen.getByRole('button', { name: /send to admin/i }));

    await waitFor(() => expect(axios.post).toHaveBeenCalledWith('/api/emails', {
      action: 'sendToAdmin',
      subject: 'Refund question',
      message: 'Need help with order ZB-10.'
    }, { timeout: 15000 }));
    expect(screen.getByText('Sent to ZingBite admin.')).toBeInTheDocument();
  });
});
