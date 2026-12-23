import { expect, it } from 'vitest';
import { foodPhoto, foodPlaceholder } from './foodPhoto';
import { mailboxSnippet } from './mailboxSnippet';
import { getHomeCustomerCoordinates } from './restaurantMeta';
import { selectFreshRestaurants } from './homeConfig';

it('keeps rated listings in Fresh on the Block and varies addresses without mutating the feed', () => {
  const rows = [1, 2, 3, 4].map(restaurantId => ({
    restaurantId, rating: 4.5, address: restaurantId === 1 ? 'West' : 'East', isActive: restaurantId !== 4
  }));
  expect(selectFreshRestaurants(rows, 2)).toEqual([rows[2], rows[0]]);
  expect(selectFreshRestaurants(rows, 4)).toEqual([rows[2], rows[0], rows[1]]);
  expect(rows[0].restaurantId).toBe(1);
  expect(selectFreshRestaurants([], 4)).toEqual([]);
});

it('keeps message text without styles, scripts or hidden preview text', () => {
  expect(mailboxSnippet('<style>p{color:red}</style><script>noop()</script><p>Ready &amp; waiting</p><div hidden>secret</div><p>Today</p>'))
    .toBe('Ready & waiting Today');
});

it('replaces the shared bowl and missing photos while keeping mapped images', () => {
  expect(foodPhoto('photo-1546069901-ba9599a7e63c?w=700')).toBe(foodPlaceholder);
  expect(foodPhoto(null)).toBe(foodPlaceholder);
  expect(foodPhoto('/meal.jpg')).toBe('/meal.jpg');
});

it('does not infer customer location from server defaults or blank coordinates', () => {
  expect(getHomeCustomerCoordinates({ locationSource: 'fallback', latitude: 13, longitude: 77 })).toBeNull();
  expect(getHomeCustomerCoordinates({ latitude: '', longitude: 77 })).toBeNull();
});
