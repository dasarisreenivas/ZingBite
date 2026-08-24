import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import Pagination6 from './Pagination6';

afterEach(cleanup);

describe('Pagination6', () => {
  test('renders static default pages when uncontrolled', () => {
    render(<Pagination6 />);
    expect(screen.getByText('Prev')).toBeInTheDocument();
    expect(screen.getByText('Next')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  test('calls onPageChange when clicking next and prev', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <Pagination6
        page={2}
        totalPages={5}
        onPageChange={onPageChange}
      />
    );

    await user.click(screen.getByText('Next'));
    expect(onPageChange).toHaveBeenCalledWith(3);

    await user.click(screen.getByText('Prev'));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  test('calls onPageChange when clicking a page number', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <Pagination6
        page={1}
        totalPages={4}
        onPageChange={onPageChange}
      />
    );

    await user.click(screen.getByText('3'));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  test('disables prev button on page 1', () => {
    render(
      <Pagination6
        page={1}
        totalPages={4}
        onPageChange={vi.fn()}
      />
    );

    const prev = screen.getByText('Prev').closest('button');
    expect(prev).toBeDisabled();
  });

  test('disables next button on last page', () => {
    render(
      <Pagination6
        page={4}
        totalPages={4}
        onPageChange={vi.fn()}
      />
    );

    const next = screen.getByText('Next').closest('button');
    expect(next).toBeDisabled();
  });

  test('renders ellipsis when totalPages is large', () => {
    render(
      <Pagination6
        page={5}
        totalPages={10}
        onPageChange={vi.fn()}
      />
    );

    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getAllByText('More pages').length).toBeGreaterThan(0);
  });
});
