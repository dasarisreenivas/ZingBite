import { it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HomeHero from './HomeHero';

vi.mock('motion/react', () => ({ useInView: () => true }));

it('shows the static burger artwork without waiting for a load event', () => {
  const { container } = render(<MemoryRouter><HomeHero /></MemoryRouter>);
  expect(container.querySelector('.meal-hero-art img').getAttribute('src'))
    .toMatch(/hero-burger-layers\.webp$/);
});
it('presents delivery stages as a sequence with only the ordering links interactive', () => {
  render(<MemoryRouter><HomeHero title="Dinner starts here." /></MemoryRouter>);
  expect(screen.getAllByRole('listitem').map(item => item.textContent))
    .toEqual(['Preparing', 'On the way', 'Delivered']);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Browse restaurants' })).toHaveAttribute('href', '#restaurants');
  expect(screen.getByRole('link', { name: 'Track your order' })).toHaveAttribute('href', '/track-order');
});
