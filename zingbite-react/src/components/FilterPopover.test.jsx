import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { FilterPopover } from './FilterPopover';

afterEach(cleanup);

const ControlledFilterPopover = ({ initialValue = [], onApplySpy = vi.fn() }) => {
  const [value, setValue] = useState(initialValue);

  return (
    <FilterPopover
      value={value}
      onChange={(next) => setValue(next)}
      onApply={(applied) => {
        setValue(applied);
        onApplySpy(applied);
      }}
    />
  );
};

describe('FilterPopover', () => {
  test('renders filter trigger button with initial label and count', () => {
    render(<ControlledFilterPopover initialValue={['veg', 'offers']} />);

    const trigger = screen.getByRole('button', { name: /filter/i });
    expect(trigger).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  test('opens popover dialog on trigger click and does not render budget slider', async () => {
    const user = userEvent.setup();
    render(<ControlledFilterPopover />);

    const trigger = screen.getByRole('button', { name: /filter/i });
    await user.click(trigger);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Filter options')).toBeInTheDocument();
    expect(screen.getByText('Vegetarian')).toBeInTheDocument();

    // Confirm Budget range section & slider are completely absent
    expect(screen.queryByText(/budget/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
  });

  test('allows checking and unchecking filter options', async () => {
    const user = userEvent.setup();
    render(<ControlledFilterPopover />);

    await user.click(screen.getByRole('button', { name: /filter/i }));

    const vegCheckbox = screen.getByLabelText('Vegetarian');
    expect(vegCheckbox).not.toBeChecked();

    await user.click(vegCheckbox);
    expect(vegCheckbox).toBeChecked();

    await user.click(vegCheckbox);
    expect(vegCheckbox).not.toBeChecked();
  });

  test('resets draft selections when reset button is clicked', async () => {
    const user = userEvent.setup();
    render(<ControlledFilterPopover initialValue={['veg', 'fast-delivery']} />);

    await user.click(screen.getByRole('button', { name: /filter/i }));

    const vegCheckbox = screen.getByLabelText('Vegetarian');
    expect(vegCheckbox).toBeChecked();

    const resetButton = screen.getByRole('button', { name: /reset/i });
    await user.click(resetButton);

    expect(vegCheckbox).not.toBeChecked();
  });

  test('applies selected filters and closes popover when apply button is clicked', async () => {
    const user = userEvent.setup();
    const onApplySpy = vi.fn();
    render(<ControlledFilterPopover initialValue={[]} onApplySpy={onApplySpy} />);

    await user.click(screen.getByRole('button', { name: /filter/i }));

    const vegCheckbox = screen.getByLabelText('Vegetarian');
    await user.click(vegCheckbox);

    const applyButton = screen.getByRole('button', { name: /apply/i });
    await user.click(applyButton);

    expect(onApplySpy).toHaveBeenCalledWith(['veg']);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  test('closes popover on Escape key press', async () => {
    const user = userEvent.setup();
    render(<ControlledFilterPopover />);

    await user.click(screen.getByRole('button', { name: /filter/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
