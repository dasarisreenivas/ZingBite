import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test } from 'vitest';
import CircularText, { ZingBiteLogo } from './CircularText';

afterEach(cleanup);

describe('CircularText Component', () => {
  test('renders category text and SVG ZingBite flame logo separators with theme color', () => {
    const { container } = render(
      <CircularText text="Desserts" spinDuration={20} onHover="speedUp" logoColor="#db2777">
        <img src="/images/mood-3d/desserts.png" alt="Desserts 3D" data-testid="center-img" />
      </CircularText>
    );

    // Screen reader accessibility text
    expect(screen.getByText('Desserts')).toBeInTheDocument();

    // Center 3D food image rendered
    expect(screen.getByTestId('center-img')).toBeInTheDocument();

    // Contains characters of the category
    const charElements = container.querySelectorAll('.circular-text-item.char');
    expect(charElements.length).toBeGreaterThan(0);

    // Contains ZingBite SVG logos as separators (no *, •, or . text characters)
    const logoSeparators = container.querySelectorAll('.circular-text-item.logo svg');
    expect(logoSeparators.length).toBeGreaterThanOrEqual(2);

    // Verify SVG path and theme color
    const path = logoSeparators[0].querySelector('path');
    expect(path).toHaveAttribute('d', 'M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4');
    expect(path).toHaveAttribute('fill', '#db2777');
  });

  test('accelerates rotation speed on hover when onHover="speedUp"', async () => {
    const user = userEvent.setup();
    const { container } = render(<CircularText text="Pizza" onHover="speedUp" />);

    const containerEl = container.querySelector('.circular-text-container');
    const ringEl = container.querySelector('.circular-text-ring');

    expect(ringEl).not.toHaveClass('speed-up');

    await user.hover(containerEl);
    expect(ringEl).toHaveClass('speed-up');

    await user.unhover(containerEl);
    expect(ringEl).not.toHaveClass('speed-up');
  });

  test('standalone ZingBiteLogo renders with default size and fill="currentColor" or theme color', () => {
    const { container } = render(<ZingBiteLogo size={15} color="#f7374f" />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('width', '15');
    expect(svg).toHaveAttribute('height', '15');
    expect(svg).toHaveAttribute('viewBox', '0 0 24 24');

    const path = svg.querySelector('path');
    expect(path).toHaveAttribute('d', 'M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4');
    expect(path).toHaveAttribute('fill', '#f7374f');
  });
});
