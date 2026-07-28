export const selectRecentRestaurantOrders = (orders, restaurantId) => (
  Array.isArray(orders)
    ? orders.filter(order => Number(order.restaurantId) === Number(restaurantId))
    : []
);

export const selectRecentOrderItems = (orders, menuItems) => {
  if (!Array.isArray(orders) || !Array.isArray(menuItems)) return [];

  const menuById = new Map(menuItems.map(item => [Number(item.menuId), item]));
  const seen = new Set();
  const result = [];

  for (const order of orders) {
    for (const orderedItem of Array.isArray(order.items) ? order.items : []) {
      const menuItem = menuById.get(Number(orderedItem.id ?? orderedItem.menuId));
      const menuId = Number(menuItem?.menuId);
      if (!menuItem || seen.has(menuId)) continue;
      seen.add(menuId);
      result.push(menuItem);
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
