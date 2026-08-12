import { describe, expect, it } from 'vitest';
import { buildPopularSearchRingData } from './SuperAdminDashboard';

describe('buildPopularSearchRingData', () => {
  it('normalizes counts and builds contiguous ring percentages', () => {
    const result = buildPopularSearchRingData([
      { query: 'Biryani', count: 3 },
      { query: 'Pizza', count: '1' },
      { query: '', count: -2 }
    ]);

    expect(result.map(({ query, value }) => ({ query, value }))).toEqual([
      { query: 'Biryani', value: 3 },
      { query: 'Pizza', value: 1 },
      { query: 'Unknown search', value: 0 }
    ]);
    expect(result.map(({ percentage, offset }) => [percentage, offset])).toEqual([
      [75, 0],
      [25, 75],
      [0, 100]
    ]);
  });
});
