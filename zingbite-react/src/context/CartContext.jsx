import { useDeliveryAddress } from '../hooks/useDeliveryAddress';
import { createContext, useState, useEffect, useContext, useMemo, useCallback, useRef } from 'react';
import axios from 'axios';
import { trackEvent } from '../utils/analytics';
import { AuthContext } from './AuthContext';

export const CartContext = createContext();

const INITIAL_CART = { items: [], total: 0, subtotal: 0, itemCount: 0, shipping: 0, tax: 0, surgeMultiplier: 1.0, surgeFee: 0.0, surgeReason: 'Normal' };
const COUPON_STORAGE_KEY = 'zingbite_cart_coupon';

const getStoredCouponForCode = (code) => {
  const uppercaseCode = String(code || '').toUpperCase().trim();
  if (uppercaseCode === 'ZING50') {
    return { code: 'ZING50', type: 'percent', value: 50, cap: 150, description: '50% OFF up to \u20b9150' };
  }
  if (uppercaseCode === 'FREEDEL') {
    return { code: 'FREEDEL', type: 'free_delivery', value: 0, description: 'Free Delivery Applied' };
  }
  if (uppercaseCode === 'WELCOME20') {
    return { code: 'WELCOME20', type: 'flat', value: 20, description: 'Flat \u20b920 OFF' };
  }
  return null;
};

const readStoredCoupon = () => {
  if (typeof window === 'undefined') return null;

  try {
    const storedValue = window.localStorage?.getItem(COUPON_STORAGE_KEY);
    if (!storedValue) return null;
    const parsed = JSON.parse(storedValue);
    return getStoredCouponForCode(parsed?.code || parsed);
  } catch {
    return null;
  }
};

const persistCoupon = (coupon) => {
  if (typeof window === 'undefined') return;

  try {
    if (coupon?.code) {
      window.localStorage?.setItem(COUPON_STORAGE_KEY, JSON.stringify({ code: coupon.code }));
    } else {
      window.localStorage?.removeItem(COUPON_STORAGE_KEY);
    }
  } catch {
    // Storage can be unavailable in private browsing or strict test environments.
  }
};

export const CartProvider = ({ children }) => {
  const { user } = useContext(AuthContext);
  const { selected } = useDeliveryAddress(user);
  const delivery = selected ?? user;
  const [cart, setCart] = useState(INITIAL_CART);
  const [, setSurge] = useState({ multiplier: 1.0, reason: 'Normal', fee: 0.0 });
  const [loading, setLoading] = useState(true);
  const [conflictPopup, setConflictPopup] = useState(null);
  const [cartError, setCartError] = useState(null);

  const [coupon, setCoupon] = useState(() => readStoredCoupon());
  const cartRef = useRef(cart);
  const cartErrorTimerRef = useRef(null);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => () => {
    if (cartErrorTimerRef.current) {
      clearTimeout(cartErrorTimerRef.current);
    }
  }, []);

  const showTransientCartError = useCallback((msg) => {
    setCartError(msg);
    if (cartErrorTimerRef.current) {
      clearTimeout(cartErrorTimerRef.current);
    }
    cartErrorTimerRef.current = setTimeout(() => {
      setCartError(null);
      cartErrorTimerRef.current = null;
    }, 4000);
  }, []);

  const fetchCart = useCallback(async () => {
    try {
      const res = await axios.get('/api/cart');
      if (res.data) {
        setCart(res.data);
        if (res.data.coupon !== undefined) {
          setCoupon(res.data.coupon);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchSurge = useCallback(async (latitude, longitude) => {
    try {
      const res = await axios.get('/api/surge', { params: { latitude, longitude } });
      if (res.data) {
        setSurge({
          multiplier: res.data.surgeMultiplier || res.data.multiplier || 1.0,
          reason: res.data.surgeReason || res.data.reason || 'Normal',
          fee: res.data.surgeFee || res.data.fee || 0.0
        });
      }
    } catch (err) {
      console.error("Failed to fetch surge:", err);
    }
  }, []);

  useEffect(() => {
    const updateSurgeAndCart = async () => {
      if (delivery?.latitude != null && delivery?.longitude != null) {
        await fetchSurge(delivery.latitude, delivery.longitude);
        await fetchCart();
      } else {
        await fetchCart();
      }
    };
    updateSurgeAndCart();
  }, [delivery?.latitude, delivery?.longitude, fetchSurge, fetchCart]);

  useEffect(() => {
    persistCoupon(coupon);
  }, [coupon]);

  // Reset coupon if cart becomes empty after the cart has loaded.
  useEffect(() => {
    if (loading) return;
    const items = cart?.items ? (Array.isArray(cart.items) ? cart.items : Object.values(cart.items)) : [];
    if (items.length === 0) {
      setCoupon(null);
    }
  }, [cart, loading]);

  const applyCoupon = useCallback(async (code) => {
    try {
      const res = await axios.post('/api/cart', { action: 'applyCoupon', couponCode: code });
      if (res.data) {
        setCart(res.data);
        if (res.data.coupon) {
          setCoupon(res.data.coupon);
          return { success: true, message: `Coupon ${res.data.coupon.code} applied!` };
        }
      }
    } catch (err) {
      return { success: false, message: err.response?.data?.error || 'Coupon could not be validated. Please try again.' };
    }
    return { success: false, message: 'Coupon was not applied' };
  }, []);

  const removeCoupon = useCallback(async () => {
    try {
      const res = await axios.post('/api/cart', { action: 'removeCoupon' });
      if (res.data) {
        setCart(res.data);
      }
    } catch (err) {
      console.error(err);
    }
    setCoupon(null);
  }, []);

  const getDiscountedCart = useCallback(() => {
    if (!cart) return { items: [], subtotal: 0, shipping: 0, tax: 0, total: 0, itemCount: 0, discount: 0, surgeMultiplier: 1.0, surgeFee: 0.0, surgeReason: 'Normal' };
    
    if (cart.discount !== undefined && cart.coupon !== undefined) {
      return cart;
    }

    let subtotal = cart.subtotal || 0;
    let shipping = cart.shipping || 0;
    let tax = cart.tax || 0;
    let discount = 0;
 
    if (coupon) {
      if (coupon.type === 'percent') {
        discount = (subtotal * coupon.value) / 100;
        if (coupon.cap) {
          discount = Math.min(discount, coupon.cap);
        }
      } else if (coupon.type === 'flat') {
        discount = Math.min(coupon.value, subtotal);
      } else if (coupon.type === 'free_delivery') {
        const surgeFee = cart.surgeFee || 0;
        const baseShipping = Math.max(0, shipping - surgeFee);
        discount = baseShipping;
      }
    }

    const total = Math.max(0, subtotal + shipping + tax - discount);
    
    if (coupon && coupon.type === 'free_delivery') {
      shipping = cart.surgeFee || 0;
    }

    return {
      ...cart,
      subtotal,
      shipping,
      tax,
      discount,
      total,
      surgeFee: cart.surgeFee || 0,
      surgeMultiplier: cart.surgeMultiplier || 1.0,
      surgeReason: cart.surgeReason || 'Normal'
    };
  }, [cart, coupon]);

  const addToCart = useCallback(async (itemId, quantity) => {
    try {
      const res = await axios.post('/api/cart', { action: 'add', itemId, quantity });
      if (res.data.restaurantConflict) {
        setConflictPopup({ itemId, quantity });
        return false;
      }
      setCart(res.data);
      setCartError(null);
      trackEvent('ADD_TO_CART', { itemId, quantity });
      return true;
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to add item to cart';
      showTransientCartError(msg);
      console.error(err);
      return false;
    }
  }, [showTransientCartError]);

  const removeFromCart = useCallback(async (itemId) => {
    const snapshot = cartRef.current;
    // Optimistic: remove the item locally
    const items = Array.isArray(snapshot.items) ? snapshot.items : Object.values(snapshot.items || {});
    const removedItem = items.find(i => (i.menuId || i.itemId || i.id) === itemId);
    const optimisticItems = items.filter(i => (i.menuId || i.itemId || i.id) !== itemId);
    const removedAmount = removedItem ? (removedItem.price || 0) * (removedItem.quantity || 1) : 0;
    const optimisticCart = {
      ...snapshot,
      items: optimisticItems,
      itemCount: Math.max(0, (snapshot.itemCount || 0) - (removedItem?.quantity || 1)),
      subtotal: Math.max(0, (snapshot.subtotal || 0) - removedAmount),
      total: Math.max(0, (snapshot.total || 0) - removedAmount),
    };
    setCart(optimisticCart);
    try {
      const res = await axios.post('/api/cart', { action: 'remove', itemId });
      setCart(res.data);
    } catch (err) {
      setCart(prev => (prev === optimisticCart ? snapshot : prev));
      const msg = err.response?.data?.error || 'Failed to remove item';
      showTransientCartError(msg);
      console.error(err);
    }
  }, [showTransientCartError]);

  const updateQuantity = useCallback(async (itemId, quantity) => {
    if (quantity <= 0) return removeFromCart(itemId);

    const snapshot = cartRef.current;
    // Optimistic: update the quantity locally
    const items = Array.isArray(snapshot.items) ? snapshot.items : Object.values(snapshot.items || {});
    const optimisticItems = items.map(i => {
      if ((i.menuId || i.itemId || i.id) === itemId) {
        return { ...i, quantity, subtotal: (i.price || 0) * quantity };
      }
      return i;
    });
    const targetItem = items.find(i => (i.menuId || i.itemId || i.id) === itemId);
    const oldQty = targetItem?.quantity || 1;
    const diff = quantity - oldQty;
    const priceDiff = (targetItem?.price || 0) * diff;
    const optimisticCart = {
      ...snapshot,
      items: optimisticItems,
      itemCount: Math.max(0, (snapshot.itemCount || 0) + diff),
      subtotal: Math.max(0, (snapshot.subtotal || 0) + priceDiff),
      total: Math.max(0, (snapshot.total || 0) + priceDiff),
    };
    setCart(optimisticCart);
    try {
      const res = await axios.post('/api/cart', { action: 'updateQuantity', itemId, quantity });
      setCart(res.data);
      setCartError(null);
      trackEvent('ADD_TO_CART', { itemId, quantity });
    } catch (err) {
      setCart(prev => (prev === optimisticCart ? snapshot : prev));
      const msg = err.response?.data?.error || 'Failed to update cart';
      showTransientCartError(msg);
      console.error(err);
    }
  }, [removeFromCart, showTransientCartError]);

  const clearAndAdd = useCallback(async (itemId, quantity) => {
    try {
      const res = await axios.post('/api/cart', { action: 'clearAndAdd', itemId, quantity });
      setCart(res.data);
      setConflictPopup(null);
      trackEvent('ADD_TO_CART', { itemId, quantity });
    } catch (err) {
      console.error(err);
    }
  }, []);

  const clearCart = useCallback(async () => {
    try {
      const res = await axios.post('/api/cart', { action: 'clear' });
      setCart(res.data);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const contextValue = useMemo(() => ({
    cart: getDiscountedCart(), loading, addToCart, updateQuantity, removeFromCart,
    conflictPopup, setConflictPopup, clearAndAdd, clearCart,
    coupon, applyCoupon, removeCoupon,
    cartError, setCartError, fetchSurge, fetchCart
  }), [getDiscountedCart, loading, addToCart, updateQuantity, removeFromCart,
      conflictPopup, clearAndAdd, clearCart, coupon, applyCoupon, removeCoupon, cartError, fetchSurge, fetchCart]);

  return (
    <CartContext.Provider value={contextValue}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => useContext(CartContext);
