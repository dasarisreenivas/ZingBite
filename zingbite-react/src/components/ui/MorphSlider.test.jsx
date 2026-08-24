import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import MorphSlider, { DEFAULT_MORPH_IMAGES } from './MorphSlider';

afterEach(cleanup);

describe('MorphSlider', () => {
  test('renders the slider region with fallback image and slide details', () => {
    render(<MorphSlider images={DEFAULT_MORPH_IMAGES} />);

    const slider = screen.getByRole('region', { name: /hot deals & offers morph slider/i });
    expect(slider).toBeInTheDocument();

    expect(screen.getByText('50% OFF')).toBeInTheDocument();
    expect(screen.getByText(/up to ₹100 \| use code: zing50/i)).toBeInTheDocument();
    expect(screen.getByText(/code zing50/i)).toBeInTheDocument();
  });

  test('renders pill indicator buttons for each image without any chevron navigation arrows', () => {
    render(<MorphSlider images={DEFAULT_MORPH_IMAGES} />);

    const indicators = screen.getAllByRole('button', { name: /go to slide/i });
    expect(indicators).toHaveLength(3);

    // Indicators should not contain any chevron text or icons
    expect(screen.queryByLabelText(/previous slide/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/next slide/i)).not.toBeInTheDocument();
  });

  test('triggers onSlideClick when clicking the offer card overlay', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(<MorphSlider images={DEFAULT_MORPH_IMAGES} onSlideClick={handleClick} />);

    const slideContent = screen.getByText('50% OFF');
    await user.click(slideContent);

    expect(handleClick).toHaveBeenCalledTimes(1);
    expect(handleClick).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'mountain', title: '50% OFF' }),
      0
    );
  });
});
