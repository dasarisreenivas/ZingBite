import { useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import useSSE from '../hooks/useSSE';
import { useCart } from '../context/CartContext';
import { AuthContext } from '../context/AuthContext';
import {
  ArrowRight, AlertCircle,
  Search, MapPin, Clock, Star, ShoppingBag, Flame, AlertTriangle, Heart,
  ChevronLeft, ChevronRight, RefreshCw
} from 'lucide-react';
import { useWishlist } from '../context/WishlistContext';
import ReviewsSection from '../components/ReviewsSection';
import SortDropdown, { sortMenuItems } from '../components/SortDropdown';
import { MENU_SORT_OPTIONS } from '../constants/sortOptions';
import { useSDUI } from '../hooks/useSDUI';
import { getMenuItemDisplayText, isVegDish } from '../utils/menuDisplay';
import {
  getCachedRecentOrders,
  setCachedRecentOrders,
  getRecentOrderPopupPosition,
  selectRecentOrderItems,
  selectRecentRestaurantOrders
} from '../utils/recentRestaurantOrders';
import { getCachedData, setCachedData } from '../utils/clientCache';
import MenuItemCard from '../components/menu/MenuItemCard';

const DEFAULT_RESTAURANT_IMAGE = 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=2070&auto=format&fit=crop';
const DEFAULT_DISH_IMAGE = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=1760&auto=format&fit=crop';
const MENU_PAGE_SIZE = 8;

const Menu = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const restaurantId = searchParams.get('restaurantId');
  const restaurantNameParam = searchParams.get('restaurantName') || 'Restaurant Menu';

  const DEFAULT_MENU_SDUI_CONFIG = useMemo(() => ({
    sections: [
      { id: 'menu_combos', visible: true, order: 1, props: { title: "Combos & Value Deals", subtitle: "Perfect pairings at pocket-friendly prices" } },
      { id: 'menu_drinks', visible: true, order: 2, props: { title: "Drinks & Beverages", subtitle: "Refreshing beverages to accompany your meal" } },
      { id: 'menu_desserts', visible: true, order: 3, props: { title: "Desserts & Sweets", subtitle: "Indulgent treats to satisfy your sweet tooth" } },
      { id: 'menu_normal_items', visible: true, order: 4, props: { title: "Single Dishes", subtitle: "Choose from our wide range of individual dishes" } }
    ]
  }), []);

  const { sduiConfig } = useSDUI('menu', DEFAULT_MENU_SDUI_CONFIG);

  const sortedSections = useMemo(() => {
    if (!sduiConfig || !Array.isArray(sduiConfig.sections)) return [];
    return [...sduiConfig.sections]
      .filter(sec => sec.visible !== false)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [sduiConfig]);

  const [menuList, setMenuList] = useState(() => {
    if (!restaurantId) return [];
    const cached = getCachedData(`menu_${restaurantId}`);
    if (!cached) return [];
    return Array.isArray(cached.menuList) ? cached.menuList : (Array.isArray(cached) ? cached : []);
  });
  const [loading, setLoading] = useState(() => {
    if (!restaurantId) return true;
    return !getCachedData(`menu_${restaurantId}`);
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('All');
  const [sortBy, setSortBy] = useState('recommended');
  const [currentSlide, setCurrentSlide] = useState(0);
  const [recentOrders, setRecentOrders] = useState(() => getCachedRecentOrders(restaurantId));
  const [recentOrdersLoading, setRecentOrdersLoading] = useState(() => (
    Boolean(restaurantId) && getCachedRecentOrders(restaurantId).length === 0
  ));
  const [recentOrderMenu, setRecentOrderMenu] = useState(null);
  const [visibleMenuCount, setVisibleMenuCount] = useState(MENU_PAGE_SIZE);

  const { user } = useContext(AuthContext);
  const { cart, addToCart, updateQuantity, conflictPopup, clearAndAdd, setConflictPopup, cartError, setCartError } = useCart();
  const { wishlistIds, toggleWishlist } = useWishlist();

  const isFetchingMenuRef = useRef(false);
  const isFetchingRecentOrdersRef = useRef(false);
  const recentOrdersRailRef = useRef(null);

  const [groupRoom, setGroupRoom] = useState(null); // { roomId, roomCode, restaurantId, hostId, participants: [] }
  const [groupCartItems, setGroupCartItems] = useState([]); // [{ menuId, itemId, itemName, price, quantity, userId, userName }]
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [groupError, setGroupError] = useState(null);
  const groupWsRef = useRef(null);

  const groupCartTotal = useMemo(() => {
    return groupCartItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  }, [groupCartItems]);

  const connectGroupWs = useCallback((roomId) => {
    if (groupWsRef.current) {
      groupWsRef.current.close();
    }
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = import.meta.env.VITE_BACKEND_URL
      ? import.meta.env.VITE_BACKEND_URL.replace(/^https?:\/\//, '')
      : (window.location.port === '5173' ? 'localhost:8090' : window.location.host);
    const wsUrl = `${wsProtocol}//${host}/zingbite/api/ws/group-order/${roomId}/${user?.userID}`;
    console.log("[ZingBite GroupWS] Connecting to:", wsUrl);
    const ws = new WebSocket(wsUrl);
    groupWsRef.current = ws;
    ws.onopen = () => {
      console.log("[ZingBite GroupWS] Connected successfully.");
      setGroupError(null);
    };
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'cart_update') {
          console.log("[ZingBite GroupWS] Cart update:", data.items);
          setGroupCartItems(data.items || []);
        }
      } catch (err) {
        console.error("[ZingBite GroupWS] Parse error:", err);
      }
    };
    ws.onclose = (event) => {
      console.log("[ZingBite GroupWS] Closed:", event.code, event.reason);
      groupWsRef.current = null;
    };
    ws.onerror = (err) => {
      console.error("[ZingBite GroupWS] Error:", err);
    };
  }, [user]);

  const fetchGroupRoomDetails = useCallback(async (roomId) => {
    try {
      const res = await axios.get(`/api/group-order/details?roomId=${roomId}`);
      if (res.data) {
        setGroupRoom(prev => ({
          ...prev,
          roomId: res.data.roomId,
          roomCode: res.data.roomCode,
          restaurantId: res.data.restaurantId,
          hostId: res.data.hostId,
          participants: res.data.participants || []
        }));
      }
    } catch (err) {
      console.error("[ZingBite GroupDetails] Failed to fetch room details:", err);
    }
  }, []);

  useEffect(() => {
    let intervalId;
    if (groupRoom && groupRoom.roomId) {
      fetchGroupRoomDetails(groupRoom.roomId);
      intervalId = setInterval(() => {
        fetchGroupRoomDetails(groupRoom.roomId);
      }, 5000);
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [groupRoom?.roomId, fetchGroupRoomDetails]);

  useEffect(() => {
    return () => {
      if (groupWsRef.current) {
        groupWsRef.current.close();
      }
    };
  }, []);

  useEffect(() => {
    if (!recentOrderMenu) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setRecentOrderMenu(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [recentOrderMenu]);

  const handleCreateGroupRoom = async () => {
    if (!user) {
      navigate(`/login?redirect=/menu?restaurantId=${restaurantId}&restaurantName=${encodeURIComponent(restaurantNameParam)}`);
      return;
    }
    setGroupError(null);
    try {
      const res = await axios.post('/api/group-order/create', { restaurantId: Number(restaurantId) });
      if (res.data && res.data.success) {
        const { roomId, roomCode } = res.data;
        setGroupRoom({
          roomId,
          roomCode,
          restaurantId: Number(restaurantId),
          hostId: user.userID,
          participants: []
        });
        connectGroupWs(roomId);
      }
    } catch (err) {
      console.error("[ZingBite GroupRoom] Error creating room:", err);
      setGroupError(err.response?.data?.error || "Failed to create group order room.");
    }
  };

  const handleJoinGroupRoom = async () => {
    if (!user) {
      navigate(`/login?redirect=/menu?restaurantId=${restaurantId}&restaurantName=${encodeURIComponent(restaurantNameParam)}`);
      return;
    }
    if (!roomCodeInput.trim()) {
      setGroupError("Please enter a room code.");
      return;
    }
    setGroupError(null);
    try {
      const res = await axios.post('/api/group-order/join', { roomCode: roomCodeInput.trim() });
      if (res.data && res.data.success) {
        const { roomId, restaurantId: roomRestId } = res.data;
        if (Number(roomRestId) !== Number(restaurantId)) {
          setGroupError("This group order is for a different restaurant.");
          return;
        }
        setGroupRoom({
          roomId,
          roomCode: roomCodeInput.trim(),
          restaurantId: Number(roomRestId),
          participants: []
        });
        connectGroupWs(roomId);
        setRoomCodeInput('');
      }
    } catch (err) {
      console.error("[ZingBite GroupRoom] Error joining room:", err);
      setGroupError(err.response?.data?.error || "Room not found or inactive.");
    }
  };

  const handleLeaveGroupRoom = () => {
    if (groupWsRef.current) {
      groupWsRef.current.close();
      groupWsRef.current = null;
    }
    setGroupRoom(null);
    setGroupCartItems([]);
    setGroupError(null);
  };

  const handleCheckoutGroupRoom = async () => {
    if (!groupRoom) return;
    setGroupError(null);
    try {
      const res = await axios.post('/api/group-order/checkout', { roomId: groupRoom.roomId });
      if (res.data && res.data.success) {
        const orderId = res.data.orderId;
        handleLeaveGroupRoom();
        navigate(`/track-order?orderId=${orderId}`);
      }
    } catch (err) {
      console.error("[ZingBite GroupRoom] Error checking out:", err);
      setGroupError(err.response?.data?.error || "Failed to checkout group order.");
    }
  };

  const handleUpdateQuantity = async (itemId, newQty) => {
    if (groupRoom) {
      if (groupWsRef.current && groupWsRef.current.readyState === WebSocket.OPEN) {
        groupWsRef.current.send(JSON.stringify({
          action: 'updateQuantity',
          menuId: itemId,
          quantity: newQty
        }));
      } else {
        setGroupError("WebSocket connection is not active.");
      }
      return;
    }
    await updateQuantity(itemId, newQty);
  };

  const fetchMenu = useCallback(async (isBackground = false) => {
    if (isFetchingMenuRef.current) return;
    isFetchingMenuRef.current = true;
    const cacheKey = `menu_${restaurantId}`;
    const cached = getCachedData(cacheKey);
    if (!isBackground && !cached) setLoading(true);
    try {
      const res = await axios.get(`/api/menu?restaurantId=${restaurantId}&restaurantName=${encodeURIComponent(restaurantNameParam)}`);
      const list = res.data.menuList || (Array.isArray(res.data) ? res.data : []);
      setMenuList(list);
      setCachedData(cacheKey, res.data, 600000); // 10 mins cache
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      isFetchingMenuRef.current = false;
    }
  }, [restaurantId, restaurantNameParam]);

  useEffect(() => {
    if (restaurantId) {
      const cached = getCachedData(`menu_${restaurantId}`);
      if (cached) {
        setMenuList(cached.menuList || (Array.isArray(cached) ? cached : []));
        setLoading(false);
        fetchMenu(true);
      } else {
        fetchMenu(false);
      }
    } else {
      // Fallback: If restaurantId is missing in the URL, load first restaurant
      axios.get('/api/home')
        .then((res) => {
          const rests = res.data?.restaurants || (Array.isArray(res.data) ? res.data : []);
          if (rests.length > 0) {
            const first = rests[0];
            const firstId = first.restaurantId || first.id || 1;
            const firstName = first.restaurantName || first.name || 'Restaurant';
            navigate(`/menu?restaurantId=${firstId}&restaurantName=${encodeURIComponent(firstName)}`, { replace: true });
          } else {
            setLoading(false);
          }
        })
        .catch(() => setLoading(false));
    }
  }, [restaurantId, fetchMenu, navigate]);

  const menuSsePath = window.location.pathname.startsWith('/zingbite')
    ? `/zingbite/api/stream?topic=menu&restaurantId=${restaurantId}`
    : `/api/stream?topic=menu&restaurantId=${restaurantId}`;

  useSSE(restaurantId ? menuSsePath : null, (event) => {
    try {
      console.log("[ZingBite SSE] Real-time menu update", event?.data);
      if (event && event.data) {
        const data = JSON.parse(event.data);
        if (data.event === "restaurant_status_update" && Number(data.restaurantId) === Number(restaurantId)) {
          setMenuList(prev => prev.map(item => {
            if (item.restaurant) {
              return {
                ...item,
                restaurant: {
                  ...item.restaurant,
                  isOpen: data.isOpen
                }
              };
            }
            return item;
          }));
          return;
        }
      }
      fetchMenu(true);
    } catch (err) {
      console.error(err);
      fetchMenu(true);
    }
  }, { enabled: !!restaurantId });

  const fetchRecentOrders = useCallback(async (isBackground = false) => {
    if (!user || !restaurantId || isFetchingRecentOrdersRef.current) return;
    isFetchingRecentOrdersRef.current = true;
    if (!isBackground && recentOrders.length === 0) setRecentOrdersLoading(true);
    try {
      const res = await axios.get(`/api/orders?restaurantId=${restaurantId}`);
      const fresh = selectRecentRestaurantOrders(res.data, restaurantId);
      setRecentOrders(fresh);
      setCachedRecentOrders(restaurantId, fresh);
    } catch (err) {
      console.error('[ZingBite] Error fetching recent restaurant orders:', err);
    } finally {
      setRecentOrdersLoading(false);
      isFetchingRecentOrdersRef.current = false;
    }
  }, [recentOrders.length, restaurantId, user]);

  useEffect(() => {
    if (user && restaurantId) {
      const cached = getCachedRecentOrders(restaurantId);
      if (cached.length > 0) {
        setRecentOrders(cached);
        setRecentOrdersLoading(false);
        fetchRecentOrders(true);
      } else {
        fetchRecentOrders(false);
      }
    } else {
      setRecentOrders([]);
      setRecentOrdersLoading(false);
    }
  }, [fetchRecentOrders, restaurantId, user]);

  const userOrdersSsePath = window.location.pathname.startsWith('/zingbite')
    ? '/zingbite/api/stream?topic=user_orders'
    : '/api/stream?topic=user_orders';

  useSSE(user && restaurantId ? userOrdersSsePath : null, () => {
    fetchRecentOrders(true);
  }, { enabled: !!user && !!restaurantId });

  const getCartQuantity = (itemId) => {
    if (groupRoom) {
      const item = groupCartItems.find(i => Number(i.itemId) === Number(itemId) && Number(i.userId) === Number(user?.userID));
      return item ? item.quantity : 0;
    }
    if (!cart || !cart.items) return 0;
    const itemsArray = Array.isArray(cart.items) ? cart.items : Object.values(cart.items);
    const item = itemsArray.find(i => i.itemId === itemId);
    return item ? item.quantity : 0;
  };

  const handleAddClick = async (itemId) => {
    if (!user) { navigate(`/login?redirect=/menu?restaurantId=${restaurantId}&restaurantName=${encodeURIComponent(restaurantNameParam)}`); return; }
    if (dynRestaurant && !dynRestaurant.isOpen) {
      setCartError("Restaurant is currently closed");
      return;
    }
    setCartError(null);
    if (groupRoom) {
      if (groupWsRef.current && groupWsRef.current.readyState === WebSocket.OPEN) {
        groupWsRef.current.send(JSON.stringify({
          action: 'addItem',
          menuId: itemId,
          quantity: 1
        }));
      } else {
        setGroupError("WebSocket connection is not active.");
      }
      return;
    }
    await addToCart(itemId, 1);
  };

  const hasItems = menuList.length > 0;
  const dynRestaurant = hasItems && menuList[0].restaurant ? menuList[0].restaurant : null;
  const restName = dynRestaurant ? dynRestaurant.restaurantName : restaurantNameParam;
  const restCuisine = dynRestaurant ? (dynRestaurant.cusineType || dynRestaurant.cuisineType || 'Cuisine details') : 'Cuisine details';
  const restAddress = dynRestaurant ? (dynRestaurant.address || 'Address details') : 'Address details';
  const restDelivery = dynRestaurant ? (dynRestaurant.deliveryTime || '30 mins') : '30 mins';
  const restBanner = dynRestaurant?.imagePath || DEFAULT_RESTAURANT_IMAGE;

  const slides = useMemo(() => [
    restBanner,
    "https://images.unsplash.com/photo-1504674900247-0877df9cc836?q=80&w=2070&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1498837167922-ddd27525d352?q=80&w=2070&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1543007630-9710e4a00a20?q=80&w=2035&auto=format&fit=crop"
  ], [restBanner]);

  useEffect(() => {
    if (slides.length === 0) return;
    const slideInterval = setInterval(() => setCurrentSlide(prev => (prev + 1) % slides.length), 5000);
    return () => clearInterval(slideInterval);
  }, [slides.length]);

  useEffect(() => { setVisibleMenuCount(MENU_PAGE_SIZE); }, [restaurantId, searchTerm, filterType, sortBy]);

  const visibleMenuList = restaurantId ? menuList : [];
  const isMenuLoading = Boolean(restaurantId) && loading;

  const filteredList = useMemo(() => visibleMenuList.filter(item => {
    const matchesSearch = (item.menuName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (item.description || '').toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;
    if (filterType === 'Veg') return isVegDish(item);
    if (filterType === 'NonVeg') return !isVegDish(item);
    return true;
  }), [filterType, searchTerm, visibleMenuList]);

  const sortedList = useMemo(() => sortMenuItems(filteredList, sortBy), [filteredList, sortBy]);

  const isDrink = useCallback((item) => {
    const category = (item.menuName || '').toLowerCase();
    return category === 'drink' || category === 'drinks' || category === 'coffee';
  }, []);

  const isDessert = useCallback((item) => {
    const category = (item.menuName || '').toLowerCase();
    return category === 'dessert' || category === 'desserts' || category === 'sweet' || category === 'sweets';
  }, []);

  const combos = useMemo(() => {
    return sortedList.filter(item => item.itemType === 'COMBO');
  }, [sortedList]);

  const drinks = useMemo(() => {
    return sortedList.filter(item => item.itemType !== 'COMBO' && isDrink(item));
  }, [sortedList, isDrink]);

  const desserts = useMemo(() => {
    return sortedList.filter(item => item.itemType !== 'COMBO' && isDessert(item));
  }, [sortedList, isDessert]);

  const normalItems = useMemo(() => {
    return sortedList.filter(item => item.itemType !== 'COMBO' && !isDrink(item) && !isDessert(item));
  }, [sortedList, isDrink, isDessert]);

  const visibleNormalItems = useMemo(() => {
    return normalItems.slice(0, visibleMenuCount);
  }, [normalItems, visibleMenuCount]);

  const recentOrderItems = useMemo(
    () => selectRecentOrderItems(recentOrders, menuList),
    [menuList, recentOrders]
  );

  const scrollRecentOrders = (direction) => {
    const rail = recentOrdersRailRef.current;
    if (!rail) return;
    const distance = Math.max(280, Math.round(rail.clientWidth * 0.78));
    rail.scrollBy({ left: direction === 'left' ? -distance : distance, behavior: 'smooth' });
  };

  const openRecentOrderMenu = (event, item) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.detail === 0 ? rect.left + rect.width / 2 : event.clientX;
    const y = event.detail === 0 ? rect.top + rect.height / 2 : event.clientY;
    setRecentOrderMenu({
      item,
      ...getRecentOrderPopupPosition(x, y, window.innerWidth, window.innerHeight)
    });
  };

  const handleRecentOrderAction = (action) => {
    const item = recentOrderMenu?.item;
    setRecentOrderMenu(null);
    if (!item) return;

    if (action === 'order') {
      if (!item.isAvailable || (item.quantity !== undefined && item.quantity !== null && Number(item.quantity) <= 0)) {
        setCartError('This item is currently sold out');
      } else {
        handleAddClick(item.menuId);
      }
      return;
    }

    if (action === 'wishlist') {
      if (!wishlistIds.has(item.menuId)) toggleWishlist(item);
      return;
    }

    setFilterType('All');
    setSearchTerm(item.menuName || '');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const card = document.getElementById(`menu-item-${item.menuId}`);
      card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card?.focus({ preventScroll: true });
    }));
  };

  const hasMoreMenuItems = visibleMenuCount < normalItems.length;

  const renderDishCard = (item, idx, isCombo = false) => {
    const qty = getCartQuantity(item.menuId);
    const itemAvailable = item.isAvailable !== false && (item.quantity === undefined || item.quantity === null || Number(item.quantity) > 0);
    return (
      <MenuItemCard
        key={item.menuId}
        item={item}
        quantity={qty}
        isWishlisted={wishlistIds.has(item.menuId)}
        onToggleWishlist={toggleWishlist}
        onAddToCart={handleAddClick}
        onUpdateQuantity={handleUpdateQuantity}
        isAvailable={itemAvailable}
        isRestaurantOpen={dynRestaurant ? dynRestaurant.isOpen : true}
        user={user}
        index={idx}
        isCombo={isCombo}
      />
    );
  };

  const renderRecentOrderCard = (item, idx) => {
    const dishDisplay = getMenuItemDisplayText(item);
    const rating = Number(item.rating ?? item.restaurant?.rating ?? dynRestaurant?.rating);
    const ratingLabel = Number.isFinite(rating) && rating > 0 ? rating.toFixed(1) : 'New';
    return (
      <button
        key={item.menuId}
        type="button"
        className="recent-order-card"
        style={{ animationDelay: `${idx * 0.05}s` }}
        onClick={(event) => openRecentOrderMenu(event, item)}
        aria-haspopup="menu"
        aria-expanded={recentOrderMenu?.item?.menuId === item.menuId}
        aria-label={`${dishDisplay.title}, ${ratingLabel} rating, ₹${item.price}. Open actions`}
      >
        <img
          src={item.imagePath || DEFAULT_DISH_IMAGE}
          alt=""
          loading="lazy"
          onError={(event) => {
            event.currentTarget.onerror = null;
            event.currentTarget.src = DEFAULT_DISH_IMAGE;
          }}
        />
        <span className="recent-order-card-overlay" aria-hidden="true"></span>
        <span className="recent-order-card-content">
          <span className="recent-order-card-name">{dishDisplay.title}</span>
          <span className="recent-order-card-meta">
            <span className="recent-order-card-rating"><Star size={12} fill="currentColor" aria-hidden="true" /> {ratingLabel}</span>
            <span className="recent-order-card-price">₹{item.price}</span>
          </span>
        </span>
      </button>
    );
  };

  const renderCombosSection = (props) => {
    if (combos.length === 0) return null;
    return (
      <div key="combos-section" style={{ marginBottom: '40px' }}>
        <div className="menu-section-header">
          <div className="menu-section-title-wrap">
            <Flame size={22} color="var(--brand-red)" fill="var(--brand-red)" />
            <h2 className="menu-section-title">{props.title || "Combos & Value Deals"}</h2>
          </div>
          <span className="menu-section-subtitle">{props.subtitle || "Perfect pairings at pocket-friendly prices"}</span>
        </div>
        <div className="menu-items-grid">
          {combos.map((item, idx) => renderDishCard(item, idx, true))}
        </div>
      </div>
    );
  };

  const renderDrinksSection = (props) => {
    if (drinks.length === 0) return null;
    return (
      <div key="drinks-section" style={{ marginBottom: '40px' }}>
        <div className="menu-section-header">
          <div className="menu-section-title-wrap">
            <h2 className="menu-section-title">{props.title || "Drinks & Beverages"}</h2>
          </div>
          <span className="menu-section-subtitle">{props.subtitle || "Refreshing beverages to accompany your meal"}</span>
        </div>
        <div className="menu-items-grid">
          {drinks.map((item, idx) => renderDishCard(item, idx, false))}
        </div>
      </div>
    );
  };

  const renderDessertsSection = (props) => {
    if (desserts.length === 0) return null;
    return (
      <div key="desserts-section" style={{ marginBottom: '40px' }}>
        <div className="menu-section-header">
          <div className="menu-section-title-wrap">
            <h2 className="menu-section-title">{props.title || "Desserts & Sweets"}</h2>
          </div>
          <span className="menu-section-subtitle">{props.subtitle || "Indulgent treats to satisfy your sweet tooth"}</span>
        </div>
        <div className="menu-items-grid">
          {desserts.map((item, idx) => renderDishCard(item, idx, false))}
        </div>
      </div>
    );
  };

  const renderNormalItemsSection = (props) => {
    if (normalItems.length === 0) return null;
    return (
      <div key="normal-items-section" style={{ marginBottom: '40px' }}>
        <div className="menu-section-header">
          <div className="menu-section-title-wrap">
            <h2 className="menu-section-title">{props.title || "Single Dishes"}</h2>
          </div>
          <span className="menu-section-subtitle">{props.subtitle || "Choose from our wide range of individual dishes"}</span>
        </div>
        <div className="menu-items-grid">
          {visibleNormalItems.map((item, idx) => renderDishCard(item, idx, false))}
        </div>
        {hasMoreMenuItems && (
          <div className="load-more-wrap" style={{ display: 'flex', justifyContent: 'center', marginTop: '24px' }}>
            <button type="button" className="load-more-btn" onClick={() => setVisibleMenuCount(count => count + MENU_PAGE_SIZE)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 24px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)', borderRadius: '12px', fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-secondary)', cursor: 'pointer', transition: 'all 0.25s var(--ease-premium)' }}
              onMouseEnter={e => { e.target.style.borderColor = 'var(--brand-red)'; e.target.style.color = 'var(--brand-red)'; e.target.style.background = 'rgba(247,55,79,0.03)'; }}
              onMouseLeave={e => { e.target.style.borderColor = ''; e.target.style.color = ''; e.target.style.background = ''; }}
            >
              Load more dishes ({normalItems.length - visibleMenuCount} left) <ArrowRight size={14} />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <style>{`
        /* ─────────────────────────────────────────────────────────────────────────────
           MENU THEME TOKENS: DISTINCT LIGHT & DARK MODE
           ───────────────────────────────────────────────────────────────────────────── */

        :root,
        [data-theme='dark'],
        .dark {
          --menu-bg-page: #111111;
          --menu-bg-card: #111111;
          --menu-bg-surface-sec: #0c0c0c;
          --menu-bg-surface-tri: #181818;
          --menu-text-primary: #FFFFFF;
          --menu-text-secondary: #858187;
          --menu-text-muted: #6F6B71;
          --menu-text-meta: #AAA6AB;
          --menu-border: rgba(255, 255, 255, 0.07);
          --menu-divider: rgba(255, 255, 255, 0.06);
          --menu-shadow: 0 14px 34px rgba(0, 0, 0, 0.22);
          --menu-shadow-hover: 0 18px 40px rgba(0, 0, 0, 0.29);
          --menu-btn-shadow-hover: 0 7px 17px rgba(247, 55, 79, 0.22);
          --menu-img-gradient: linear-gradient(90deg, transparent 58%, #111111 100%);
          --menu-wishlist-bg: #181818;
          --menu-wishlist-icon: #FFFFFF;
          --menu-wishlist-border: rgba(255, 255, 255, 0.09);
          --menu-category-bg: #0c0c0c;
          --menu-category-text: #9D999E;
          --menu-category-border: rgba(255, 255, 255, 0.08);
          --menu-skeleton-start: #111111;
          --menu-skeleton-mid: #1c1c1c;
          --menu-skeleton-end: #111111;
          --menu-group-bg: linear-gradient(135deg, #111111 0%, #0c0c0c 100%);
          --menu-group-border: rgba(255, 255, 255, 0.08);
          --menu-group-input-bg: rgba(255, 255, 255, 0.06);
          --menu-group-input-border: rgba(255, 255, 255, 0.12);
          --menu-group-item-bg: rgba(255, 255, 255, 0.03);
        }

        [data-theme='light'] {
          --menu-bg-page: #F5F3F0;
          --menu-bg-card: #FFFFFF;
          --menu-bg-surface-sec: #FAF9F7;
          --menu-bg-surface-tri: #F7F5F3;
          --menu-text-primary: #171518;
          --menu-text-secondary: #777279;
          --menu-text-muted: #969197;
          --menu-text-meta: #777279;
          --menu-border: rgba(20, 18, 20, 0.09);
          --menu-divider: rgba(20, 18, 20, 0.08);
          --menu-shadow: 0 12px 30px rgba(35, 30, 28, 0.10);
          --menu-shadow-hover: 0 16px 36px rgba(35, 30, 28, 0.14);
          --menu-btn-shadow-hover: 0 7px 17px rgba(247, 55, 79, 0.16);
          --menu-img-gradient: linear-gradient(90deg, transparent 58%, #FFFFFF 100%);
          --menu-wishlist-bg: #F7F5F3;
          --menu-wishlist-icon: #171518;
          --menu-wishlist-border: rgba(20, 18, 20, 0.09);
          --menu-category-bg: #FFFFFF;
          --menu-category-text: #777279;
          --menu-category-border: rgba(20, 18, 20, 0.09);
          --menu-skeleton-start: #F7F5F3;
          --menu-skeleton-mid: #E8E5DF;
          --menu-skeleton-end: #F7F5F3;
          --menu-group-bg: linear-gradient(135deg, #FFFFFF 0%, #FAF9F7 100%);
          --menu-group-border: rgba(20, 18, 20, 0.09);
          --menu-group-input-bg: rgba(20, 18, 20, 0.04);
          --menu-group-input-border: rgba(20, 18, 20, 0.10);
          --menu-group-item-bg: rgba(20, 18, 20, 0.03);
        }

        .menu-page-wrapper {
          background-color: var(--menu-bg-page);
          min-height: 100vh;
          width: 100%;
          transition: background-color 0.3s ease;
        }

        .menu-page-container {
          max-width: 1400px;
          width: 92%;
          margin: 0 auto;
          padding: 0 0 64px;
        }

        /* Smooth visual property transition */
        .menu-page-wrapper,
        .menu-page-container,
        .menu-dish-card,
        .combo-dish-card,
        .filter-pill,
        .heart-toggle-btn,
        .add-btn,
        .promise-card,
        .search-menu-wrapper input,
        .group-order-card,
        .no-data-dish,
        .recent-order-card,
        .recent-orders-rail-btn,
        .recent-order-popup,
        .recent-order-popup button {
          transition: background-color 0.3s ease, color 0.3s ease, border-color 0.3s ease, box-shadow 0.3s ease;
        }

        /* Dynamic Menu Section Styles */
        .menu-section-header {
          margin: 40px 0 24px;
          border-bottom: 2px solid var(--menu-divider);
          padding-bottom: 12px;
          position: relative;
        }
        .menu-section-header::after {
          content: '';
          position: absolute;
          bottom: -2px;
          left: 0;
          width: 60px;
          height: 2px;
          background: #F7374F;
        }
        .menu-section-title-wrap {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .menu-section-title {
          font-family: 'Outfit', sans-serif;
          font-size: 1.6rem;
          font-weight: 800;
          color: var(--menu-text-primary);
          margin: 0;
          letter-spacing: -0.3px;
        }
        .menu-section-subtitle {
          font-size: 0.85rem;
          color: var(--menu-text-secondary);
          margin-top: 2px;
          display: block;
        }

        .combo-dish-card {
          background: var(--menu-bg-card) !important;
          border: 1.5px solid rgba(247, 55, 79, 0.16) !important;
          box-shadow: var(--menu-shadow) !important;
        }
        .combo-dish-card:hover {
          border-color: rgba(247, 55, 79, 0.35) !important;
          box-shadow: var(--menu-shadow-hover) !important;
        }

        .restaurant-hero { position: relative; height: 340px; border-radius: 24px; overflow: hidden; margin-top: 24px; margin-bottom: 24px; box-shadow: var(--menu-shadow); }
        .slideshow-container { width: 100%; height: 100%; position: relative; }
        .hero-slide { position: absolute; inset: 0; opacity: 0; transition: opacity 1.2s ease-in-out; z-index: 1; }
        .hero-slide.active { opacity: 1; z-index: 2; }
        .hero-bg { width: 100%; height: 100%; object-fit: cover; }
        .hero-overlay { position: absolute; inset: 0; background: linear-gradient(to top, rgba(0,0,0,0.85) 15%, rgba(0,0,0,0.35) 100%); display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 24px 32px; color: white; z-index: 3; text-align: center; }
        .hero-overlay::before { content: ''; position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 80%, rgba(247,55,79,0.12) 0%, transparent 60%); }
        .hero-content-card { position: relative; max-width: 720px; width: 100%; }
        .hero-content-card h1 { font-family: 'Outfit', sans-serif; font-size: 2.5rem; font-weight: 800; margin: 0 0 8px; color: #fff; text-shadow: 0 2px 8px rgba(0,0,0,0.5); letter-spacing: -0.5px; }
        .hero-info-row { display: flex; align-items: center; justify-content: center; gap: 16px; font-size: 0.9rem; color: rgba(255,255,255,0.95); flex-wrap: wrap; margin-bottom: 12px; }
        .hero-info-item { display: flex; align-items: center; gap: 5px; }
        .hero-separator { color: rgba(255,255,255,0.45); }
        .cuisine-tag { font-size: 0.88rem; color: rgba(255,255,255,0.7); margin-bottom: 14px; }
        .promo-tag { display: inline-flex; align-items: center; gap: 6px; background: rgba(247,55,79,0.2); border: 1px solid rgba(247,55,79,0.35); padding: 6px 18px; border-radius: 20px; font-size: 0.82rem; font-weight: 700; color: #ffcbd1; }
        .slideshow-dots { position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%); display: flex; gap: 8px; z-index: 10; }
        .slideshow-dot { width: 8px; height: 8px; border-radius: 50%; background: rgba(255,255,255,0.4); border: none; cursor: pointer; transition: all 0.3s ease; }
        .slideshow-dot.active { background: #fff; transform: scale(1.3); box-shadow: 0 0 8px rgba(255,255,255,0.5); }
        .menu-controls-bar { position: relative; z-index: 200; display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 32px; flex-wrap: wrap; }
        .search-menu-wrapper { position: relative; flex: 1; min-width: 280px; }
        .search-menu-wrapper input { width: 100%; padding: 14px 16px 14px 46px; border: 1.5px solid var(--menu-border); border-radius: 14px; font-size: 0.95rem; outline: none; color: var(--menu-text-primary); background: var(--menu-bg-card); box-shadow: var(--menu-shadow); transition: all 0.25s var(--ease-premium); }
        .search-menu-wrapper input::placeholder { color: var(--menu-text-muted); }
        .search-menu-wrapper input:focus { border-color: #F7374F; box-shadow: 0 0 0 4px rgba(247,55,79,0.08); }
        .search-icon-pos { position: absolute; left: 16px; top: 50%; transform: translateY(-50%); color: var(--menu-text-muted); pointer-events: none; }
        .filter-sort-wrapper { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
        .menu-items-grid {
          display: flex;
          flex-direction: column;
          gap: 24px;
          width: 100%;
          max-width: 820px;
          margin: 0 auto;
        }

        .filter-pills { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .filter-pill {
          background: var(--menu-category-bg);
          color: var(--menu-category-text);
          border: 1px solid var(--menu-category-border);
          padding: 8px 18px;
          border-radius: 12px;
          font-size: 0.88rem;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.25s var(--ease-premium);
        }
        .filter-pill:hover:not(.active) {
          border-color: rgba(247, 55, 79, 0.35);
          color: var(--menu-text-primary);
        }
        .filter-pill.active {
          background: #F7374F !important;
          color: #FFFFFF !important;
          border-color: #F7374F !important;
          box-shadow: 0 4px 14px rgba(247, 55, 79, 0.25);
        }

        .recent-orders-header {
          margin-bottom: 16px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
        }
        .recent-orders-nav-group {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .recent-orders-nav-btns {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .recent-orders-rail-shell { position: relative; }
        .recent-orders-rail {
          display: flex;
          gap: 16px;
          overflow-x: auto;
          padding: 4px 4px 18px;
          scroll-padding-left: 4px;
          scroll-snap-type: x proximity;
          overscroll-behavior-x: contain;
          scrollbar-width: none;
          -webkit-overflow-scrolling: touch;
        }
        .recent-orders-rail::-webkit-scrollbar { display: none; }
        .recent-order-card {
          width: 130px;
          height: 130px;
          flex: 0 0 130px;
          padding: 0;
          border: 1px solid var(--menu-border);
          border-radius: 20px;
          position: relative;
          overflow: hidden;
          cursor: pointer;
          color: #fff;
          text-align: left;
          background: var(--menu-bg-card);
          box-shadow: var(--menu-shadow);
          scroll-snap-align: start;
          animation: cardFadeInUp 0.45s var(--ease-premium) both;
          transition: transform 0.25s var(--ease-premium), box-shadow 0.25s var(--ease-premium), border-color 0.25s ease;
        }
        .recent-order-card:hover {
          transform: translateY(-4px);
          border-color: rgba(247,55,79,0.45);
          box-shadow: var(--menu-shadow-hover);
        }
        .recent-order-card:focus-visible {
          outline: 3px solid #F7374F;
          outline-offset: 3px;
        }
        .recent-order-card.skeleton {
          background: linear-gradient(90deg, var(--menu-skeleton-start) 0%, var(--menu-skeleton-mid) 50%, var(--menu-skeleton-end) 100%);
          background-size: 200% 100%;
          animation: recentOrderSkeletonShimmer 1.5s infinite linear;
          cursor: default;
          pointer-events: none;
          border-color: var(--menu-border);
        }
        @keyframes recentOrderSkeletonShimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
        .recent-order-card > img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 0.45s var(--ease-premium);
        }
        .recent-order-card:hover > img { transform: scale(1.08); }
        .recent-order-card-overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(8,8,10,0.72) 0%, rgba(8,8,10,0.12) 46%, rgba(8,8,10,0.82) 100%);
        }
        .recent-order-card-content {
          position: absolute;
          inset: 0;
          z-index: 1;
          padding: 11px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }
        .recent-order-card-name {
          font: 800 0.86rem/1.15 'Outfit', sans-serif;
          text-shadow: 0 2px 5px rgba(0,0,0,0.65);
          display: -webkit-box;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 2;
          overflow: hidden;
        }
        .recent-order-card-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          font-size: 0.72rem;
          font-weight: 800;
          text-shadow: 0 2px 5px rgba(0,0,0,0.75);
        }
        .recent-order-card-rating {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          color: #ffe082;
        }
        .recent-order-card-price { color: #fff; }
        .recent-order-popup-layer {
          position: fixed;
          inset: 0;
          z-index: 5000;
        }
        .recent-order-popup {
          position: fixed;
          width: min(220px, calc(100vw - 16px));
          max-height: calc(100vh - 16px);
          overflow-y: auto;
          background: var(--menu-bg-card);
          border: 1px solid var(--menu-border);
          border-radius: var(--radius-lg);
          box-shadow: var(--menu-shadow-hover);
          animation: recentOrderPopupIn 0.16s ease-out both;
        }
        .recent-order-popup button {
          width: 100%;
          min-height: 48px;
          padding: 0 14px;
          border: 0;
          background: var(--menu-bg-card);
          color: var(--menu-text-primary);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          font: 700 0.86rem/1.2 inherit;
          text-align: left;
          cursor: pointer;
          transition: background 0.18s ease, color 0.18s ease;
        }
        .recent-order-popup button:not(:last-child) { border-bottom: 1px solid var(--menu-divider); }
        .recent-order-popup button:hover,
        .recent-order-popup button:focus-visible {
          background: rgba(247, 55, 79, 0.08);
          color: #F7374F;
          outline: none;
        }
        .recent-order-popup button svg { flex-shrink: 0; }
        @keyframes recentOrderPopupIn {
          from { opacity: 0; transform: translateY(5px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .recent-orders-rail-btn {
          width: 38px;
          height: 38px;
          border-radius: 50%;
          border: 1px solid var(--menu-border);
          background: var(--menu-bg-card);
          color: var(--menu-text-primary);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          box-shadow: var(--menu-shadow);
          transition: all 0.22s var(--ease-premium);
        }
        .recent-orders-rail-btn:hover,
        .recent-orders-rail-btn:focus-visible {
          box-shadow: var(--menu-shadow-hover);
          background: #F7374F;
          color: #FFFFFF;
          border-color: #F7374F;
          transform: scale(1.06);
          outline: 2px solid #F7374F;
          outline-offset: 2px;
        }
        .recent-orders-rail-btn:active {
          transform: scale(0.94);
        }
        .cart-bar-popup { position: fixed; bottom: 0; left: 0; right: 0; background: linear-gradient(135deg, var(--success), #4a9a32); color: #fff; padding: 16px 32px; display: flex; justify-content: space-between; align-items: center; z-index: 1000; box-shadow: 0 -4px 24px rgba(0,0,0,0.12); }
        .cart-bar-link { color: #fff; font-weight: 700; display: flex; align-items: center; gap: 6px; text-decoration: none; }
        .no-data-dish { grid-column: 1 / -1; text-align: center; padding: 64px 24px; color: var(--menu-text-secondary); border: 1.5px dashed var(--menu-border); border-radius: 20px; background: var(--menu-bg-card); }

        .zingbite-promise-section { margin-top: 64px; border-top: 1px solid var(--menu-divider); padding-top: 48px; }
        .promise-header { text-align: center; margin-bottom: 36px; }
        .promise-subtitle { font-size: 0.8rem; font-weight: 800; color: #F7374F; text-transform: uppercase; letter-spacing: 1px; }
        .promise-title { font-family: 'Outfit', sans-serif; font-size: 2.2rem; font-weight: 800; color: var(--menu-text-primary); margin: 6px 0 0; letter-spacing: -0.5px; }
        .promise-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 24px; margin-bottom: 20px; }
        .promise-card { background: var(--menu-bg-card); border: 1px solid var(--menu-border); border-radius: 20px; padding: 32px 24px; text-align: center; transition: all 0.3s var(--ease-premium); box-shadow: var(--menu-shadow); }
        .promise-card:hover { transform: translateY(-6px); box-shadow: var(--menu-shadow-hover); border-color: rgba(247,55,79,0.15); }
        .promise-icon-wrapper { width: 56px; height: 56px; border-radius: 16px; background: rgba(247,55,79,0.08); color: #F7374F; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px; transition: transform 0.3s ease; }
        .promise-card:hover .promise-icon-wrapper { transform: scale(1.1) rotate(-4deg); }
        .promise-card h3 { font-family: 'Outfit', sans-serif; font-size: 1.2rem; font-weight: 700; color: var(--menu-text-primary); margin: 0 0 10px; }
        .promise-card p { font-size: 0.88rem; color: var(--menu-text-secondary); line-height: 1.6; margin: 0; }

        .skeleton {
          background: linear-gradient(90deg, var(--menu-skeleton-start) 0%, var(--menu-skeleton-mid) 50%, var(--menu-skeleton-end) 100%);
          background-size: 200% 100%;
          animation: skeletonShimmer 1.5s infinite linear;
        }
        @keyframes skeletonShimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }

        .dish-card-wishlist-wrap {
          position: absolute;
          top: 8px;
          right: 8px;
          z-index: 15;
        }
        .heart-toggle-btn {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: var(--menu-wishlist-bg);
          border: 1px solid var(--menu-wishlist-border);
          color: var(--menu-wishlist-icon);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
          transition: transform 0.25s var(--ease-premium), background-color 0.3s ease, border-color 0.3s ease;
        }
        .heart-toggle-btn:hover {
          transform: scale(1.1);
          border-color: rgba(247, 55, 79, 0.35);
        }
        .heart-toggle-btn:active {
          transform: scale(0.9);
        }
        .heart-toggle-btn.active {
          background: var(--menu-wishlist-bg);
          color: #F7374F;
          border-color: rgba(247, 55, 79, 0.4);
        }
        .heart-toggle-btn svg {
          transition: all 0.25s var(--ease-premium);
        }

        /* Collaborative Dining Layout & Components */
        .menu-content-layout {
          display: flex;
          gap: 32px;
          align-items: flex-start;
          margin-top: 8px;
        }
        .menu-main-column {
          flex: 1;
          min-width: 0;
        }
        .menu-sidebar-column {
          width: 360px;
          flex-shrink: 0;
          position: sticky;
          top: 100px;
          z-index: 100;
        }
        @media (max-width: 992px) {
          .menu-content-layout {
            flex-direction: column;
            gap: 24px;
          }
          .menu-sidebar-column {
            width: 100%;
            position: static;
          }
        }

        .group-order-card {
          background: linear-gradient(135deg, #1e1e2f 0%, #11111d 100%);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 24px;
          padding: 24px;
          color: #fff;
          box-shadow: 0 12px 40px rgba(0, 0, 0, 0.15);
          margin-bottom: 24px;
          font-family: 'Outfit', sans-serif;
          position: relative;
          overflow: hidden;
        }
        .group-order-card::before {
          content: '';
          position: absolute;
          top: -50%;
          left: -50%;
          width: 200%;
          height: 200%;
          background: radial-gradient(circle, rgba(247, 55, 79, 0.08) 0%, transparent 60%);
          pointer-events: none;
        }
        .group-header {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 18px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          padding-bottom: 12px;
        }
        .group-title {
          font-size: 1.25rem;
          font-weight: 800;
          letter-spacing: -0.3px;
          background: linear-gradient(90deg, #ff8a9a, #f7374f);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        .group-badge {
          background: rgba(247, 55, 79, 0.15);
          color: #ffcbd1;
          font-size: 0.72rem;
          font-weight: 800;
          padding: 3px 8px;
          border-radius: 6px;
          text-transform: uppercase;
        }
        .group-action-section {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .group-input-group {
          display: flex;
          gap: 8px;
        }
        .group-input {
          flex: 1;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 12px;
          padding: 10px 14px;
          color: #fff;
          font-size: 0.9rem;
          outline: none;
          transition: all 0.2s;
        }
        .group-input:focus {
          border-color: #F7374F;
          background: rgba(255, 255, 255, 0.1);
        }
        .group-btn {
          padding: 10px 18px;
          border-radius: 12px;
          font-weight: 700;
          font-size: 0.9rem;
          cursor: pointer;
          transition: all 0.25s var(--ease-premium);
          border: none;
        }
        .group-btn-primary {
          background: linear-gradient(135deg, #F7374F, #d42d42);
          color: #fff;
          box-shadow: 0 4px 14px rgba(247, 55, 79, 0.25);
        }
        .group-btn-primary:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 6px 20px rgba(247, 55, 79, 0.35);
        }
        .group-btn-secondary {
          background: rgba(255, 255, 255, 0.08);
          color: #fff;
          border: 1px solid rgba(255, 255, 255, 0.12);
        }
        .group-btn-secondary:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.15);
        }
        .group-btn-danger {
          background: rgba(220, 53, 69, 0.15);
          color: #ff9da6;
          border: 1px solid rgba(220, 53, 69, 0.3);
        }
        .group-btn-danger:hover:not(:disabled) {
          background: rgba(220, 53, 69, 0.25);
        }
        .group-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
          transform: none !important;
          box-shadow: none !important;
        }
        .room-code-display {
          background: rgba(255, 255, 255, 0.04);
          border: 1px dashed rgba(255, 255, 255, 0.2);
          border-radius: 12px;
          padding: 12px;
          text-align: center;
          margin-bottom: 16px;
        }
        .room-code-label {
          font-size: 0.75rem;
          color: rgba(255, 255, 255, 0.5);
          text-transform: uppercase;
          letter-spacing: 0.5px;
          margin-bottom: 4px;
        }
        .room-code-value {
          font-size: 1.5rem;
          font-weight: 800;
          letter-spacing: 2px;
          color: #ffcbd1;
        }
        .participants-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-bottom: 20px;
        }
        .participant-item {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.88rem;
          color: rgba(255, 255, 255, 0.85);
          background: rgba(255, 255, 255, 0.03);
          padding: 6px 12px;
          border-radius: 8px;
        }
        .participant-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #4bcf56;
          box-shadow: 0 0 8px #4bcf56;
        }
        .participant-host-tag {
          font-size: 0.65rem;
          font-weight: 800;
          background: #ffb703;
          color: #000;
          padding: 2px 5px;
          border-radius: 4px;
          margin-left: auto;
          text-transform: uppercase;
        }
        .group-cart-section {
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          padding-top: 16px;
          margin-bottom: 20px;
        }
        .group-cart-title {
          font-size: 1rem;
          font-weight: 700;
          color: rgba(255, 255, 255, 0.9);
          margin-bottom: 12px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .group-cart-empty {
          font-size: 0.85rem;
          color: rgba(255, 255, 255, 0.4);
          text-align: center;
          padding: 16px 0;
        }
        .group-cart-item {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
          font-size: 0.85rem;
          margin-bottom: 10px;
          background: rgba(255, 255, 255, 0.02);
          padding: 8px 12px;
          border-radius: 8px;
        }
        .group-cart-item-name {
          font-weight: 600;
          color: #fff;
        }
        .group-cart-item-meta {
          font-size: 0.75rem;
          color: rgba(255, 255, 255, 0.5);
          margin-top: 2px;
        }
        .group-cart-item-price {
          font-weight: 700;
          color: #ffcbd1;
          text-align: right;
          flex-shrink: 0;
        }
        .group-cart-total {
          display: flex;
          justify-content: space-between;
          font-weight: 800;
          font-size: 1rem;
          color: #fff;
          margin-top: 12px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          padding-top: 12px;
        }
        .group-error-msg {
          color: #ff9da6;
          font-size: 0.8rem;
          margin-top: 8px;
          display: flex;
          align-items: center;
          gap: 4px;
        }

        /* Animations & Modals */
        @keyframes cardFadeInUp {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideIn {
          from { opacity: 0; transform: translateX(40px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .animate-card {
          animation: cardFadeInUp 0.45s cubic-bezier(0.16, 1, 0.3, 1) both;
        }

        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.6);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 2000;
          animation: fadeIn 0.25s ease-out both;
        }
        .modal-content {
          background: var(--menu-bg-card);
          border: 1px solid var(--menu-border);
          padding: 36px;
          border-radius: 24px;
          max-width: 420px;
          width: 90%;
          box-shadow: var(--menu-shadow-hover);
          text-align: center;
          color: var(--menu-text-primary);
        }
        .modal-icon {
          width: 64px;
          height: 64px;
          border-radius: 50%;
          background: rgba(247,55,79,0.08);
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 20px;
        }
        .modal-title {
          font-size: 1.3rem;
          font-family: 'Outfit', sans-serif;
          font-weight: 700;
          margin: 0 0 10px;
          color: var(--menu-text-primary);
        }
        .modal-desc {
          color: var(--menu-text-secondary);
          font-size: 0.95rem;
          line-height: 1.6;
          margin: 0;
        }
        .modal-actions {
          display: flex;
          gap: 12px;
          margin-top: 24px;
        }
        .modal-btn-outline {
          flex: 1;
          padding: 13px;
          background: transparent;
          border: 1.5px solid var(--menu-border);
          color: var(--menu-text-primary);
          font-weight: 600;
          font-family: inherit;
          font-size: 0.9rem;
          border-radius: 12px;
          cursor: pointer;
          transition: all 0.25s var(--ease-premium);
        }
        .modal-btn-outline:hover {
          border-color: #F7374F;
          color: #F7374F;
        }
        .modal-btn-primary {
          flex: 2;
          padding: 13px;
          background: linear-gradient(135deg, #F7374F, #d42d42);
          color: #fff;
          border: none;
          font-weight: 700;
          font-family: inherit;
          font-size: 0.9rem;
          border-radius: 12px;
          cursor: pointer;
          box-shadow: 0 4px 14px rgba(247,55,79,0.25);
          transition: all 0.25s var(--ease-premium);
        }
        .modal-btn-primary:hover {
          transform: translateY(-1px);
          box-shadow: 0 6px 20px rgba(247,55,79,0.35);
        }

        @media (max-width: 992px) { .menu-items-grid { gap: 20px; } }
        @media (max-width: 768px) {
          .restaurant-hero { height: auto; min-height: 280px; }
          .hero-content-card h1 { font-size: 1.8rem; }
          .menu-controls-bar { flex-direction: column; align-items: stretch; }
          .search-menu-wrapper { width: 100%; }
          .filter-sort-wrapper { justify-content: space-between; width: 100%; }
          .filter-pills { flex: 1; justify-content: center; }
          .filter-pill { flex: 1; }
          .sort-dropdown { margin-left: auto; }
        }
        @media (max-width: 576px) {
          .hero-content-card h1 { font-size: 1.5rem; }
          .recent-orders-rail { padding: 8px 50px 16px; scroll-padding-left: 50px; }
          .recent-order-card { width: 118px; height: 118px; flex-basis: 118px; border-radius: 18px; }
          .recent-orders-rail-btn { width: 38px; height: 38px; }
          .filter-sort-wrapper { align-items: stretch; }
        }
        @media (prefers-reduced-motion: reduce) {
          .recent-order-card,
          .recent-order-card > img,
          .recent-order-popup,
          .menu-dish-card,
          .animate-card { animation: none; transition: none; }
        }
      `}</style>

      <div className="menu-page-wrapper">
        <div className="menu-page-container page-enter">
        <div className="restaurant-hero">
          <div className="slideshow-container">
            {slides.map((slide, idx) => (
              <div key={idx} className={`hero-slide ${idx === currentSlide ? 'active' : ''}`}>
                <img src={slide} alt={restName} className="hero-bg" />
              </div>
            ))}
          </div>
          <div className="hero-overlay">
            <div className="hero-content-card">
              <h1 style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
                {restName}
                {dynRestaurant && !dynRestaurant.isOpen && (
                  <span className="closed-badge-header" style={{
                    fontSize: '1rem',
                    background: 'var(--danger)',
                    color: 'white',
                    padding: '4px 12px',
                    borderRadius: '8px',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
                  }}>
                    Closed
                  </span>
                )}
              </h1>
              <div className="hero-info-row">
                <span className="hero-info-item"><Star size={14} fill="#ffb703" color="#ffb703" /> <strong>4.2</strong> (100+)</span>
                <span className="hero-separator">|</span>
                <span className="hero-info-item"><Clock size={14} /> {restDelivery}</span>
                <span className="hero-separator">|</span>
                <span className="hero-info-item"><MapPin size={14} /> {restAddress}</span>
              </div>
              <p className="cuisine-tag">Cuisines: <strong>{restCuisine}</strong></p>
              <div className="promo-tag"><Flame size={14} /> ZINGBITE50: 50% OFF up to &#8377;100</div>
            </div>
          </div>
          <div className="slideshow-dots">
            {slides.map((_, idx) => (
              <button key={idx} className={`slideshow-dot ${idx === currentSlide ? 'active' : ''}`} onClick={() => setCurrentSlide(idx)} />
            ))}
          </div>
        </div>

        <div className="menu-controls-bar">
          <div className="search-menu-wrapper">
            <Search size={18} className="search-icon-pos" />
            <input type="text" placeholder="Search dishes..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
          </div>
          <div className="filter-sort-wrapper">
            <div className="filter-pills filter-chip-group" aria-label="Diet filters">
              <button type="button" className={`filter-pill filter-chip ${filterType === 'All' ? 'active' : ''}`} aria-pressed={filterType === 'All'} onClick={() => setFilterType('All')}>All</button>
              <button type="button" className={`filter-pill filter-chip ${filterType === 'Veg' ? 'active' : ''}`} aria-pressed={filterType === 'Veg'} onClick={() => setFilterType('Veg')}>Veg</button>
              <button type="button" className={`filter-pill filter-chip ${filterType === 'NonVeg' ? 'active' : ''}`} aria-pressed={filterType === 'NonVeg'} onClick={() => setFilterType('NonVeg')}>Non-Veg</button>
            </div>
            <SortDropdown value={sortBy} onChange={setSortBy} options={MENU_SORT_OPTIONS} ariaLabel="Sort menu items" />
          </div>
        </div>

        <div className="menu-content-layout">
          <div className="menu-main-column">
            {isMenuLoading ? (
              <div className="menu-items-grid">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} style={{ height: '370px', borderRadius: '48px' }} className="skeleton animate-card" />
                ))}
              </div>
            ) : sortedList.length > 0 ? (
              sortedSections.map(section => {
                if (section.id === 'menu_combos') {
                  return renderCombosSection(section.props);
                }
                if (section.id === 'menu_drinks') {
                  return renderDrinksSection(section.props);
                }
                if (section.id === 'menu_desserts') {
                  return renderDessertsSection(section.props);
                }
                if (section.id === 'menu_normal_items') {
                  return renderNormalItemsSection(section.props);
                }
                return null;
              })
            ) : (
              <div className="no-data-dish">
                <p style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>No dishes found</p>
                <p style={{ margin: '8px 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Try adjusting your search or filter.</p>
              </div>
            )}

            {((recentOrdersLoading && user) || (!recentOrdersLoading && recentOrderItems.length > 0)) && (
              <div className="animate-card" style={{ marginTop: '56px' }}>
                <div className="recent-orders-header">
                  <h2 className="promise-title" style={{ fontSize: '1.8rem', margin: 0 }}>Recently Ordered</h2>
                  <div className="recent-orders-nav-group">
                    {recentOrdersLoading ? (
                      <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Loading recent picks...</span>
                    ) : recentOrderItems.length > 0 ? (
                      <div className="recent-orders-nav-btns">
                        <button
                          type="button"
                          className="recent-orders-rail-btn left"
                          onClick={() => scrollRecentOrders('left')}
                          aria-label="Scroll recently ordered items left"
                        >
                          <ChevronLeft size={20} />
                        </button>
                        <button
                          type="button"
                          className="recent-orders-rail-btn right"
                          onClick={() => scrollRecentOrders('right')}
                          aria-label="Scroll recently ordered items right"
                        >
                          <ChevronRight size={20} />
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="recent-orders-rail-shell">
                  {recentOrdersLoading ? (
                    <div className="recent-orders-rail" aria-label="Loading recently ordered items">
                      {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="recent-order-card skeleton" aria-hidden="true" />
                      ))}
                    </div>
                  ) : (
                    <div ref={recentOrdersRailRef} className="recent-orders-rail" aria-label="Recently ordered items">
                      {recentOrderItems.map((item, idx) => renderRecentOrderCard(item, idx))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {restaurantId && <ReviewsSection restaurantId={restaurantId} />}
          </div>

          <div className="menu-sidebar-column">
            <div className="group-order-card">
              <div className="group-header">
                <span className="group-title">Collaborative Dining</span>
                <span className="group-badge">Real-Time</span>
              </div>

              {!groupRoom ? (
                <div className="group-action-section">
                  <p style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.7)', margin: '0 0 12px', lineHeight: 1.5 }}>
                    Order with friends or family! Create a room, share the code, and build a combined cart in real-time.
                  </p>
                  <button className="group-btn group-btn-primary" onClick={handleCreateGroupRoom}>
                    Create Group Order
                  </button>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '8px 0' }}>
                    <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.1)' }}></div>
                    <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase' }}>or</span>
                    <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.1)' }}></div>
                  </div>
                  <div className="group-input-group">
                    <input
                      type="text"
                      placeholder="Enter Room Code"
                      className="group-input"
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                    />
                    <button className="group-btn group-btn-secondary" onClick={handleJoinGroupRoom}>
                      Join
                    </button>
                  </div>
                  {groupError && (
                    <div className="group-error-msg">
                      <AlertCircle size={14} />
                      <span>{groupError}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <div className="room-code-display">
                    <div className="room-code-label">Room Access Code</div>
                    <div className="room-code-value">{groupRoom.roomCode}</div>
                  </div>

                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.5)', marginBottom: '8px', fontWeight: 600 }}>
                      Participants ({groupRoom.participants?.length || 0})
                    </div>
                    <div className="participants-list">
                      {groupRoom.participants?.map((p, idx) => (
                        <div key={idx} className="participant-item">
                          <span className="participant-dot"></span>
                          <span>{p.username || 'User'}</span>
                          {p.userId === groupRoom.hostId && (
                            <span className="participant-host-tag">Host</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="group-cart-section">
                    <div className="group-cart-title">
                      <span>Shared Cart</span>
                      <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)' }}>
                        {groupCartItems.reduce((acc, item) => acc + item.quantity, 0)} item(s)
                      </span>
                    </div>

                    {groupCartItems.length === 0 ? (
                      <div className="group-cart-empty">
                        No items added yet. Start adding items from the menu!
                      </div>
                    ) : (
                      <>
                        <div style={{ maxHeight: '240px', overflowY: 'auto', paddingRight: '4px' }}>
                          {groupCartItems.map((item, idx) => (
                            <div key={idx} className="group-cart-item">
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div className="group-cart-item-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {item.itemName}
                                </div>
                                <div className="group-cart-item-meta">
                                  Qty: {item.quantity} • {item.userName}
                                </div>
                              </div>
                              <div className="group-cart-item-price">
                                &#8377;{item.price * item.quantity}
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="group-cart-total">
                          <span>Subtotal</span>
                          <span>&#8377;{groupCartTotal}</span>
                        </div>
                      </>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {user?.userID === groupRoom.hostId ? (
                      <button
                        className="group-btn group-btn-primary"
                        onClick={handleCheckoutGroupRoom}
                        disabled={groupCartItems.length === 0}
                      >
                        Checkout Group Order
                      </button>
                    ) : (
                      <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.5)', textAlign: 'center', paddingBottom: '6px' }}>
                        Waiting for host to checkout...
                      </div>
                    )}
                    <button className="group-btn group-btn-danger" onClick={handleLeaveGroupRoom}>
                      Leave Room
                    </button>
                  </div>
                  {groupError && (
                    <div className="group-error-msg">
                      <AlertCircle size={14} />
                      <span>{groupError}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="zingbite-promise-section">
          <div className="promise-header">
            <span className="promise-subtitle">WHY ORDER FROM US?</span>
            <h2 className="promise-title">The ZingBite Promise</h2>
          </div>
          <div className="promise-grid">
            <div className="promise-card">
              <div className="promise-icon-wrapper"><Flame size={24} /></div>
              <h3>Gourmet Selection</h3>
              <p>We partner only with top-rated local kitchens to bring you handpicked culinary creations.</p>
            </div>
            <div className="promise-card">
              <div className="promise-icon-wrapper"><Clock size={24} /></div>
              <h3>Superfast Delivery</h3>
              <p>Smart route optimization and live telemetry tracking ensure your food arrives hot and fresh.</p>
            </div>
            <div className="promise-card">
              <div className="promise-icon-wrapper"><MapPin size={24} /></div>
              <h3>Live Telemetry Tracking</h3>
              <p>Follow your rider live on an interactive map from our kitchen to your doorstep.</p>
            </div>
          </div>
        </div>
      </div>
    </div>

      {recentOrderMenu && createPortal(
        <div className="recent-order-popup-layer" onClick={() => setRecentOrderMenu(null)}>
          <div
            className="recent-order-popup"
            role="menu"
            aria-label={`Actions for ${recentOrderMenu.item.menuName}`}
            style={{ left: recentOrderMenu.left, top: recentOrderMenu.top }}
            onClick={(event) => event.stopPropagation()}
          >
            <button type="button" role="menuitem" autoFocus onClick={() => handleRecentOrderAction('order')}>
              <span>Order Again</span>
              <RefreshCw size={17} aria-hidden="true" />
            </button>
            <button type="button" role="menuitem" onClick={() => handleRecentOrderAction('wishlist')}>
              <span>Add to Wishlist</span>
              <Heart size={17} aria-hidden="true" />
            </button>
            <button type="button" role="menuitem" onClick={() => handleRecentOrderAction('details')}>
              <span>View Details</span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>,
        document.body
      )}

      {cartError && createPortal(
        <div style={{
          position: 'fixed', top: '80px', right: '24px', zIndex: 3000,
          background: '#fff', border: '1.5px solid var(--danger)',
          borderRadius: '12px', padding: '14px 20px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
          display: 'flex', alignItems: 'center', gap: '10px',
          animation: 'slideIn 0.3s ease-out',
          maxWidth: '380px'
        }}>
          <AlertTriangle size={18} color="var(--danger)" />
          <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>{cartError}</span>
          <button type="button" onClick={() => setCartError(null)} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'var(--text-muted)', marginLeft: '4px', padding: '2px'
          }}>✕</button>
        </div>,
        document.body
      )}

      {!groupRoom && cart && cart.itemCount > 0 && createPortal(
        <div className="cart-bar-popup slide-up">
          <span style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShoppingBag size={18} /> {cart.itemCount} item{cart.itemCount > 1 ? 's' : ''} in cart
          </span>
          <Link to="/cart" className="cart-bar-link">VIEW CART <ArrowRight size={18} /></Link>
        </div>,
        document.body
      )}

      {conflictPopup && createPortal(
        <div className="modal-overlay" onClick={() => setConflictPopup(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-icon"><AlertCircle size={32} color="var(--brand-red)" /></div>
            <h3 className="modal-title">Items from another restaurant</h3>
            <p className="modal-desc">Your cart contains items from a different restaurant. Start fresh to add items from this one?</p>
            <div className="modal-actions">
              <button type="button" className="modal-btn-outline" onClick={() => setConflictPopup(null)}>Cancel</button>
              <button type="button" className="modal-btn-primary" onClick={() => clearAndAdd(conflictPopup.itemId, conflictPopup.quantity)}>Start Fresh</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default Menu;
