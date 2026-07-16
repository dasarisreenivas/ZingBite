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

const renderMailbox = (currentUser = user) => render(
  <AuthContext.Provider value={{ user: currentUser, loading: false }}>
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

  test('lets super admin send a mailbox message to a user', async () => {
    renderMailbox({ ...user, role: 'super_admin' });

    expect(await screen.findByRole('heading', { name: 'Mailbox' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Recipient'), {
      target: { value: 'mira@example.com' }
    });
    fireEvent.change(screen.getByLabelText('Subject'), {
      target: { value: 'Refund update' }
    });
    fireEvent.change(screen.getByLabelText('Message'), {
      target: { value: 'Your refund has been issued.' }
    });
    fireEvent.click(screen.getByRole('button', { name: /send to user/i }));

    await waitFor(() => expect(axios.post).toHaveBeenCalledWith('/api/emails', {
      action: 'sendToUser',
      recipient: 'mira@example.com',
      subject: 'Refund update',
      message: 'Your refund has been issued.'
    }, { timeout: 15000 }));
    expect(screen.getByText('Sent to user.')).toBeInTheDocument();
  });

  test('filters mailbox records from the stat buttons', async () => {
    axios.get.mockResolvedValueOnce({
      data: [
        { id: 1, userId: 7, recipientEmail: 'mira@example.com', subject: 'Sent receipt', body: 'Delivered', status: 'SENT', sentDate: '2026-07-16 10:00:00' },
        { id: 2, userId: 7, recipientEmail: 'mira@example.com', subject: 'Failed alert', body: 'Needs a retry', status: 'FAILED', sentDate: '2026-07-16 10:05:00' },
        { id: 3, userId: 7, recipientEmail: 'mira@example.com', subject: 'Queued note', body: 'Waiting', status: 'PENDING', sentDate: '2026-07-16 10:10:00' }
      ]
    });

    renderMailbox();

    expect(await screen.findByText('Sent receipt')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /sent 1/i }));

    expect(screen.getByText('Sent receipt')).toBeInTheDocument();
    expect(screen.queryByText('Failed alert')).not.toBeInTheDocument();
    expect(screen.queryByText('Queued note')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /attention 1/i }));

    expect(screen.getByText('Failed alert')).toBeInTheDocument();
    expect(screen.queryByText('Sent receipt')).not.toBeInTheDocument();
    expect(screen.queryByText('Queued note')).not.toBeInTheDocument();
  });
});
