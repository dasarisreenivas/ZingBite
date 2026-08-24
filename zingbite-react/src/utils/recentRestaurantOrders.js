// Pure in-memory (RAM) cache for fast client transitions without touching browser web storage
const memoryRecentOrdersCache = new Map();

/**
 * Retrieves in-memory cached recent orders for a restaurant.
 * Never persists to disk or browser web storage (sessionStorage/localStorage).
 *
 * @param {number|string} restaurantId
 * @returns {Array}
 */
export const getCachedRecentOrders = (restaurantId) => {
  if (!restaurantId) return [];
  const id = Number(restaurantId);
  return memoryRecentOrdersCache.get(id) || [];
};

/**
 * Stores recent orders for a restaurant strictly in memory (RAM).
 *
 * @param {number|string} restaurantId
 * @param {Array} orders
 */
export const setCachedRecentOrders = (restaurantId, orders) => {
  if (!restaurantId || !Array.isArray(orders)) return;
  const id = Number(restaurantId);
  memoryRecentOrdersCache.set(id, orders);
};

/**
 * Clears the in-memory cache (e.g. on logout).
 */
export const clearRecentOrdersMemoryCache = () => {
  memoryRecentOrdersCache.clear();
};

/**
 * Filters orders belonging to the specified restaurant.
 *
 * @param {Array} orders
 * @param {number|string} restaurantId
 * @returns {Array}
 */
export const selectRecentRestaurantOrders = (orders, restaurantId) => (
  Array.isArray(orders)
    ? orders.filter(order => Number(order.restaurantId) === Number(restaurantId))
    : []
);

/**
 * Extracts unique dish items from recent orders, matching them with current menu items
 * or using embedded order item metadata for instantaneous display.
 *
 * @param {Array} orders
 * @param {Array} [menuItems=[]]
 * @returns {Array}
 */
export const selectRecentOrderItems = (orders, menuItems = []) => {
  if (!Array.isArray(orders)) return [];

  const menuById = Array.isArray(menuItems) && menuItems.length > 0
    ? new Map(menuItems.map(item => [Number(item.menuId ?? item.id), item]))
    : new Map();

  const seen = new Set();
  const result = [];

  for (const order of orders) {
    for (const orderedItem of Array.isArray(order.items) ? order.items : []) {
      const menuId = Number(orderedItem.menuId ?? orderedItem.id);
      if (!menuId || seen.has(menuId)) continue;
      seen.add(menuId);

      const matchedMenuItem = menuById.get(menuId);
      if (matchedMenuItem) {
        result.push(matchedMenuItem);
      } else if (orderedItem.name || orderedItem.menuName) {
        // Construct immediate dish representation directly from order item metadata
        result.push({
          menuId,
          menuName: orderedItem.menuName || orderedItem.name || 'Delicious Dish',
          name: orderedItem.name || orderedItem.menuName || 'Delicious Dish',
          price: Number(orderedItem.price || 0),
          imagePath: orderedItem.imagePath || '',
          isAvailable: orderedItem.isAvailable !== false,
          restaurant: order.restaurantId ? { restaurantId: order.restaurantId } : null
        });
      }
    }
  }

  return result;
};

export const getRecentOrderPopupPosition = (
  x,
  y,
  viewportWidth,
  viewportHeight,
  popupWidth = 220,
  popupHeight = 148,
  padding = 8
) => ({
  left: Math.max(padding, Math.min(x, viewportWidth - popupWidth - padding)),
  top: Math.max(padding, Math.min(y, viewportHeight - popupHeight - padding))
});
