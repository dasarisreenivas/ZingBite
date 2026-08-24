import { describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import {
  formatDeliveryTime,
  formatRating,
  formatRestaurantPrice,
  formatReviewCount,
  fetchActualRestaurantPriceRange,
  fetchActualRestaurantReviewCount,
  getDeliveryMinutes,
  getHomeCustomerCoordinates,
  getRestaurantDistanceLabel
} from './restaurantMeta';

vi.mock('axios');

describe('restaurant metadata helpers', () => {
  test('formats item price range starting from lowest to highest price from items array', () => {
    expect(
      formatRestaurantPrice({
        items: [{ price: 99 }, { price: 349 }, { price: 180 }]
      })
    ).toBe('₹99 – ₹349');
  });

  test('formats explicit minPrice and maxPrice range from actual menu', () => {
    expect(
      formatRestaurantPrice({
        minPrice: 120,
        maxPrice: 450
      })
    ).toBe('₹120 – ₹450');
  });

  test('formats single price when min and max are equal', () => {
    expect(
      formatRestaurantPrice({
        minPrice: 150,
        maxPrice: 150
      })
    ).toBe('₹150');
  });

  test('formats priceRange string with numbers into lowest to highest range', () => {
    expect(
      formatRestaurantPrice({
        priceRange: '99 - 499'
      })
    ).toBe('₹99 – ₹499');
  });

  test('does not invent or tailor prices when no actual menu price data is available', () => {
    expect(formatRestaurantPrice({ restaurantId: 7 })).toBeNull();
  });

  test('formats real review count from restaurant fields', () => {
    expect(formatReviewCount({ reviewCount: 42 })).toBe(42);
    expect(formatReviewCount({ totalRatings: 128 })).toBe(128);
    expect(formatReviewCount({ reviews: [{}, {}, {}] })).toBe(3);
    expect(formatReviewCount({ reviewCount: 0 })).toBe(0);
    expect(formatReviewCount({})).toBeNull();
  });

  test('fetches actual restaurant price range from backend /api/menu and computes lowest and highest price', async () => {
    axios.get.mockResolvedValueOnce({
      data: [
        { menuId: 1, name: 'Samosa', price: 40 },
        { menuId: 2, name: 'Paneer Butter Masala', price: 260 },
        { menuId: 3, name: 'Jumbo Thali', price: 380 }
      ]
    });

    const result = await fetchActualRestaurantPriceRange(999);
    expect(result).toEqual({
      minPrice: 40,
      maxPrice: 380,
      priceRange: '₹40 – ₹380'
    });
  });

  test('fetches actual restaurant reviews count from backend /api/reviews', async () => {
    axios.get.mockResolvedValueOnce({
      data: [
        { reviewId: 1, rating: 5, reviewText: 'Great food!' },
        { reviewId: 2, rating: 4, reviewText: 'Fast delivery.' }
      ]
    });

    const count = await fetchActualRestaurantReviewCount(888);
    expect(count).toBe(2);
  });

  test('uses explicit customer coordinates from the home payload before fallback coordinates', () => {
    const payload = { customerLocation: { latitude: 12.9716, longitude: 77.5946, source: 'session' } };
    const fallback = { lat: 13, lng: 78 };

    expect(getHomeCustomerCoordinates(payload, fallback)).toEqual({ lat: 12.9716, lng: 77.5946 });
  });

  test('computes restaurant distance from customer and restaurant coordinates', () => {
    const customer = { lat: 12.9716, lng: 77.5946 };
    const restaurant = { latitude: 12.9816, longitude: 77.5946 };

    expect(getRestaurantDistanceLabel(restaurant, customer)).toBe('1.1 km');
  });

  test('hides distance when either coordinate pair is missing', () => {
    expect(getRestaurantDistanceLabel({ latitude: 12.9816 }, { lat: 12.9716, lng: 77.5946 })).toBeNull();
  });

  test('formats delivery and rating labels defensively', () => {
    expect(getDeliveryMinutes('25 mins')).toBe(25);
    expect(formatDeliveryTime('35')).toBe('35 min');
    expect(formatRating(0)).toBe('New');
  });
});
