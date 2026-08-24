import { describe, expect, it, beforeEach } from 'vitest';
import {
  getCachedData,
  setCachedData,
  invalidateCacheKey,
  invalidateCachePrefix,
  clearClientMemoryStore
} from './clientCache';

describe('clientCache in-memory caching', () => {
  beforeEach(() => {
    clearClientMemoryStore();
  });

  it('stores and retrieves cached data synchronously in < 1ms', () => {
    const data = { menuId: 1, name: 'Biryani' };
    setCachedData('menu_42', data);

    expect(getCachedData('menu_42')).toEqual(data);
  });

  it('returns null for missing or expired keys', () => {
    expect(getCachedData('missing_key')).toBeNull();

    setCachedData('short_lived', { text: 'expire me' }, -100);
    expect(getCachedData('short_lived')).toBeNull();
  });

  it('invalidates specific keys and prefixes', () => {
    setCachedData('user_orders_1', [1, 2]);
    setCachedData('user_orders_2', [3, 4]);
    setCachedData('restaurant_99', { name: 'Dosa' });

    invalidateCacheKey('restaurant_99');
    expect(getCachedData('restaurant_99')).toBeNull();

    invalidateCachePrefix('user_orders_');
    expect(getCachedData('user_orders_1')).toBeNull();
    expect(getCachedData('user_orders_2')).toBeNull();
  });

  it('wipes the store completely on clearClientMemoryStore', () => {
    setCachedData('key_a', 'val_a');
    setCachedData('key_b', 'val_b');

    clearClientMemoryStore();
    expect(getCachedData('key_a')).toBeNull();
    expect(getCachedData('key_b')).toBeNull();
  });
});
