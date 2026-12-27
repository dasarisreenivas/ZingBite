import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import CustomerNav from './CustomerNav';

function CurrentRoute() {
  const { pathname, search } = useLocation();
  return <output>{pathname}{search}</output>;
}

function setup(props = {}, path = '/') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <CustomerNav {...props} />
      <CurrentRoute />
    </MemoryRouter>,
  );
  return within(screen.getByRole('navigation', { name: 'Primary navigation' }));
}

it('submits trimmed restaurant searches and encodes query characters', () => {
  const nav = setup();
  fireEvent.change(nav.getByRole('searchbox'), { target: { value: '  tea & snacks ' } });
  fireEvent.submit(nav.getByRole('search'));
  expect(screen.getByRole('status')).toHaveTextContent('/restaurants?q=tea%20%26%20snacks');
});

it('shows the delivery address and cart count in both navigation layouts', () => {
  const nav = setup({ user: { address: 'Bengaluru' }, count: 3 });
  expect(nav.getByText('Bengaluru').closest('a')).toHaveAttribute('href', '/profile/delivery');
  expect(screen.getAllByText('3')).toHaveLength(2);
  expect(nav.getByText('Offers')).toHaveAttribute('href', '/home#offers');
  expect(nav.getByRole('link', { name: 'ZingBite home' })).toHaveTextContent(/^$/);
  const dock = within(screen.getByRole('navigation', { name: 'Mobile navigation' }));
  expect(dock.queryByRole('button', { name: 'Search' })).toBeNull();
  expect(dock.getAllByRole('link')).toHaveLength(4);
});

it('closes account settings on Escape and restores focus', () => {
  const nav = setup({ onLogout: vi.fn() });
  const toggle = nav.getByLabelText('Profile and settings');
  expect(nav.getAllByText('Sign in')).toHaveLength(1);
  expect(nav.getByText('Sign in').closest('details')).toBe(toggle.parentElement);
  fireEvent.click(toggle);
  expect(toggle.parentElement.open).toBe(true);
  fireEvent.keyDown(toggle, { key: 'Escape' });
  expect(toggle.parentElement.open).toBe(false);
  expect(toggle).toHaveFocus();
});

it('keeps checkout focused on the cart and help', () => {
  const nav = setup({}, '/checkout');
  expect(nav.queryByRole('search')).toBeNull();
  expect(nav.getByText('Cart')).toHaveAttribute('href', '/cart');
  expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).toBeNull();
});
