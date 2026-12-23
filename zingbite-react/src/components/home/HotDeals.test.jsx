import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import HotDeals from './HotDeals';

afterEach(() => { cleanup(); vi.useRealTimers(); });

it('cycles pairs, wraps odd lists and pauses progress', () => {
  vi.useFakeTimers();
  const { container } = render(<HotDeals />);
  const region = screen.getByRole('region');
  expect(screen.getAllByRole('article')).toHaveLength(2);
  expect(screen.queryByLabelText('Next slide')).toBeNull();
  fireEvent.focus(region);
  act(() => vi.advanceTimersByTime(7000));
  expect(screen.getByText('FREEDEL')).toBeInTheDocument();
  fireEvent.blur(region);
  act(() => vi.advanceTimersByTime(7000));
  expect(screen.getByText('WELCOME20')).toBeInTheDocument();
  expect(screen.getByText('ZING50')).toBeInTheDocument();
  fireEvent.keyDown(region, { key: 'ArrowLeft' });
  expect(screen.getByText('FREEDEL')).toBeInTheDocument();
  const strip = container.querySelector('.zb-strip');
  fireEvent.touchStart(strip, { touches: [{ clientX: 120, clientY: 50 }] });
  fireEvent.touchEnd(strip, { changedTouches: [{ clientX: 20, clientY: 52 }] });
  expect(screen.getByText('WELCOME20')).toBeInTheDocument();
});

it('copies a supplied coupon and opens its details', async () => {
  const user = userEvent.setup();
  const { container } = render(<HotDeals deals={[
    { title: 'Sale', description: 'Save today | Use code: GOOD-1', terms: 'Valid today' },
    { title: 'Delivery', description: 'No code needed' },
  ]} />);
  expect(screen.queryByLabelText('Next slide')).toBeNull();
  await user.click(screen.getByLabelText('Copy GOOD-1'));
  expect(await navigator.clipboard.readText()).toBe('GOOD-1');
  expect(screen.getByText('Copied!')).toBeInTheDocument();
  const dialog = container.querySelector('dialog');
  dialog.showModal = vi.fn();
  await user.click(screen.getByLabelText('Details for Sale'));
  expect(dialog.showModal).toHaveBeenCalled();
  expect(dialog).toHaveTextContent('Valid today');
});

it('shows one offer per banner on phones and keeps both offers reachable', () => {
  vi.stubGlobal('matchMedia', query => ({ matches: query === '(max-width: 640px)' }));
  try {
    render(<HotDeals deals={[{ title: 'Sale' }, { title: 'Delivery' }]} />);
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText('Sale')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('region'), { key: 'ArrowRight' });
    expect(screen.getByText('Delivery')).toBeInTheDocument();
    expect(screen.queryByText('Sale')).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('uses the current ZING50 cap even for the older banner copy', () => {
  render(<HotDeals deals={[{ title: '50% OFF', description: 'Up to \u20b9100 | Use Code: ZING50' }]} />);
  expect(screen.getByText('Save up to \u20b9150')).toBeInTheDocument();
  expect(screen.queryByText(/100/)).toBeNull();
  const dialog = document.querySelector('dialog');
  dialog.showModal = vi.fn();
  fireEvent.click(screen.getByLabelText('Details for 50% OFF'));
  expect(dialog).toHaveTextContent('50% off the item subtotal');
  expect(dialog).toHaveTextContent('No expiry date provided');
});
