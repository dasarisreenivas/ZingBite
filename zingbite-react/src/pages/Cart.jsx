import { foodPhoto, showPhotoPlaceholder } from '../utils/foodPhoto';
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useCart } from '../context/CartContext';
import { AuthContext } from '../context/AuthContext';
import {
  AlertCircle,
  ArrowRight,
  BadgePercent,
  ChevronRight,
  CreditCard,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Users,
  UtensilsCrossed
} from 'lucide-react';
import { QuantityStepper } from '../components/ui';
import BillDetails, { formatMoney } from '../components/BillDetails';
import useSSE from '../hooks/useSSE';

const QUICK_COUPONS = [
  { code: 'ZING50', title: 'ZING50', meta: '50% off items, up to \u20b9150' },
  { code: 'FREEDEL', title: 'FREEDEL', meta: 'Delivery fee waived' },
  { code: 'WELCOME20', title: 'WELCOME20', meta: 'Flat \u20b920 off' }
];

const getCartItems = (cart) => {
  if (!cart?.items) return [];
  return Array.isArray(cart.items) ? cart.items : Object.values(cart.items);
};

const getItemId = (item) => item.itemId ?? item.menuId ?? item.id;
const getItemName = (item) => item.itemName || item.menuName || item.name || 'Menu item';
const getItemImage = (item) => item.imagePath || item.imageUrl || item.itemImage || item.thumbnail;

function CartRecommendations({ restaurantId, cartItems }) {
  const { addToCart } = useCart();
  const [dishes, setDishes] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [adding, setAdding] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    axios.get('/api/recommendations', {
      params: { restaurantId, cartItems }, signal, timeout: 8000
    }).then(({ data }) => {
      if (signal.aborted) return;
      if (!Array.isArray(data)) throw new Error('Invalid recommendations');
      const seen = new Set(cartItems.split(','));
      setDishes(data.filter(dish => {
        if (!dish?.menuName || !(dish.menuId > 0) || seen.has(String(dish.menuId))
          || !Number.isFinite(dish.price) || dish.price < 0 || dish.isAvailable === false
          || dish.quantity === 0) return false;
        const kitchen = dish.restaurant?.restaurantId ?? dish.restaurantId;
        if (kitchen != null && String(kitchen) !== String(restaurantId)) return false;
        seen.add(String(dish.menuId));
        return true;
      }).slice(0, 4));
    }).catch(() => {
      if (!signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [restaurantId, cartItems, attempt]);

  if (dishes?.length === 0) return null;
  return (
    <section className="cart-summary-block cart-recommendations" aria-label="Recommended dishes">
      <h3>Pairs well with your order</h3>
      {failed ? (
        <div role="status">
          Suggestions are unavailable.
          <button type="button" onClick={() => {
            setFailed(false);
            setAttempt(value => value + 1);
          }}>Retry suggestions</button>
        </div>
      ) : !dishes ? <p role="status">Loading suggestions…</p> : dishes.map(dish => (
        <div key={dish.menuId}>
          <img alt="" src={foodPhoto(getItemImage(dish))} onError={showPhotoPlaceholder} />
          <span>{dish.menuName}<small>₹{formatMoney(dish.price)}</small></span>
          <button type="button" disabled={adding !== null} aria-label={`Add ${dish.menuName} to cart`}
            onClick={async () => {
              setAdding(dish.menuId);
              try { await addToCart(dish.menuId, 1); }
              finally { setAdding(null); }
            }}>
            {adding === dish.menuId ? 'Adding…' : '+ Add'}
          </button>
        </div>
      ))}
    </section>
  );
}

const Cart = () => {
  const { cart, loading, cartError, updateQuantity, removeFromCart, clearCart, coupon, applyCoupon, removeCoupon } = useCart();
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();

  const [restaurant, setRestaurant] = useState(null);
  const [dishImages, setDishImages] = useState({});
  const [applying, setApplying] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [couponError, setCouponError] = useState('');
  const [aiSuggestion, setAiSuggestion] = useState(null);
  const [isSplitting, setIsSplitting] = useState(false);
  const [splitCount, setSplitCount] = useState(2);
  const [stockRequests, setStockRequests] = useState({});
  const [requestingItemIds, setRequestingItemIds] = useState({});
  const [liveStockMap, setLiveStockMap] = useState({});

  const items = useMemo(() => getCartItems(cart), [cart]);

  const firstRestId = items?.[0]?.restaurantId || items?.[0]?.restaurant_id || cart?.restaurantId;
  const cartIds = items.map(getItemId).filter(id => Number(id) > 0).join(',');

  useEffect(() => {
    if (!items || items.length === 0 || !firstRestId) return;

    const fetchMenuStock = async () => {
      try {
        const res = await axios.get(`/api/menu?restaurantId=${firstRestId}`);
        const menuItems = res.data?.menuList || res.data?.menu || (Array.isArray(res.data) ? res.data : []);
        if (Array.isArray(menuItems)) {
          const kitchen = menuItems[0]?.restaurant;
          if (kitchen?.restaurantName) {
            setRestaurant({ id: firstRestId, name: kitchen.restaurantName });
          }
          setDishImages(Object.fromEntries(menuItems.map(item => [item.menuId ?? item.itemId ?? item.id, getItemImage(item)])));
          const map = {};
          for (const m of menuItems) {
            const mId = m.menuId || m.itemId || m.id;
            if (mId && m.quantity !== undefined && m.quantity !== null) {
              map[mId] = Number(m.quantity);
            }
          }
          setLiveStockMap(prev => ({ ...prev, ...map }));
        }
      } catch {
        // silent fallback
      }
    };
    fetchMenuStock();
  }, [firstRestId, items?.length]);

  const getAvailableStockForItem = useCallback((item) => {
    const itemId = getItemId(item);
    if (liveStockMap[itemId] !== undefined && liveStockMap[itemId] !== null) {
      return Number(liveStockMap[itemId]);
    }
    if (item.availableQuantity !== undefined && item.availableQuantity !== null && item.availableQuantity >= 0) {
      return Number(item.availableQuantity);
    }
    if (item.quantityInStock !== undefined && item.quantityInStock !== null && item.quantityInStock >= 0) {
      return Number(item.quantityInStock);
    }
    if (item.stock !== undefined && item.stock !== null && item.stock >= 0) {
      return Number(item.stock);
    }
    return Infinity;
  }, [liveStockMap]);
  const itemSignature = useMemo(() => (
    items.map(item => `${getItemId(item)}:${item.quantity}:${item.price}`).join('|')
  ), [items]);

  const itemCount = Number(cart?.itemCount ?? items.reduce((sum, item) => sum + Number(item.quantity || 0), 0));
  const total = Number(cart?.total || 0);
  const splitShare = total / Math.max(2, splitCount);

  useEffect(() => {
    if (!user) return;
    const fetchStockRequests = async () => {
      try {
        const res = await axios.get('/api/stock-requests');
        if (res.data?.requests) {
          const map = {};
          for (const r of res.data.requests) {
            if (r.status === 'PENDING' || r.status === 'APPROVED') {
              if (!map[r.menuItemId] || map[r.menuItemId].id < r.id) {
                map[r.menuItemId] = r;
              }
            }
          }
          setStockRequests(map);
        }
      } catch {
        // silent fallback
      }
    };
    fetchStockRequests();
  }, [user]);

  const ssePath = useMemo(() => {
    if (!user) return null;
    return window.location.pathname.startsWith('/zingbite')
      ? `/zingbite/api/stream?topic=user_orders`
      : `/api/stream?topic=user_orders`;
  }, [user]);

  useSSE(ssePath, (event) => {
    try {
      const payload = JSON.parse(event.data);
      if (payload?.event === 'stock_request_updated') {
        setStockRequests(prev => ({
          ...prev,
          [payload.menuItemId]: {
            ...(prev[payload.menuItemId] || {}),
            id: payload.requestId,
            status: payload.status,
            menuItemId: payload.menuItemId,
            requestedQuantity: payload.requestedQuantity
          }
        }));
      }
    } catch {
      // ignore parsing errors
    }
  }, { enabled: !!user });

  const handleRequestApproval = async (item) => {
    const itemId = getItemId(item);
    const quantity = Number(item.quantity || 1);

    setRequestingItemIds(prev => ({ ...prev, [itemId]: 'SENDING' }));

    try {
      const res = await axios.post('/api/stock-requests', {
        action: 'create',
        menuItemId: itemId,
        requestedQuantity: quantity
      });

      setRequestingItemIds(prev => ({ ...prev, [itemId]: 'SENT' }));
      if (res.data?.stockRequest) {
        const reqData = res.data.stockRequest;
        setStockRequests(prev => ({
          ...prev,
          [itemId]: reqData
        }));
      }
      setTimeout(() => {
        setRequestingItemIds(prev => {
          const next = { ...prev };
          delete next[itemId];
          return next;
        });
      }, 1400);
    } catch {
      setRequestingItemIds(prev => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
    }
  };

  useEffect(() => {
    let ignore = false;

    const fetchOptimization = async () => {
      if (items.length === 0) {
        setAiSuggestion(null);
        return;
      }

      try {
        const formattedItems = items.map(item => ({
          menuId: getItemId(item),
          name: getItemName(item),
          price: item.price,
          quantity: item.quantity
        }));
        const res = await axios.post('/api/ai/cart-optimize', { cartItems: formattedItems });
        if (!ignore) {
          setAiSuggestion(res.data?.optimizationAvailable ? res.data.message : null);
        }
      } catch (err) {
        if (!ignore) setAiSuggestion(null);
        console.error('AI Cart Optimization Error:', err);
      }
    };

    fetchOptimization();
    return () => {
      ignore = true;
    };
  }, [itemSignature]);

  const handleQuickApply = async (code) => {
    if (applying) return false;
    setCouponError('');
    if (!code.trim()) {
      setCouponError('Enter a promo code');
      return false;
    }
    setApplying(true);
    try {
      const res = await applyCoupon(code.trim());
      if (!res.success) setCouponError(res.message);
      else setPromoCode('');
      return res.success;
    } catch {
      setCouponError('Could not apply the code. Try again.');
      return false;
    } finally {
      setApplying(false);
    }
  };

  const hasUnapprovedStockRequests = useMemo(() => {
    return items.some(item => {
      const itemId = getItemId(item);
      const quantity = Number(item.quantity || 1);
      const availableStock = getAvailableStockForItem(item);
      if (Number.isFinite(availableStock) && quantity > availableStock && availableStock >= 0) {
        const req = stockRequests[itemId];
        return !req || req.status !== 'APPROVED' || Number(req.requestedQuantity) < quantity;
      }
      return false;
    });
  }, [items, stockRequests, getAvailableStockForItem]);

  const handleCheckout = () => {
    if (hasUnapprovedStockRequests) return;
    navigate(user ? '/checkout' : '/login?redirect=/checkout');
  };

  if (loading && !items.length) return <p className="zb-purchase cart-empty-page" role="status">Loading your cart...</p>;

  if (!cart || !items.length) {
    return (
      <section className="zb-purchase cart-empty-page page-enter">
        <ShoppingBag size={56} strokeWidth={1.4} aria-hidden="true" />
        <h1>{cartError ? 'Cart unavailable' : 'Your cart is empty'}</h1>
        {cartError ? <p role="alert">{cartError}</p> : <p>Choose a restaurant to start your order.</p>}
        <Link to="/" className="cart-primary-link">
          Browse restaurants <ArrowRight size={17} />
        </Link>
      </section>
    );
  }

  const restaurantName = cart.restaurantName || items[0]?.restaurantName ||
    (restaurant?.id === firstRestId && restaurant?.name);

  return (
    <div className="zb-purchase cart-redesign-page page-enter">
      <header className="purchase-heading">
        <h1>Your cart</h1>
        <Link to="/" className="cart-secondary-link">
          <UtensilsCrossed size={17} /> Add more dishes
        </Link>
      </header>
      {cartError && <p role="alert">{cartError}</p>}
      <div className="cart-workspace">
        <section className="cart-items-panel" aria-labelledby="cart-items-title">
          <div className="cart-panel-heading">
            <div className="cart-panel-title">
              <span className="cart-panel-icon">
                <ShoppingBag size={20} />
              </span>
              <div>
                <h2 id="cart-items-title">{restaurantName || 'Order items'}</h2>
                <p aria-live="polite">{itemCount} item{itemCount === 1 ? '' : 's'}</p>
              </div>
            </div>
            <button type="button" className="cart-clear-btn" onClick={() => {
              if (window.confirm('Remove all items from your cart?')) clearCart();
            }}>
              <Trash2 size={16} /> Clear cart
            </button>
          </div>

          {aiSuggestion && !coupon && (
            <div className="cart-ai-strip" role="status">
              <Sparkles size={19} />
              <p>{/ZING50/i.test(aiSuggestion) ? 'ZING50 gives you 50% off items, up to \u20b9150.' : aiSuggestion}</p>
              <button
                type="button"
                className="cart-ai-action" disabled={applying}
                onClick={async () => {
                  const success = await handleQuickApply('ZING50');
                  if (success) {
                    setAiSuggestion(null);
                  }
                }}
              >
                <BadgePercent size={15} />
                Apply deal
              </button>
            </div>
          )}

          <div className="cart-items-list">
            {items.map((item) => {
              const itemId = getItemId(item);
              const itemName = getItemName(item);
              const image = getItemImage(item) || dishImages[itemId];
              const quantity = Number(item.quantity || 1);
              const price = Number(item.price || 0);
              const lineTotal = price * quantity;

              const availableStock = getAvailableStockForItem(item);
              const isExceedingStock = Number.isFinite(availableStock) && quantity > availableStock && availableStock >= 0;
              const additionalQty = isExceedingStock ? quantity - availableStock : 0;
              const currentRequest = stockRequests[itemId];

              let requestStatus = requestingItemIds[itemId];
              if (!requestStatus) {
                if (!isExceedingStock) {
                  requestStatus = 'NOT_REQUIRED';
                } else if (!currentRequest) {
                  requestStatus = 'REQUIRES_APPROVAL';
                } else if (currentRequest.status === 'APPROVED') {
                  if (Number(currentRequest.requestedQuantity) >= quantity) {
                    requestStatus = 'APPROVED';
                  } else {
                    requestStatus = 'REQUIRES_APPROVAL';
                  }
                } else if (currentRequest.status === 'PENDING') {
                  if (Number(currentRequest.requestedQuantity) === quantity) {
                    requestStatus = 'PENDING';
                  } else {
                    requestStatus = 'REQUIRES_APPROVAL';
                  }
                } else if (currentRequest.status === 'REJECTED') {
                  if (Number(currentRequest.requestedQuantity) === quantity) {
                    requestStatus = 'REJECTED';
                  } else {
                    requestStatus = 'REQUIRES_APPROVAL';
                  }
                } else {
                  requestStatus = 'REQUIRES_APPROVAL';
                }
              }

              return (
                <article key={itemId || itemName} className="cart-line-item">
                  <div className="cart-item-media">
                    <img src={foodPhoto(image)} alt="" loading="lazy" onError={showPhotoPlaceholder} />
                  </div>

                  <div className="cart-item-copy">
                    <div className="cart-item-title-row">
                      <h3>{itemName}</h3>

                    </div>
                    <p className="cart-item-meta">
                      &#8377;{formatMoney(price)} each
                    </p>
                    <div className="cart-item-actions">
                      <QuantityStepper
                        value={quantity}
                        min={0}
                        max={200}
                        label={`quantity for ${itemName}`}
                        onChange={(nextQuantity) => {
                          if (!nextQuantity && !window.confirm('Remove ' + itemName + ' from your cart?')) return;
                          updateQuantity(itemId, nextQuantity);
                          if (nextQuantity <= availableStock) {
                            setStockRequests(prev => {
                              if (prev[itemId]?.status === 'REJECTED') {
                                const next = { ...prev };
                                delete next[itemId];
                                return next;
                              }
                              return prev;
                            });
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="cart-remove-btn"
                        aria-label={'Remove ' + itemName}
                        onClick={() => {
                          if (!window.confirm('Remove ' + itemName + ' from your cart?')) return;
                          removeFromCart(itemId);
                          setStockRequests(prev => {
                            const next = { ...prev };
                            delete next[itemId];
                            return next;
                          });
                        }}
                      >
                        <Trash2 size={14} />
                        Remove
                      </button>
                    </div>

                    {isExceedingStock && (
                      <div className="cart-stock-approval-box">
                        <div className="cart-stock-warning-row">
                          <span className="cart-available-tag">{availableStock} available</span>
                          <span className="cart-additional-warning">
                            ⚠ {additionalQty} additional item{additionalQty > 1 ? 's require' : ' requires'} restaurant approval
                          </span>
                        </div>

                        <div className="cart-request-action-row">
                          {requestStatus === 'REQUIRES_APPROVAL' && (
                            <button
                              type="button"
                              className="cart-request-approval-btn"
                              onClick={() => handleRequestApproval(item)}
                            >
                              Request Restaurant Approval
                            </button>
                          )}

                          {requestStatus === 'SENDING' && (
                            <button type="button" className="cart-request-approval-btn is-sending" disabled>
                              Sending Request...
                            </button>
                          )}

                          {requestStatus === 'SENT' && (
                            <button type="button" className="cart-request-approval-btn is-sent" disabled>
                              Request Sent ✓
                            </button>
                          )}

                          {requestStatus === 'PENDING' && (
                            <div className="cart-request-status-pill is-pending">
                              <span>⏳ Pending Admin Approval</span>
                            </div>
                          )}

                          {requestStatus === 'APPROVED' && (
                            <div className="cart-request-status-pill is-approved">
                              <span>✓ Request Approved</span>
                            </div>
                          )}

                          {requestStatus === 'REJECTED' && (
                            <div className="cart-request-status-pill is-rejected" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                              <span>Restaurant declined previous request for {currentRequest?.requestedQuantity || quantity} portions. Reduce to {availableStock}, or:</span>
                              <button
                                type="button"
                                className="cart-request-approval-btn"
                                style={{ padding: '4px 10px', fontSize: '0.80rem' }}
                                onClick={() => handleRequestApproval(item)}
                              >
                                Request Again
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="cart-line-total">
                    <span>Line total</span>
                    <strong>&#8377;{formatMoney(lineTotal)}</strong>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="cart-summary-block">
            <h3 className="cart-block-title">
              <Tag size={16} />
              Promo code
            </h3>

            {coupon ? (
              <div className="cart-applied-coupon" role="status">
                <div>
                  <strong>{coupon.code}</strong>
                  <span>{coupon.description}</span>
                </div>
                <button type="button" onClick={removeCoupon}>Remove</button>
              </div>
            ) : (
              <>
                <form className="cart-coupon-form" onSubmit={event => {
                  event.preventDefault();
                  handleQuickApply(promoCode);
                }}>
                  <input
                    type="text"
                    className="cart-coupon-field"
                    aria-label="Promo code" placeholder="Enter code"
                    value={promoCode}
                    onChange={event => setPromoCode(event.target.value)}
                  />
                  <button type="submit" className="cart-coupon-apply" disabled={applying}>
                    {applying ? 'Applying...' : 'Apply'}
                  </button>
                </form>

                <div className="cart-coupon-chips">
                  {QUICK_COUPONS.map(quickCoupon => (
                    <button
                      key={quickCoupon.code}
                      type="button"
                      className="cart-coupon-chip" disabled={applying}
                      onClick={() => handleQuickApply(quickCoupon.code)}
                    >
                      <strong>{quickCoupon.title}</strong>
                      <span>{quickCoupon.meta}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {couponError && (
              <p className="cart-error-text" role="alert">
                <AlertCircle size={14} />
                {couponError}
              </p>
            )}
          </div>
          {firstRestId > 0 && cartIds && (
            <CartRecommendations key={`${firstRestId}:${cartIds}`} restaurantId={firstRestId} cartItems={cartIds} />
          )}
        </section>

        <aside className="cart-summary-panel" aria-labelledby="cart-summary-title">
          <div className="cart-summary-heading">
            <div className="cart-summary-title">
              <span className="cart-summary-icon">
                <CreditCard size={20} />
              </span>
              <div>
                <h2 id="cart-summary-title">Checkout summary</h2>
              </div>
            </div>
          </div>

          <div className="cart-summary-body">
            <div className="cart-summary-block">
              <h3 className="cart-block-title">
                <Users size={16} />
                Split bill
              </h3>
              {isSplitting ? (
                <div className="cart-split-row">
                  <div className="cart-split-copy">
                    <p>Each share</p>
                    <strong>&#8377;{formatMoney(splitShare)}</strong>
                  </div>
                  <QuantityStepper
                    value={splitCount}
                    min={2}
                    max={20}
                    size="compact"
                    label="people splitting the bill"
                    onChange={setSplitCount}
                  />
                </div>
              ) : (
                <button type="button" className="cart-split-toggle" onClick={() => setIsSplitting(true)}>
                  Calculate shares
                </button>
              )}
            </div>

            {isSplitting && (
              <p className="cart-split-note">Estimate only. One person pays the full bill.
                <button type="button" onClick={() => setIsSplitting(false)}>Close split</button>
              </p>
            )}
            <BillDetails cart={cart} coupon={coupon} />
            {hasUnapprovedStockRequests && <p role="status">Wait for stock approval or reduce the quantity to continue.</p>}
            <button
              type="button"
              className={`cart-checkout-btn ${hasUnapprovedStockRequests ? 'is-disabled' : ''}`}
              disabled={hasUnapprovedStockRequests}
              onClick={handleCheckout}
              title={hasUnapprovedStockRequests ? 'Please wait for restaurant approval or adjust quantities to available stock' : 'Proceed to checkout'}
            >
              <span>{hasUnapprovedStockRequests ? 'Pending Approval' : user ? 'Checkout' : 'Login to proceed'}</span>
              <strong>
                &#8377;{formatMoney(total)}
                <ChevronRight size={18} />
              </strong>
            </button>
            <p className="cart-secure-note">
              <ShieldCheck size={15} />
              Review delivery and payment before ordering.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default Cart;
