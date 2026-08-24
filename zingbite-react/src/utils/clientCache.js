/**
 * High-Speed In-Memory Client Cache (Swiggy / Zomato Architecture)
 * Provides instant 0ms access to pre-fetched and visited menus, restaurants, and user data.
 * Strictly stored in RAM — zero persistence to web storage.
 */

const clientMemoryStore = new Map();

/**
 * Gets cached data synchronously from memory.
 *
 * @param {string} key
 * @returns {any | null}
 */
export const getCachedData = (key) => {
  if (!key) return null;
  const entry = clientMemoryStore.get(key);
  if (!entry) return null;

  if (Date.now() > entry.expiry) {
    clientMemoryStore.delete(key);
    return null;
  }

  return entry.data;
};

/**
 * Sets data into in-memory cache with a TTL (default 5 minutes).
 *
 * @param {string} key
 * @param {any} data
 * @param {number} [ttlMs=300000]
 */
export const setCachedData = (key, data, ttlMs = 300000) => {
  if (!key || data === undefined) return;
  clientMemoryStore.set(key, {
    data,
    expiry: Date.now() + ttlMs,
  });
};

/**
 * Removes a specific cache key.
 *
 * @param {string} key
 */
export const invalidateCacheKey = (key) => {
  if (key) clientMemoryStore.delete(key);
};

/**
 * Invalidates all keys matching a prefix or pattern.
 *
 * @param {string} prefix
 */
export const invalidateCachePrefix = (prefix) => {
  if (!prefix) return;
  for (const key of clientMemoryStore.keys()) {
    if (key.startsWith(prefix)) {
      clientMemoryStore.delete(key);
    }
  }
};

/**
 * Wipes the entire memory cache (e.g. on logout).
 */
export const clearClientMemoryStore = () => {
  clientMemoryStore.clear();
};
