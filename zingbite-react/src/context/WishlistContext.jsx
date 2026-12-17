import React, { createContext, useState, useEffect, useContext, useMemo, useCallback, useRef } from 'react';
import axios from 'axios';
import { AuthContext } from './AuthContext';

export const WishlistContext = createContext();

const RESTAURANT_STORAGE_KEY = 'zingbite_favorite_restaurants';

const getInitialFavoriteRestaurants = () => {
  if (typeof window === 'undefined') return [];
  try {
    const saved = localStorage.getItem(RESTAURANT_STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch (e) {
    console.error('[ZingBite] Error reading favorite restaurants from localStorage:', e);
    return [];
  }
};

export const WishlistProvider = ({ children }) => {
  const { user } = useContext(AuthContext);
  const [wishlist, setWishlist] = useState([]);
  const [favoriteRestaurants, setFavoriteRestaurants] = useState(getInitialFavoriteRestaurants);
  const [loading, setLoading] = useState(false);
  const [wishlistError, setWishlistError] = useState(null);
  const wishlistErrorTimerRef = useRef(null);

  useEffect(() => () => {
    if (wishlistErrorTimerRef.current) {
      clearTimeout(wishlistErrorTimerRef.current);
    }
  }, []);

  // Fetch wishlist dish items from backend API
  const fetchWishlist = useCallback(async (showLoading = true) => {
    if (!user) {
      setWishlist([]);
      return;
    }
    if (showLoading) setLoading(true);
    try {
      const res = await axios.get('/api/wishlist');
      setWishlist(res.data || []);
      setWishlistError(null);
    } catch (err) {
      console.error('[ZingBite] Error fetching wishlist:', err);
      setWishlistError('Failed to load wishlist.');
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [user]);

  // Load wishlist whenever the authenticated user changes
  useEffect(() => {
    fetchWishlist(true);
  }, [fetchWishlist]);

  // Save favorite restaurants to localStorage whenever changed
  useEffect(() => {
    try {
      localStorage.setItem(RESTAURANT_STORAGE_KEY, JSON.stringify(favoriteRestaurants));
    } catch (e) {
      console.error('[ZingBite] Error saving favorite restaurants to localStorage:', e);
    }
  }, [favoriteRestaurants]);

  // Memoized Set of favorited dish/menu IDs for fast O(1) lookups
  const wishlistIds = useMemo(() => {
    return new Set(wishlist.map(item => item.menuId ?? item.itemId ?? item.id));
  }, [wishlist]);

  // Memoized Set of favorited restaurant IDs for fast O(1) lookups
  const restaurantWishlistIds = useMemo(() => {
    return new Set(favoriteRestaurants.map(r => r.restaurantId ?? r.id));
  }, [favoriteRestaurants]);

  // Toggle dish item wishlist state with Optimistic UI updates
  const toggleWishlist = useCallback(async (menuItem) => {
    if (!user) {
      setWishlistError('Please log in to add items to your wishlist.');
      return false;
    }

    const itemId = menuItem.menuId ?? menuItem.itemId ?? menuItem.id;
    const isCurrentlyFavorited = wishlistIds.has(itemId);

    // --- Optimistic UI Update ---
    if (isCurrentlyFavorited) {
      setWishlist(prev => prev.filter(item => (item.menuId ?? item.itemId ?? item.id) !== itemId));
    } else {
      setWishlist(prev => [...prev, menuItem]);
    }

    try {
      await axios.post('/api/wishlist', { foodItemId: itemId });
      return true;
    } catch (err) {
      console.error('[ZingBite] Wishlist toggle failed, rolling back:', err);
      setWishlistError('Failed to update wishlist. Please try again.');
      if (isCurrentlyFavorited) {
        setWishlist(prev => (
          prev.some(item => (item.menuId ?? item.itemId ?? item.id) === itemId)
            ? prev
            : [...prev, menuItem]
        ));
      } else {
        setWishlist(prev => prev.filter(item => (item.menuId ?? item.itemId ?? item.id) !== itemId));
      }
      if (wishlistErrorTimerRef.current) {
        clearTimeout(wishlistErrorTimerRef.current);
      }
      wishlistErrorTimerRef.current = setTimeout(() => {
        setWishlistError(null);
        wishlistErrorTimerRef.current = null;
      }, 4000);
      return false;
    }
  }, [user, wishlistIds]);

  // Toggle favorite restaurant state
  const toggleRestaurantWishlist = useCallback((restaurant) => {
    const id = restaurant.restaurantId ?? restaurant.id;
    if (!id) return false;

    setFavoriteRestaurants(prev => {
      const exists = prev.some(r => (r.restaurantId ?? r.id) === id);
      if (exists) {
        return prev.filter(r => (r.restaurantId ?? r.id) !== id);
      } else {
        return [...prev, restaurant];
      }
    });

    return true;
  }, []);

  const contextValue = useMemo(() => ({
    wishlist,
    wishlistIds,
    favoriteRestaurants,
    restaurantWishlistIds,
    loading,
    wishlistError,
    toggleWishlist,
    toggleRestaurantWishlist,
    fetchWishlist
  }), [
    wishlist,
    wishlistIds,
    favoriteRestaurants,
    restaurantWishlistIds,
    loading,
    wishlistError,
    toggleWishlist,
    toggleRestaurantWishlist,
    fetchWishlist
  ]);

  return (
    <WishlistContext.Provider value={contextValue}>
      {children}
    </WishlistContext.Provider>
  );
};

export const useWishlist = () => useContext(WishlistContext);
