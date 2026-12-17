import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import ChatWindow from './ChatWindow';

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
  static instances = [];

  constructor(url) {
    this.url = url;
    this.send = vi.fn();
    this.close = vi.fn();
    MockWebSocket.instances.push(this);
  }
}

describe('ChatWindow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    MockWebSocket.instances = [];
    globalThis.WebSocket = MockWebSocket;
    Element.prototype.scrollIntoView = vi.fn();
    axios.get.mockResolvedValue({ data: [] });
    axios.post.mockImplementation((url, payload) => {
      if (url === '/api/chat') {
        return Promise.resolve({
          data: {
            id: 91,
            ...payload,
            senderId: 7,
            senderName: 'Mira Customer',
            timestamp: '2026-07-16T10:00:00Z'
          }
        });
      }
      return Promise.resolve({ data: {} });
    });
  });

  afterEach(() => {
    cleanup();
  });

  test('sends chat messages through REST so they persist and broadcast', async () => {
    render(
      <AuthContext.Provider value={{ user: { userID: 7, role: 'customer' }, loading: false }}>
        <ChatWindow type="order" targetId={42} onClose={vi.fn()} />
      </AuthContext.Provider>
    );

    const input = await screen.findByPlaceholderText('Type your message...');
    fireEvent.change(input, { target: { value: 'Hello rider' } });
    fireEvent.submit(input.closest('form'));

    await waitFor(() => expect(axios.post).toHaveBeenCalledWith('/api/chat', {
      messageText: 'Hello rider',
      receiverId: 0,
      orderId: 42,
      applicationId: null
    }));
    expect(MockWebSocket.instances[0].send).not.toHaveBeenCalled();
  });

  test('closes WebSocket cleanly on unmount without scheduling reconnect and displays messages without id', async () => {
    vi.useFakeTimers();
    try {
      const { unmount } = render(
        <AuthContext.Provider value={{ user: { userID: 7, role: 'customer' }, loading: false }}>
          <ChatWindow type="order" targetId={42} onClose={vi.fn()} />
        </AuthContext.Provider>
      );

      await vi.waitFor(() => expect(MockWebSocket.instances).toHaveLength(1));
      const ws = MockWebSocket.instances[0];

      await act(async () => {
        ws.onmessage?.({
          data: JSON.stringify({
            type: 'chat',
            senderId: 99,
            senderName: 'Rider',
            messageText: 'At the gate'
          })
        });
        ws.onmessage?.({
          data: JSON.stringify({
            type: 'chat',
            senderId: 99,
            senderName: 'Rider',
            messageText: 'Second message without id'
          })
        });
      });

      await vi.waitFor(() => {
        expect(screen.getByText('At the gate')).toBeInTheDocument();
        expect(screen.getByText('Second message without id')).toBeInTheDocument();
      });

      unmount();
      expect(ws.close).toHaveBeenCalledTimes(1);
      ws.onclose?.();
      vi.advanceTimersByTime(5000);
      expect(MockWebSocket.instances).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
