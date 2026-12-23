const DEFAULT_PROMO_BACKGROUND = 'linear-gradient(135deg, #f97316, #ec4899)';

// The home feed has generated IDs but no opening dates. Prefer later listings
// and vary locations without changing names or removing branches from the feed.
export function selectFreshRestaurants(restaurants, limit) {
  const listings = restaurants.filter(r => r.restaurantId > 0 && r.isActive !== false)
    .sort((a, b) => b.restaurantId - a.restaurantId);
  const addresses = new Set();
  const preferred = [];
  const remaining = [];
  for (const restaurant of listings) {
    const address = restaurant.address?.trim().toLowerCase();
    if (address && addresses.has(address)) remaining.push(restaurant);
    else preferred.push(restaurant);
    if (address) addresses.add(address);
  }
  return preferred.concat(remaining).slice(0, limit);
}

const LEGACY_PROMO_GRADIENTS = {
  'from-orange-500 to-pink-500': DEFAULT_PROMO_BACKGROUND,
  'from-blue-500 to-indigo-600': 'linear-gradient(135deg, #3b82f6, #4f46e5)'
};

export const getRestaurantPageSize = (config, fallback = 8) => {
  const sections = Array.isArray(config?.sections) ? config.sections : [];
  const rawPageSize = sections.find(section => section?.id === 'restaurant_grid')?.props?.pageSize;
  const pageSize = Number(rawPageSize);

  return Number.isInteger(pageSize) && pageSize > 0 && pageSize <= 100
    ? pageSize
    : fallback;
};

export const getPromoBackground = (configuredBackground) => {
  const value = typeof configuredBackground === 'string' ? configuredBackground.trim() : '';
  if (!value) return DEFAULT_PROMO_BACKGROUND;

  return LEGACY_PROMO_GRADIENTS[value] || value;
};
