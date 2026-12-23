import axios from 'axios';

const EARTH_RADIUS_KM = 6371;

const toFiniteNumber = (value) => {
  if (value == null || typeof value === 'boolean' || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const isValidCoordinatePair = (lat, lng) => (
  lat !== null
  && lng !== null
  && lat >= -90
  && lat <= 90
  && lng >= -180
  && lng <= 180
);

/**
 * Extracts a latitude/longitude pair from API payloads or browser geolocation state.
 *
 * @param {object | null | undefined} source
 * @returns {{ lat: number, lng: number } | null}
 */
export const getCoordinatePair = (source) => {
  if (!source || typeof source !== 'object') return null;

  const lat = toFiniteNumber(source.lat ?? source.latitude ?? source.userLatitude ?? source.customerLatitude);
  const lng = toFiniteNumber(source.lng ?? source.lon ?? source.longitude ?? source.userLongitude ?? source.customerLongitude);

  return isValidCoordinatePair(lat, lng) ? { lat, lng } : null;
};

/**
 * Chooses customer coordinates for distance calculations.
 *
 * @param {object | null | undefined} payload
 * @param {object | null | undefined} fallbackCoords
 * @returns {{ lat: number, lng: number } | null}
 */
export const getHomeCustomerCoordinates = (payload, fallbackCoords = null) => {
  if (payload?.locationSource === 'fallback') return getCoordinatePair(fallbackCoords);
  const payloadCoords = getCoordinatePair(payload?.customerLocation)
    || getCoordinatePair(payload?.userLocation)
    || getCoordinatePair(payload?.sessionLocation)
    || getCoordinatePair(payload);

  return payloadCoords || getCoordinatePair(fallbackCoords);
};

export const calculateDistanceKm = (from, to) => {
  const fromCoords = getCoordinatePair(from);
  const toCoords = getCoordinatePair(to);

  if (!fromCoords || !toCoords) return null;

  const dLat = (toCoords.lat - fromCoords.lat) * (Math.PI / 180);
  const dLng = (toCoords.lng - fromCoords.lng) * (Math.PI / 180);
  const fromLat = fromCoords.lat * (Math.PI / 180);
  const toLat = toCoords.lat * (Math.PI / 180);

  const a = Math.sin(dLat / 2) ** 2
    + Math.sin(dLng / 2) ** 2 * Math.cos(fromLat) * Math.cos(toLat);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_KM * c;
};

export const formatDistanceLabel = (distanceKm) => {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return null;
  if (distanceKm < 1) return `${Math.round(distanceKm * 1000)} m`;
  if (distanceKm < 10) return `${distanceKm.toFixed(1)} km`;
  return `${Math.round(distanceKm)} km`;
};

export const getRestaurantDistanceLabel = (restaurant, customerCoords) => {
  const distanceKm = calculateDistanceKm(customerCoords, restaurant);
  return formatDistanceLabel(distanceKm);
};

export const getDeliveryMinutes = (value) => {
  const match = String(value ?? '').match(/\d+/);
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
};

export const formatDeliveryTime = (value) => {
  const text = String(value ?? '').trim();
  if (!text) return '30-40 min';
  return /\b(min|mins|minutes)\b/i.test(text) ? text : `${text} min`;
};

export const formatRating = (value) => {
  const rating = Number(value);
  return Number.isFinite(rating) && rating > 0 ? rating.toFixed(1) : 'New';
};

/**
 * Formats the ACTUAL review count for a restaurant.
 * Returns null if no actual count is provided in payload.
 *
 * @param {object | null | undefined} restaurant
 * @returns {string | number | null}
 */
export const formatReviewCount = (restaurant) => {
  if (!restaurant || typeof restaurant !== 'object') return null;

  for (const key of ['reviewCount', 'totalRatings', 'reviewsCount', 'totalReviews', 'ratingsCount']) {
    const val = restaurant[key];
    if (val !== undefined && val !== null && val !== '') {
      const num = toFiniteNumber(val);
      if (num !== null && num >= 0) {
        return Math.round(num);
      }
      if (typeof val === 'string' && val.trim()) {
        return val.trim();
      }
    }
  }

  if (Array.isArray(restaurant.reviews)) {
    return restaurant.reviews.length;
  }

  return null;
};

/**
 * Formats the ACTUAL price range of a restaurant from its real menu items:
 * Lowest price item to Highest price item (e.g., "₹99 – ₹499").
 *
 * Uses only real menu prices — no tailored or estimated guesses.
 *
 * @param {object | null | undefined} restaurant
 * @returns {string | null}
 */
export const formatRestaurantPrice = (restaurant) => {
  if (!restaurant || typeof restaurant !== 'object') return null;

  // 1. Calculate directly from actual menu items if embedded
  const items = restaurant.items || restaurant.menuItems || restaurant.menus || restaurant.dishes;
  if (Array.isArray(items) && items.length > 0) {
    const prices = items
      .map(item => Number(item.price ?? item.offerPrice ?? item.cost ?? 0))
      .filter(p => Number.isFinite(p) && p > 0);

    if (prices.length > 0) {
      const min = Math.round(Math.min(...prices));
      const max = Math.round(Math.max(...prices));
      return min === max ? `₹${min}` : `₹${min} – ₹${max}`;
    }
  }

  // 2. Explicit actual minPrice and maxPrice calculated by backend
  const minPrice = toFiniteNumber(
    restaurant.minPrice ?? restaurant.minItemPrice ?? restaurant.lowestPrice ?? restaurant.startPrice ?? restaurant.priceFrom
  );
  const maxPrice = toFiniteNumber(
    restaurant.maxPrice ?? restaurant.maxItemPrice ?? restaurant.highestPrice ?? restaurant.priceTo
  );

  if (minPrice !== null && maxPrice !== null && minPrice > 0 && maxPrice > 0) {
    const min = Math.round(Math.min(minPrice, maxPrice));
    const max = Math.round(Math.max(minPrice, maxPrice));
    return min === max ? `₹${min}` : `₹${min} – ₹${max}`;
  }
  if (minPrice !== null && minPrice > 0) {
    return `From ₹${Math.round(minPrice)}`;
  }

  // 3. Exact priceRange string from backend (e.g. "₹99 – ₹499" or "99-499")
  if (restaurant.priceRange && typeof restaurant.priceRange === 'string') {
    const raw = restaurant.priceRange.trim();
    if (raw && raw !== '₹₹' && raw !== '₹₹₹' && raw !== '₹') {
      const numbers = raw.match(/\d+/g);
      if (numbers && numbers.length >= 2) {
        const p1 = Number(numbers[0]);
        const p2 = Number(numbers[1]);
        const min = Math.min(p1, p2);
        const max = Math.max(p1, p2);
        return `₹${min} – ₹${max}`;
      }
      if (raw.includes('₹')) {
        return raw.replace(/\s*-\s*/, ' – ');
      }
    }
  }

  return null;
};

// Global in-memory cache for loaded restaurant menu price ranges
const menuPriceCache = new Map();
const pendingPriceRequests = new Map();

/**
 * Fetches the actual menu of a restaurant from the backend API,
 * calculates the lowest and highest price of all items on that restaurant's menu,
 * and caches the result.
 *
 * @param {number|string} restaurantId
 * @returns {Promise<{ minPrice: number, maxPrice: number, priceRange: string } | null>}
 */
export const fetchActualRestaurantPriceRange = async (restaurantId) => {
  if (!restaurantId) return null;
  const numId = Number(restaurantId);
  if (isNaN(numId) || numId <= 0) return null;

  if (menuPriceCache.has(numId)) {
    return menuPriceCache.get(numId);
  }

  if (pendingPriceRequests.has(numId)) {
    return pendingPriceRequests.get(numId);
  }

  const requestPromise = axios
    .get(`/api/menu?restaurantId=${numId}`)
    .then((res) => {
      const items = Array.isArray(res.data) ? res.data : (res.data?.menuList || []);
      const prices = items
        .map((item) => Number(item.price ?? item.offerPrice ?? 0))
        .filter((p) => Number.isFinite(p) && p > 0);

      if (prices.length > 0) {
        const min = Math.round(Math.min(...prices));
        const max = Math.round(Math.max(...prices));
        const range = min === max ? `₹${min}` : `₹${min} – ₹${max}`;
        const result = { minPrice: min, maxPrice: max, priceRange: range };
        menuPriceCache.set(numId, result);
        return result;
      }
      return null;
    })
    .catch((err) => {
      console.warn(`[ZingBite] Could not load actual menu prices for restaurant ${restaurantId}:`, err);
      return null;
    })
    .finally(() => {
      pendingPriceRequests.delete(numId);
    });

  pendingPriceRequests.set(numId, requestPromise);
  return requestPromise;
};

// Global in-memory cache for loaded review counts
const reviewCountCache = new Map();
const pendingReviewRequests = new Map();

/**
 * Fetches the real reviews from /api/reviews?restaurantId={id}
 * and returns the exact number of actual reviews.
 *
 * @param {number|string} restaurantId
 * @returns {Promise<number | null>}
 */
export const fetchActualRestaurantReviewCount = async (restaurantId) => {
  if (!restaurantId) return null;
  const numId = Number(restaurantId);
  if (isNaN(numId) || numId <= 0) return null;

  if (reviewCountCache.has(numId)) {
    return reviewCountCache.get(numId);
  }

  if (pendingReviewRequests.has(numId)) {
    return pendingReviewRequests.get(numId);
  }

  const requestPromise = axios
    .get(`/api/reviews?restaurantId=${numId}`)
    .then((res) => {
      const reviews = Array.isArray(res.data) ? res.data : [];
      const count = reviews.length;
      reviewCountCache.set(numId, count);
      return count;
    })
    .catch((err) => {
      console.warn(`[ZingBite] Could not load actual reviews for restaurant ${restaurantId}:`, err);
      return null;
    })
    .finally(() => {
      pendingReviewRequests.delete(numId);
    });

  pendingReviewRequests.set(numId, requestPromise);
  return requestPromise;
};
