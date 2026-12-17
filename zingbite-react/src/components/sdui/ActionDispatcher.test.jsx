import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import { useActionDispatcher } from './ActionDispatcher';

const mocks = vi.hoisted(() => ({
  showAlert: vi.fn()
}));

vi.mock('../../context/ModalContext', () => ({
  useModal: () => ({ showAlert: mocks.showAlert })
}));

vi.mock('axios', () => {
  const fn = vi.fn();
  fn.defaults = {};
  fn.interceptors = {
    request: { use: vi.fn() },
    response: { use: vi.fn() }
  };
  return { default: fn };
});

const ActionHarness = ({ action, context }) => {
  const { executeAction } = useActionDispatcher();
  const location = useLocation();

  return (
    <div>
      <span data-testid="path">{location.pathname}</span>
      <button type="button" onClick={() => executeAction(action, context)}>
        Run Action
      </button>
    </div>
  );
};

describe('useActionDispatcher', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
  });

  test('blocks non-relative navigation targets and falls back to /', () => {
    render(
      <MemoryRouter initialEntries={['/orders']}>
        <Routes>
          <Route
            path="*"
            element={<ActionHarness action={{ type: 'navigation', payload: { path: 'https://evil.example/phish' } }} />}
          />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Run Action' }));
    expect(screen.getByTestId('path')).toHaveTextContent('/');
  });

  test('reads CSRF token from zingbite_csrf_token sessionStorage key on api_call', async () => {
    window.sessionStorage.setItem('zingbite_csrf_token', 'csrf-token-123');
    axios.mockResolvedValueOnce({ data: { ok: true } });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <ActionHarness
          action={{
            type: 'api_call',
            payload: { url: '/api/orders/1', method: 'POST', body: { status: 'READY' } }
          }}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Run Action' }));

    await waitFor(() => expect(axios).toHaveBeenCalledWith({
      url: '/api/orders/1',
      method: 'POST',
      data: { status: 'READY' },
      headers: { 'X-CSRF-Token': 'csrf-token-123' }
    }));
  });
});
