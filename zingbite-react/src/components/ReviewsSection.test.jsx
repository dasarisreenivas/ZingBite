import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import ReviewsSection from './ReviewsSection';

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

describe('ReviewsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  test('renders saved restaurant replies for customers', async () => {
    axios.get.mockResolvedValue({
      data: [{
        id: 12,
        userName: 'Mira Customer',
        rating: 5,
        reviewText: 'Great biryani.',
        createdAt: '2026-07-16T10:00:00Z',
        restaurantReply: 'Thank you for ordering with us.'
      }]
    });

    render(
      <AuthContext.Provider value={{ user: null, loading: false }}>
        <ReviewsSection restaurantId={4} />
      </AuthContext.Provider>
    );

    expect(await screen.findByText('Restaurant reply')).toBeInTheDocument();
    expect(screen.getByText('Thank you for ordering with us.')).toBeInTheDocument();
  });
});
