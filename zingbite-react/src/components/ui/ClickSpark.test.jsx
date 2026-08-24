import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test } from 'vitest';
import ClickSpark from './ClickSpark';

afterEach(cleanup);

describe('ClickSpark Component', () => {
  test('renders children and canvas element', () => {
    const { container } = render(
      <ClickSpark sparkColor="#F7374F" sparkCount={8}>
        <button type="button">Click Me</button>
      </ClickSpark>
    );

    expect(screen.getByRole('button', { name: /click me/i })).toBeInTheDocument();
    const canvas = container.querySelector('.click-spark-canvas');
    expect(canvas).toBeInTheDocument();
  });

  test('handles click events without crashing', async () => {
    const user = userEvent.setup();
    render(
      <ClickSpark sparkColor="#F7374F">
        <button type="button">Test Trigger</button>
      </ClickSpark>
    );

    const btn = screen.getByRole('button', { name: /test trigger/i });
    await user.click(btn);
  });
});
