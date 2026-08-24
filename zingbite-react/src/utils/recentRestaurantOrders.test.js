import { describe, expect, it } from 'vitest';
import {
  getCachedRecentOrders,
  setCachedRecentOrders,
  clearRecentOrdersMemoryCache,
  getRecentOrderPopupPosition,
  selectRecentOrderItems,
  selectRecentRestaurantOrders
} from './recentRestaurantOrders';

describe('selectRecentRestaurantOrders & in-memory caching', () => {
  it('returns all orders from the current restaurant', () => {
    const orders = [
      { id: 'ZB-5', restaurantId: 7 },
      { id: 'ZB-4', restaurantId: 8 },
      { id: 'ZB-3', restaurantId: 7 },
      { id: 'ZB-2', restaurantId: 7 },
      { id: 'ZB-1', restaurantId: 7 }
    ];

    expect(selectRecentRestaurantOrders(orders, '7').map(order => order.id))
      .toEqual(['ZB-5', 'ZB-3', 'ZB-2', 'ZB-1']);
  });

  it('matches unique ordered items to their live menu cards', () => {
    const orders = [
      { items: [{ id: 2 }, { id: 1 }] },
      { items: [{ id: 2 }, { id: 99 }] }
    ];
    const menuItems = [
      { menuId: 1, menuName: 'Dosa' },
      { menuId: 2, menuName: 'Idli' }
    ];

    expect(selectRecentOrderItems(orders, menuItems).map(item => item.menuName))
      .toEqual(['Idli', 'Dosa']);
  });

  it('instantly extracts dish items even if menuItems array is empty on initial render', () => {
    const orders = [
      {
        restaurantId: 7,
        items: [
          { menuId: 10, menuName: 'Butter Naan', price: 60, imagePath: '/naan.jpg' }
        ]
      }
    ];

    const extracted = selectRecentOrderItems(orders, []);
    expect(extracted).toHaveLength(1);
    expect(extracted[0].menuName).toBe('Butter Naan');
    expect(extracted[0].price).toBe(60);
  });

  it('caches and retrieves recent orders strictly in RAM memory and clears on logout', () => {
    const sampleOrders = [{ id: 'ZB-10', restaurantId: 99 }];
    setCachedRecentOrders(99, sampleOrders);

    const cached = getCachedRecentOrders(99);
    expect(cached).toEqual(sampleOrders);

    clearRecentOrdersMemoryCache();
    expect(getCachedRecentOrders(99)).toEqual([]);
  });

  it('keeps the popup inside the viewport', () => {
    expect(getRecentOrderPopupPosition(990, 790, 1000, 800))
      .toEqual({ left: 772, top: 644 });
    expect(getRecentOrderPopupPosition(0, 0, 1000, 800))
      .toEqual({ left: 8, top: 8 });
  });
});
