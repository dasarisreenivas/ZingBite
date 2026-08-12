import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { QuantityStepper } from './index.jsx';

afterEach(cleanup);

const ControlledStepper = () => {
  const [value, setValue] = useState(1);
  return <QuantityStepper value={value} min={0} max={2} label="item quantity" onChange={setValue} />;
};

describe('QuantityStepper', () => {
  test('increments, decrements, and disables controls at the configured bounds', async () => {
    const user = userEvent.setup();
    render(<ControlledStepper />);

    const decrease = screen.getByRole('button', { name: 'Decrease item quantity' });
    const increase = screen.getByRole('button', { name: 'Increase item quantity' });

    await user.click(increase);
    expect(increase).toBeDisabled();

    await user.click(decrease);
    expect(increase).toBeEnabled();

    await user.click(decrease);
    expect(decrease).toBeDisabled();
  });

  test('does not emit changes when the whole control is disabled', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<QuantityStepper value={3} onChange={onChange} disabled label="item quantity" />);

    await user.click(screen.getByRole('button', { name: 'Increase item quantity' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
