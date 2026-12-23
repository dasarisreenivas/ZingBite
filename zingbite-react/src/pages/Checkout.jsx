import { useDeliveryAddress } from '../hooks/useDeliveryAddress';
import { withCheckoutRequestId, clearCheckoutRequestId } from '../utils/checkoutRequest';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useCart } from '../context/CartContext';
import { AuthContext } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { useModal } from '../context/ModalContext';
import axios from 'axios';
import BillDetails from '../components/BillDetails';
import { MapPin, CreditCard, Smartphone, Banknote, Lock } from 'lucide-react';
import { trackEvent } from '../utils/analytics';
import { getCoordinatePair } from '../utils/restaurantMeta';
import { QuantityStepper } from '../components/ui';
import ZingBiteInlineLoader from '../components/loader/ZingBiteInlineLoader';

const NEUTRAL_MAP_CENTER = [20.5937, 78.9629];
const NEUTRAL_MAP_ZOOM = 5;
const SELECTED_MAP_ZOOM = 14;

const Checkout = () => {
  const { cart, cartError, loading: cartLoading, clearCart, updateQuantity, fetchSurge, fetchCart, coupon } = useCart();
  const { user } = React.useContext(AuthContext);
  const { selected } = useDeliveryAddress(user);
  const delivery = selected ?? user;
  const navigate = useNavigate();
  const { showAlert } = useModal();
  const [addressChoice, setAddressChoice] = useState('profile');
  const [manualAddress, setManualAddress] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [manualLat, setManualLat] = useState(null);
  const [manualLng, setManualLng] = useState(null);
  const [paying, setPaying] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('card');
  const checkoutItems = cart?.items
    ? (Array.isArray(cart.items) ? cart.items : Object.values(cart.items))
    : [];

  const [leafletLoaded, setLeafletLoaded] = useState(typeof window !== 'undefined' && !!window.L);
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const [geocoding, setGeocoding] = useState(false);
  const savedUserCoordinates = useMemo(() => getCoordinatePair(delivery), [delivery]);
  const manualCoordinates = useMemo(
    () => getCoordinatePair({ latitude: manualLat, longitude: manualLng }),
    [manualLat, manualLng]
  );
  const activeDeliveryCoordinates = addressChoice === 'manual'
    ? manualCoordinates
    : savedUserCoordinates;
  const manualCoordinatesRef = useRef(manualCoordinates);

  useEffect(() => {
    manualCoordinatesRef.current = manualCoordinates;
  }, [manualCoordinates]);

  useEffect(() => {
    if (window.L) { setLeafletLoaded(true); return; }
    let link = document.querySelector('link[href*="leaflet.css"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css';
      document.head.appendChild(link);
    }
    let pollInterval = null;
    let script = document.querySelector('script[src*="leaflet.js"]');
    const waitForLeaflet = () => {
      if (pollInterval) return;
      pollInterval = setInterval(() => {
        if (window.L) {
          setLeafletLoaded(true);
          clearInterval(pollInterval);
          pollInterval = null;
        }
      }, 50);
    };
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js';
      script.async = true;
      script.onload = waitForLeaflet;
      document.body.appendChild(script);
    } else {
      waitForLeaflet();
    }
    return () => {
      if (pollInterval) {
        clearInterval(pollInterval);
      }
    };
  }, []);

  const reverseGeocode = useCallback(async (lat, lng) => {
    setGeocoding(true);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18`);
      const data = await response.json();
      if (data && data.display_name) {
        setManualAddress(data.display_name);
        setManualLat(lat);
        setManualLng(lng);
      } else {
        setManualAddress(`Latitude: ${lat.toFixed(5)}, Longitude: ${lng.toFixed(5)}`);
        setManualLat(lat);
        setManualLng(lng);
      }
    } catch (err) {
      console.error("Reverse geocoding error:", err);
      setManualAddress(`Latitude: ${lat.toFixed(5)}, Longitude: ${lng.toFixed(5)}`);
      setManualLat(lat);
      setManualLng(lng);
    } finally {
      setGeocoding(false);
    }
  }, []);

  const getMarkerIcon = useCallback((L) => L.divIcon({
    html: '<span style="display:block;width:18px;height:18px;background:#f7374f;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 10px rgba(0,0,0,0.28);"></span>',
    className: 'custom-checkout-marker',
    iconSize: [24, 24],
    iconAnchor: [12, 12]
  }), []);

  const placeManualMarker = useCallback((lat, lng) => {
    const L = window.L;
    const map = mapInstanceRef.current;
    if (!L || !map) return null;

    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      return markerRef.current;
    }

    const marker = L.marker([lat, lng], {
      icon: getMarkerIcon(L),
      draggable: true
    }).addTo(map);

    marker.on('dragend', () => {
      const latLng = marker.getLatLng();
      reverseGeocode(latLng.lat, latLng.lng);
    });

    markerRef.current = marker;
    return marker;
  }, [getMarkerIcon, reverseGeocode]);

  useEffect(() => {
    if (!leafletLoaded || !mapRef.current || addressChoice !== 'manual') {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
      return;
    }
    if (mapInstanceRef.current) return;
    const L = window.L;
    if (!L) return;
    const selectedManualCoordinates = manualCoordinatesRef.current;
    const initialCoordinates = selectedManualCoordinates || savedUserCoordinates;
    const initialCenter = initialCoordinates
      ? [initialCoordinates.lat, initialCoordinates.lng]
      : NEUTRAL_MAP_CENTER;
    const initialZoom = initialCoordinates ? SELECTED_MAP_ZOOM : NEUTRAL_MAP_ZOOM;
    const map = L.map(mapRef.current).setView(initialCenter, initialZoom);
    mapInstanceRef.current = map;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
    const invalidateTimer = setTimeout(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    }, 200);
    if (selectedManualCoordinates) {
      placeManualMarker(selectedManualCoordinates.lat, selectedManualCoordinates.lng);
    }
    map.on('click', (e) => {
      placeManualMarker(e.latlng.lat, e.latlng.lng);
      reverseGeocode(e.latlng.lat, e.latlng.lng);
    });
    return () => {
      clearTimeout(invalidateTimer);
      if (mapInstanceRef.current) { mapInstanceRef.current.remove(); mapInstanceRef.current = null; markerRef.current = null; }
    };
  }, [leafletLoaded, addressChoice, savedUserCoordinates, placeManualMarker, reverseGeocode]);

  useEffect(() => {
    const updateSurgeForCheckout = async () => {
      if (activeDeliveryCoordinates) {
        await fetchSurge(activeDeliveryCoordinates.lat, activeDeliveryCoordinates.lng);
      }
      await fetchCart();
    };
    updateSurgeForCheckout();
  }, [addressChoice, activeDeliveryCoordinates, fetchSurge, fetchCart]);

  const detectLocation = () => {
    if (!navigator.geolocation) { showAlert("Geolocation is not supported by your browser.", "error"); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([latitude, longitude], 16);
          placeManualMarker(latitude, longitude);
        }
        reverseGeocode(latitude, longitude);
      },
      (err) => { showAlert("Error retrieving location: " + err.message, "error"); }
    );
  };

  const isCartEmpty = !cartLoading && (!cart || cart.itemCount === 0);

  useEffect(() => {
    if (isCartEmpty) {
      navigate('/cart', { replace: true });
    }
  }, [isCartEmpty, navigate]);

  if (cartLoading) {
    return <ZingBiteInlineLoader minHeight="320px" message="Loading checkout..." />;
  }

  if (isCartEmpty) {
    return null;
  }

  const loadRazorpay = async () => {
    return new Promise((resolve) => {
      if (window.Razorpay) { resolve(true); return; }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handlePay = async () => {
    if (paying || verifying) return;
    if (addressChoice === 'manual' && !manualCoordinates) {
      showAlert('Select your delivery location on the map or use auto-detect before placing the order.', 'warning');
      return;
    }
    const orderCoordinates = addressChoice === 'manual'
      ? manualCoordinates
      : savedUserCoordinates;
    const createOrderPayload = (paymentMethodValue, formattedItems, restaurantId, finalAddress) => withCheckoutRequestId(user?.userID, ({
      action: 'createOrder',
      deliveryAddress: finalAddress,
      paymentMethod: paymentMethodValue,
      items: formattedItems,
      restaurantId,
      ...(coupon?.code && { couponCode: coupon.code }),
      ...(orderCoordinates && {
        latitude: orderCoordinates.lat,
        longitude: orderCoordinates.lng
      })
    }));

    if (paymentMethod === 'cod') {
      setPaying(true);
      try {
        const itemsList = cart.items ? (Array.isArray(cart.items) ? cart.items : Object.values(cart.items)) : [];
        const formattedItems = itemsList.map(item => ({ id: item.itemId, qty: item.quantity, price: item.price }));
        const finalAddress = addressChoice === 'profile' ? (delivery?.address || '') : manualAddress;
        const firstItem = itemsList[0];
        const restaurantId = firstItem ? firstItem.restaurantId : null;
        const res = await axios.post('/api/orders', createOrderPayload('COD', formattedItems, restaurantId, finalAddress));
        if (!res.data.success) { showAlert(res.data.error || "Failed to place order.", "error"); setPaying(false); return; }
        const trackingOrderId = String(res.data.orderId).startsWith('ZB-') ? res.data.orderId : `ZB-${res.data.orderId}`;
        trackEvent('ORDER_PLACED', { orderId: trackingOrderId, amount: res.data.amount, method: 'COD' });
        clearCheckoutRequestId(user?.userID);
        await clearCart();
        navigate(`/track-order?orderId=${trackingOrderId}`);
      } catch (err) {
        console.error("Failed to place COD order:", err);
        showAlert("An error occurred placing your order. Please try again.", "error");
      } finally { setPaying(false); }
      return;
    }
    let razorpayKeyId = import.meta.env.VITE_RAZORPAY_KEY_ID;
    if (!razorpayKeyId) {
      try {
        const configRes = await axios.get('/api/public-config');
        razorpayKeyId = configRes?.data?.razorpayKeyId || '';
      } catch {
        razorpayKeyId = '';
      }
    }
    if (!razorpayKeyId) {
      showAlert("Razorpay checkout is not configured.", "error");
      return;
    }

    const isLoaded = await loadRazorpay();
    if (!isLoaded) { showAlert("Failed to load Razorpay payment gateway.", "error"); return; }
    setPaying(true);
    try {
      const itemsList = cart.items ? (Array.isArray(cart.items) ? cart.items : Object.values(cart.items)) : [];
      const formattedItems = itemsList.map(item => ({ id: item.itemId, qty: item.quantity, price: item.price }));
      const finalAddress = addressChoice === 'profile' ? (delivery?.address || '') : manualAddress;
      const firstItem = itemsList[0];
      const restaurantId = firstItem ? firstItem.restaurantId : null;
      const res = await axios.post('/api/orders', createOrderPayload('Razorpay', formattedItems, restaurantId, finalAddress));
      if (!res.data.success) { showAlert(res.data.error || "Failed to reserve order.", "error"); setPaying(false); return; }
      const orderId = res.data.orderId;
      if (res.data.requiresPayment === false) {
        const trackingOrderId = String(orderId).startsWith('ZB-') ? orderId : `ZB-${orderId}`;
        trackEvent('ORDER_PLACED', { orderId: trackingOrderId, amount: Number(res.data.amount || 0), method: 'Razorpay' });
        clearCheckoutRequestId(user?.userID);
        await clearCart();
        navigate(`/track-order?orderId=${trackingOrderId}`);
        return;
      }
      const razorpayOrderId = res.data.razorpayOrderId;
      const serverAmount = Number(res.data.amount);
      if (!Number.isFinite(serverAmount) || serverAmount < 0) {
        throw new Error('Server returned an invalid order amount');
      }
      const options = {
        key: razorpayKeyId,
        amount: Math.round(serverAmount * 100),
        currency: "INR",
        name: "ZingBite",
        description: "Order Payment",
        order_id: razorpayOrderId,
        handler: async function (response) {
          setVerifying(true);
          try {
            const verifyRes = await axios.post('/api/payment/verify', {
              orderId,
              transactionId: response.razorpay_payment_id,
              paymentMethod: 'Razorpay',
              razorpayPaymentId: response.razorpay_payment_id,
              razorpayOrderId: response.razorpay_order_id,
              razorpaySignature: response.razorpay_signature
            });
            const trackingOrderId = String(orderId).startsWith('ZB-') ? orderId : `ZB-${orderId}`;
            if (verifyRes.data.success) {
              trackEvent('ORDER_PLACED', { orderId: trackingOrderId, amount: serverAmount });
              clearCheckoutRequestId(user?.userID);
        clearCart();
              navigate(`/track-order?orderId=${trackingOrderId}`);
            } else {
              showAlert(verifyRes.data.error || "Payment verification failed.", "error");
            }
          } catch (err) {
            console.error("Payment verification timeout/drop:", err);
            const terminalClientError = [400, 401, 402, 403, 409].includes(err.response?.status);
            const trackingOrderId = String(orderId).startsWith('ZB-') ? orderId : `ZB-${orderId}`;
            if (terminalClientError) {
              showAlert(err.response?.data?.error || "Payment verification was rejected.", "error");
            } else {
              showAlert("Payment verification is still pending. Your order has not been confirmed yet.", "warning");
              navigate(`/track-order?orderId=${trackingOrderId}`);
            }
          } finally { setVerifying(false); }
        },
        modal: {
          ondismiss: function () {
            showAlert("Payment was not completed. The reserved order will expire automatically.", "warning");
          }
        },
        theme: { color: "#F7374F" }
      };
      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      console.error("Failed to initialize checkout transaction:", err);
      showAlert(err.response?.data?.error || err.message || "An error occurred during checkout setup. Please try again.", "error");
    } finally { setPaying(false); }
  };

  return (
    <>
      <div className="zb-purchase page-enter">
        <header className="purchase-heading"><h1>Checkout</h1></header>
        {cartError && <p role="alert">{cartError}</p>}
        <div className="zb-checkout-grid">
          <section className="chk-card">
            <h2 className="chk-title"><MapPin size={20} /> Delivery Address</h2>
            <div className="option-group" role="group" aria-label="Delivery address">
              <label className="option-label">
                <input type="radio" name="address" checked={addressChoice === 'profile'} onChange={() => setAddressChoice('profile')} /> Use saved address
              </label>
              <label className="option-label">
                <input type="radio" name="address" checked={addressChoice === 'manual'} onChange={() => setAddressChoice('manual')} /> Enter new address
              </label>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {addressChoice === 'profile' ? (
                <p className="saved-address">{delivery?.address || 'No saved address. Enter a new address to continue.'}</p>
              ) : (
                <input
                  aria-label="Delivery address"
                  type="text"
                  className="address-field"
                  placeholder="Enter your delivery address"
                  value={manualAddress}
                  onChange={event => setManualAddress(event.target.value)}
                />
              )}
              {addressChoice === 'manual' && (
                <>
                  <button type="button" onClick={detectLocation} className="locate-btn">
                    <MapPin size={13} /> {geocoding ? 'Detecting...' : 'Auto-Detect Location'}
                  </button>
                  <div ref={mapRef} style={{ height: '220px', borderRadius: '12px', border: '1px solid var(--border-medium)', zIndex: 1 }} />
                  <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', margin: 0 }}>Click the map or use auto-detect to set your delivery location. You can drag the marker after selecting a point.</p>
                </>
              )}
            </div>
          </section>

          <section className="chk-card">
            <h2 className="chk-title"><CreditCard size={20} /> Payment</h2>
            <div className="option-group" role="group" aria-label="Payment method">
              <label className="option-label"><input type="radio" name="pay" value="card" checked={paymentMethod === 'card'} onChange={e => setPaymentMethod(e.target.value)} /> <CreditCard size={16} /> Credit / Debit Card</label>
              <label className="option-label"><input type="radio" name="pay" value="upi" checked={paymentMethod === 'upi'} onChange={e => setPaymentMethod(e.target.value)} /> <Smartphone size={16} /> UPI</label>
              <label className="option-label"><input type="radio" name="pay" value="cod" checked={paymentMethod === 'cod'} onChange={e => setPaymentMethod(e.target.value)} /> <Banknote size={16} /> Cash on Delivery</label>
            </div>

          </section>
          <aside className="cart-summary-panel">
            <h2>Order summary</h2>
            <div className="chk-summary">
              <div className="chk-items" aria-label="Order item quantities">
                {checkoutItems.map((item) => {
                  const itemId = item.menuId || item.itemId || item.id;
                  const itemName = item.itemName || item.menuName || item.name || item.menuItem?.menuName || 'Menu item';
                  const quantity = Number(item.quantity || 1);
                  const price = Number(item.price || 0);

                  return (
                    <div className="chk-item-row" key={itemId || itemName}>
                      <div className="chk-item-copy">
                        <strong>{itemName}</strong>
                        <span>&#8377;{price.toFixed(2)} each</span>
                      </div>
                      <QuantityStepper
                        value={quantity}
                        min={0}
                        max={200}
                        size="regular"
                        label={`quantity for ${itemName}`}
                        disabled={paying || verifying}
                        onChange={nextQuantity => {
                          if (nextQuantity || window.confirm('Remove ' + itemName + ' from your cart?')) {
                            updateQuantity(itemId, nextQuantity);
                          }
                        }}
                      />
                    </div>
                  );
                })}
              </div>
              <BillDetails cart={cart} coupon={coupon} />
            </div>

            <button onClick={handlePay} className="pay-btn" disabled={paying || verifying}>
              {paying ? 'Redirecting to Payment...' : `SECURE PAY (\u20B9${cart.total.toFixed(2)})`}
            </button>

            <p className="cart-secure-note">
              <Lock size={14} /> {paymentMethod === 'cod' ? 'Pay on delivery' : 'Secured by Razorpay'}
            </p>
          </aside>
        </div>
      </div>

      {verifying && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(10, 10, 15, 0.85)', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', zIndex: 9999, color: '#fff' }}>
          <div style={{ background: 'rgba(20, 20, 30, 0.95)', border: '1px solid rgba(255, 255, 255, 0.08)', padding: '32px 24px', borderRadius: '20px', textAlign: 'center', maxWidth: '400px', width: '100%', boxShadow: '0 8px 32px rgba(0,0,0,0.37)' }}>
            <ZingBiteInlineLoader
              logoSize={44}
              title="Securing Your Payment"
              message="Verifying transaction with payment gateway..."
              minHeight="140px"
            />
          </div>
        </div>
      )}
    </>
  );
};

export default Checkout;
