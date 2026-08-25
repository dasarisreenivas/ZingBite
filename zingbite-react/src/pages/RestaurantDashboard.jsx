import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { useNavigate, useSearchParams } from 'react-router-dom';
import ZingBiteInlineLoader from '../components/loader/ZingBiteInlineLoader';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bot,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronRight,
  CircleDot,
  ClipboardList,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Flame,
  IndianRupee,
  Layers,
  Leaf,
  Loader,
  LogOut,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Plus,
  RefreshCcw,
  Search,
  Send,
  Sparkles,
  Star,
  Store,
  Tag,
  Timer,
  Trash2,
  TrendingUp,
  Upload,
  UserCheck,
  Users,
  Utensils,
  X,
  Zap
} from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import useSSE from '../hooks/useSSE';
import ChatWidget from '../components/ChatWidget';
import {
  normalizeAadhaar,
  normalizeFssaiLicense,
  normalizeGstin,
  normalizeMobile,
  validatePartnerApplication
} from '../utils/applicationValidation';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/base-ui/table';
import { AnimatedSearchBar } from '../components/ui/AnimatedSearchBar';

const RESTAURANT_DASHBOARD_PAGE_SIZE = 6;
const FALLBACK_RESTAURANT_IMAGE = 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=2070&auto=format&fit=crop';

const EMPTY_ONBOARD_FORM = {
  name: '',
  owner: '',
  email: '',
  phone: '',
  city: '',
  cuisine: '',
  address: '',
  deliveryTime: '30 mins',
  imagePath: '',
  licenseNo: '',
  aadhaarNo: '',
  gstNo: ''
};

const MENU_CATEGORIES = [
  'Biryani',
  'Burger',
  'Pizza',
  'Chinese',
  'Indian',
  'Deserts',
  'Healthy',
  'Pasta',
  'Sandwhich',
  'Sushi',
  'Breakfast',
  'Mexican',
  'Thai'
];

const EMPTY_MENU_ITEM_FORM = {
  itemName: '',
  description: '',
  price: '',
  quantity: '',
  serves: '',
  preparationTime: '',
  category: '',
  foodType: 'veg'
};

const EMPTY_DISH_FORM = {
  name: '',
  price: '',
  quantity: '50',
  serves: '1',
  preparationTime: '20',
  category: 'Main Course',
  dietType: 'veg',
  foodType: 'veg',
  description: '',
  imagePath: '',
  isAvailable: true
};

const EMPTY_COMBO_FORM = {
  name: '',
  price: '',
  serves: '2',
  preparationTime: '30',
  foodType: 'non-veg',
  description: '',
  imagePath: '',
  menuIds: []
};

const ORDER_FILTERS = [
  'All',
  'Placed',
  'Accepted',
  'Preparing',
  'Ready for Pickup',
  'Out for Delivery',
  'Delivered'
];

const ORDER_STEPS = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
  'DELIVERED'
];

const STATUS_SUMMARY = [
  { key: 'PLACED', label: 'Placed' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'PREPARING', label: 'Cooking' },
  { key: 'READY_FOR_PICKUP', label: 'Ready' },
  { key: 'OUT_FOR_DELIVERY', label: 'Dispatch' },
  { key: 'DELIVERED', label: 'Delivered' }
];

const getNormalizedStatus = (status) => {
  if (!status) return '';
  return status.trim().toUpperCase().replace(/[\s-]+/g, '_');
};

const getStatusClass = (status) => {
  const normalized = getNormalizedStatus(status);
  if (normalized === 'READY_FOR_PICKUP' || normalized === 'WAITING_TO_DISPATCH') return 'ready';
  if (normalized === 'OUT_FOR_DELIVERY' || normalized === 'PICKED_UP') return 'dispatch';
  return normalized.toLowerCase() || 'unknown';
};

const formatStatus = (status) => {
  const normalized = getNormalizedStatus(status);
  if (!normalized) return 'Unknown';
  return normalized
    .split('_')
    .map(part => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
};

const getNextAction = (status) => {
  switch (getNormalizedStatus(status)) {
    case 'PLACED':
      return { label: 'Accept', nextStatus: 'ACCEPTED' };
    case 'ACCEPTED':
      return { label: 'Start Cooking', nextStatus: 'PREPARING' };
    case 'PREPARING':
      return { label: 'Mark Ready', nextStatus: 'READY_FOR_PICKUP' };
    default:
      return null;
  }
};

const getStepIndex = (status) => {
  const normalized = getNormalizedStatus(status);
  if (normalized === 'WAITING_TO_DISPATCH') return ORDER_STEPS.indexOf('READY_FOR_PICKUP');
  return ORDER_STEPS.indexOf(normalized);
};

const getMenuName = (item) => item?.menuName || item?.name || 'Untitled dish';
const getMenuType = (item) => (item?.itemType || item?.type || 'ITEM').toUpperCase();
const FOOD_TYPE_OPTIONS = [
  { id: 'veg', label: 'Veg' },
  { id: 'non-veg', label: 'Non-Veg' },
  { id: 'beverage', label: 'Beverage' }
];

function FoodTypeSymbol({ type }) {
  const normalized = (type || 'veg').toLowerCase();
  return (
    <span className={`ra-diet-symbol is-${normalized}`} aria-hidden="true">
      <span className="ra-diet-dot" />
    </span>
  );
}

function FoodTypeBadge({ type }) {
  const normalized = (type || 'veg').toLowerCase();
  const label = normalized === 'non-veg' ? 'Non-Veg' : normalized === 'beverage' ? 'Beverage' : 'Veg';
  return (
    <div className="ra-table-foodtype-plain">
      <FoodTypeSymbol type={normalized} />
      <span className="ra-table-foodtype-text">{label}</span>
    </div>
  );
}

const getMenuFoodType = (item) => {
  if (!item) return 'veg';
  const val = String(item?.foodType || (item?.isVeg === true ? 'veg' : item?.isVeg === false ? 'non-veg' : '') || '').toLowerCase().trim();
  if (val === 'nonveg' || val === 'non-veg' || val === 'non_veg') return 'non-veg';
  if (val === 'beverage' || val === 'drink') return 'beverage';
  return 'veg';
};
const getMenuAvailable = (item) => {
  const stockQty = item?.quantity !== undefined && item?.quantity !== null ? Number(item.quantity) : 50;
  if (stockQty <= 0) return false;
  return item?.isAvailable ?? item?.available ?? true;
};
const getCuisine = (restaurant) => restaurant?.cusineType || restaurant?.cuisineType || 'Cuisine not set';
const money = (value) => Number(value || 0).toFixed(2);

const playToneNotification = (type) => {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(type === 'new' ? 740 : 540, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  } catch (err) {
    console.warn('[RestaurantDashboard] Notification tone blocked:', err);
  }
};

const EmptyState = ({ icon: Icon = AlertCircle, title, body }) => (
  <div className="ra-empty-state">
    <Icon size={24} />
    <h3>{title}</h3>
    {body && <p>{body}</p>}
  </div>
);

const OrderProgress = ({ status }) => {
  const normalized = getNormalizedStatus(status);
  if (normalized === 'CANCELLED') {
    return (
      <div className="ra-order-cancelled">
        <AlertCircle size={16} />
        Cancelled
      </div>
    );
  }

  const activeIndex = getStepIndex(status);

  return (
    <div className="ra-progress">
      {ORDER_STEPS.map((step, index) => {
        const isDone = activeIndex >= index;
        return (
          <div className={`ra-progress-step ${isDone ? 'is-done' : ''}`} key={step}>
            <span>{isDone ? <CheckCircle2 size={13} /> : index + 1}</span>
            <small>{formatStatus(step)}</small>
          </div>
        );
      })}
    </div>
  );
};

const SalesTrend = ({ data }) => {
  const points = Array.isArray(data) ? data : [];
  const maxRevenue = Math.max(...points.map(point => Number(point.revenue) || 0), 1);

  return (
    <section className="ra-panel">
      <div className="ra-section-title">
        <BarChart3 size={18} />
        <div>
          <h2>Sales Trend</h2>
          <p>Last 7 delivered-sales entries</p>
        </div>
      </div>

      {points.length === 0 ? (
        <EmptyState icon={BarChart3} title="No sales yet" body="Delivered orders will appear here." />
      ) : (
        <div className="ra-bar-chart">
          {points.map((point, index) => {
            const revenue = Number(point.revenue) || 0;
            const height = Math.max(8, (revenue / maxRevenue) * 100);
            return (
              <div className="ra-bar-slot" key={`${point.date}-${index}`}>
                <div className="ra-bar-label">Rs {money(revenue)}</div>
                <div className="ra-bar-track">
                  <div className="ra-bar-fill" style={{ height: `${height}%` }} />
                </div>
                <small>{String(point.date || '').split(',')[0]}</small>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

const BestsellingItems = ({ items }) => {
  const rows = Array.isArray(items) ? items : [];
  const maxQty = Math.max(...rows.map(item => Number(item.quantity) || 0), 1);

  return (
    <section className="ra-panel">
      <div className="ra-section-title">
        <ChefHat size={18} />
        <div>
          <h2>Best Sellers</h2>
          <p>Top delivered dishes</p>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={ChefHat} title="No best sellers yet" body="Completed orders will build this list." />
      ) : (
        <div className="ra-ranked-list">
          {rows.map((item, index) => (
            <div className="ra-ranked-row" key={`${item.name}-${index}`}>
              <div>
                <strong>{item.name}</strong>
                <span>{item.quantity} portions</span>
              </div>
              <div className="ra-rank-meter">
                <span style={{ width: `${((Number(item.quantity) || 0) / maxQty) * 100}%` }} />
              </div>
              <b>Rs {money(item.revenue)}</b>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

const RestaurantDashboard = () => {
  const { user, logout, loading: authLoading } = useContext(AuthContext);
  const { showAlert } = useModal();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');

  const [activeTab, setActiveTab] = useState(() => {
    if (tabParam === 'menu' || tabParam === 'analytics' || tabParam === 'ai-ops') return tabParam;
    if (tabParam === 'stock_requests' || tabParam === 'quantity_requests' || tabParam === 'quantityrequests' || tabParam === 'quantity-requests') return 'stock_requests';
    return 'orders';
  });

  useEffect(() => {
    if (tabParam) {
      if (['orders', 'menu', 'analytics', 'ai-ops'].includes(tabParam)) {
        setActiveTab(tabParam);
      } else if (['stock_requests', 'quantity_requests', 'quantityrequests', 'quantity-requests'].includes(tabParam)) {
        setActiveTab('stock_requests');
      }
    } else {
      setActiveTab('orders');
    }
  }, [tabParam]);

  const handleTabChange = useCallback((tabId) => {
    setActiveTab(tabId);
    setSearchParams({ tab: tabId }, { replace: true });
  }, [setSearchParams]);
  const [activeChatOrderId, setActiveChatOrderId] = useState(null);
  const [data, setData] = useState({ restaurant: null, menu: [], orders: [], request: null, analytics: {}, stockRequests: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [onboardForm, setOnboardForm] = useState(EMPTY_ONBOARD_FORM);
  const [submittingOnboard, setSubmittingOnboard] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);
  const [isClosingDrawer, setIsClosingDrawer] = useState(false);
  const [drawerScreen, setDrawerScreen] = useState('select');
  const [isTransitioningScreen, setIsTransitioningScreen] = useState(false);
  const [newItemForm, setNewItemForm] = useState(EMPTY_MENU_ITEM_FORM);
  const [activeProperty, setActiveProperty] = useState(null);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [foodTypeDropdownOpen, setFoodTypeDropdownOpen] = useState(false);
  const [activeEditProperty, setActiveEditProperty] = useState(null);
  const [editCategoryDropdownOpen, setEditCategoryDropdownOpen] = useState(false);
  const [editFoodTypeDropdownOpen, setEditFoodTypeDropdownOpen] = useState(false);
  const [activeComboProperty, setActiveComboProperty] = useState(null);
  const [comboFoodTypeDropdownOpen, setComboFoodTypeDropdownOpen] = useState(false);
  const [dropdownAnchor, setDropdownAnchor] = useState(null);
  const [comboForm, setComboForm] = useState(EMPTY_COMBO_FORM);
  const [editItem, setEditItem] = useState(null);
  const [editDishForm, setEditDishForm] = useState(EMPTY_DISH_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);
  const [toggleStatusLoading, setToggleStatusLoading] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState('All');
  const [visibleOrderCount, setVisibleOrderCount] = useState(RESTAURANT_DASHBOARD_PAGE_SIZE);
  const [aiReviews, setAiReviews] = useState(null);
  const [aiReviewsLoading, setAiReviewsLoading] = useState(false);
  const [aiInventory, setAiInventory] = useState([]);
  const [aiInventoryLoading, setAiInventoryLoading] = useState(false);
  const [restaurantReviews, setRestaurantReviews] = useState([]);
  const [restaurantReviewsLoading, setRestaurantReviewsLoading] = useState(false);
  const [reviewReplyDrafts, setReviewReplyDrafts] = useState({});
  const [stockReqPeriod, setStockReqPeriod] = useState('all');
  const [stockReqStatus, setStockReqStatus] = useState('all');
  const [stockReqSearch, setStockReqSearch] = useState('');

  const bodyRefs = useRef([]);

  const handleDrawerScroll = useCallback((e) => {
    const st = e.target.scrollTop;
    bodyRefs.current.forEach(ref => {
      if (ref && ref !== e.target && Math.abs(ref.scrollTop - st) > 0.5) {
        ref.scrollTop = st;
      }
    });
    if (categoryDropdownOpen || foodTypeDropdownOpen || editCategoryDropdownOpen || editFoodTypeDropdownOpen || comboFoodTypeDropdownOpen) {
      setCategoryDropdownOpen(false);
      setFoodTypeDropdownOpen(false);
      setEditCategoryDropdownOpen(false);
      setEditFoodTypeDropdownOpen(false);
      setComboFoodTypeDropdownOpen(false);
      setDropdownAnchor(null);
    }
  }, [categoryDropdownOpen, foodTypeDropdownOpen, editCategoryDropdownOpen, editFoodTypeDropdownOpen, comboFoodTypeDropdownOpen]);

  const openDrawer = useCallback((screen = 'select') => {
    setIsClosingDrawer(false);
    setDrawerScreen(screen);
    setIsTransitioningScreen(false);
    setShowDrawer(true);
    setDropdownAnchor(null);
    if (screen === 'item') {
      setNewItemForm(EMPTY_MENU_ITEM_FORM);
      setActiveProperty(null);
      setCategoryDropdownOpen(false);
      setFoodTypeDropdownOpen(false);
    }
  }, []);

  const openEditDrawer = useCallback((item) => {
    setEditItem(item);
    setActiveEditProperty(null);
    setEditCategoryDropdownOpen(false);
    setEditFoodTypeDropdownOpen(false);
    setDropdownAnchor(null);
    setEditDishForm({
      name: getMenuName(item),
      price: String(item.price ?? ''),
      quantity: String(item.quantity ?? 50),
      serves: String(item.serves ?? 1),
      preparationTime: String(item.preparationTime ?? 20),
      category: item.category || 'Main Course',
      dietType: getMenuFoodType(item),
      foodType: getMenuFoodType(item),
      description: item.description || '',
      imagePath: item.imagePath || '',
      isAvailable: getMenuAvailable(item)
    });
    openDrawer('edit_item');
  }, [openDrawer]);

  const closeDrawer = useCallback(() => {
    setIsClosingDrawer(true);
    setCategoryDropdownOpen(false);
    setFoodTypeDropdownOpen(false);
    setEditCategoryDropdownOpen(false);
    setEditFoodTypeDropdownOpen(false);
    setComboFoodTypeDropdownOpen(false);
    setDropdownAnchor(null);
    setTimeout(() => {
      setShowDrawer(false);
      setIsClosingDrawer(false);
      setDrawerScreen('select');
      setEditItem(null);
      setEditDishForm(EMPTY_DISH_FORM);
      setNewItemForm(EMPTY_MENU_ITEM_FORM);
      setActiveProperty(null);
      setActiveEditProperty(null);
      setActiveComboProperty(null);
      setIsTransitioningScreen(false);
    }, 360);
  }, []);

  const navigateToForm = useCallback((targetScreen) => {
    setIsTransitioningScreen(true);
    setTimeout(() => {
      setDrawerScreen(targetScreen);
      setIsTransitioningScreen(false);
      if (targetScreen === 'item') {
        setNewItemForm(EMPTY_MENU_ITEM_FORM);
        setActiveProperty(null);
        setCategoryDropdownOpen(false);
        setFoodTypeDropdownOpen(false);
      } else if (targetScreen === 'combo') {
        setComboForm(EMPTY_COMBO_FORM);
        setActiveComboProperty(null);
        setComboFoodTypeDropdownOpen(false);
      }
    }, 220);
  }, []);

  const navigateBackToSelect = useCallback(() => {
    setIsTransitioningScreen(true);
    setTimeout(() => {
      setDrawerScreen('select');
      setIsTransitioningScreen(false);
      setNewItemForm(EMPTY_MENU_ITEM_FORM);
      setActiveProperty(null);
      setCategoryDropdownOpen(false);
      setFoodTypeDropdownOpen(false);
      setActiveComboProperty(null);
      setComboFoodTypeDropdownOpen(false);
    }, 220);
  }, []);

  useEffect(() => {
    if (!user) return;
    setOnboardForm(prev => ({
      ...prev,
      owner: prev.owner || user.userName || user.username || '',
      email: prev.email || user.email || '',
      phone: prev.phone || normalizeMobile(user.phoneNumber || user.mobile || ''),
      city: prev.city || user.city || ''
    }));
  }, [user]);

  useEffect(() => {
    if (!showDrawer) return;
    const origOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = origOverflow;
    };
  }, [showDrawer]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && showDrawer && !isClosingDrawer) {
        closeDrawer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showDrawer, isClosingDrawer, closeDrawer]);

  const [draftReplyLoading, setDraftReplyLoading] = useState({});

  const fetchRestaurantData = useCallback(async (isBackground = false) => {
    try {
      if (!isBackground) setLoading(true);
      const res = await axios.get('/api/restaurant-admin');
      setData({
        restaurant: null,
        menu: [],
        orders: [],
        request: null,
        analytics: {},
        ...(res.data || {})
      });
      if (!isBackground) setError(null);
    } catch (err) {
      console.error('[RestaurantDashboard] load failed:', err);
      if (!isBackground) {
        setError(err.response?.data?.error || 'Failed to load restaurant data.');
      }
    } finally {
      if (!isBackground) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/login?redirect=/restaurant-admin');
      return;
    }
    if (user.role !== 'restaurant_admin' && user.role !== 'customer' && user.role !== 'super_admin') {
      setError(`Access restricted for ${user.role}.`);
      setLoading(false);
      return;
    }
    fetchRestaurantData(false);
  }, [authLoading, fetchRestaurantData, navigate, user]);

  const { restaurant, menu = [], orders = [], request, analytics = {}, stockRequests = [] } = data || {};
  const restaurantId = restaurant?.restaurantId;
  const isOpen = restaurant?.isOpen !== false;

  const ssePath = useMemo(() => {
    if (!user) return null;
    return window.location.pathname.startsWith('/zingbite')
      ? '/zingbite/api/stream?topic=restaurant_orders'
      : '/api/stream?topic=restaurant_orders';
  }, [user]);

  useSSE(ssePath, (event) => {
    try {
      const payload = JSON.parse(event.data);
      if (payload?.event === 'new_order' || payload?.event === 'new_request' || payload?.event === 'new_stock_request') {
        playToneNotification('new');
        const newAlert = {
          id: Date.now(),
          title: payload.event === 'new_order'
            ? 'New order received'
            : payload.event === 'new_stock_request'
              ? 'New Quantity Request'
              : 'New onboarding request',
          body: payload.event === 'new_order'
            ? `Order ZB-${payload.orderId} for Rs ${money(payload.total || payload.amount)}`
            : payload.event === 'new_stock_request'
              ? `Customer requested ${payload.requestedQuantity} portions of ${payload.menuItemName} (${payload.availableQuantity} in stock)`
              : 'A partner request is waiting for review.'
        };
        setAlerts(prev => [newAlert, ...prev].slice(0, 3));
        window.setTimeout(() => {
          setAlerts(prev => prev.filter(alert => alert.id !== newAlert.id));
        }, 7000);
        fetchRestaurantData(true);
        return;
      }

      if (payload?.event === 'stock_request_updated') {
        fetchRestaurantData(true);
        return;
      }

      if (payload?.orderId) {
        playToneNotification('update');
        setData(prev => ({
          ...prev,
          orders: (prev.orders || []).map(order => (
            order.orderId === payload.orderId
              ? {
                  ...order,
                  status: payload.status,
                  riderId: payload.riderId !== undefined ? payload.riderId : order.riderId,
                  riderName: payload.riderName !== undefined ? payload.riderName : order.riderName
                }
              : order
          ))
        }));
      }
    } catch (err) {
      console.error('[RestaurantDashboard] SSE error:', err);
    }
  }, { enabled: !!user });

  useEffect(() => {
    setVisibleOrderCount(RESTAURANT_DASHBOARD_PAGE_SIZE);
  }, [activeTab, orderFilter]);

  useEffect(() => {
    if (activeTab !== 'ai-ops' || !restaurantId) return;

    let ignore = false;

    const fetchAiOpsData = async () => {
      try {
        setAiReviewsLoading(true);
        const revRes = await axios.get(`/api/ai/reviews/summary?restaurantId=${restaurantId}`);
        if (!ignore) setAiReviews(revRes.data);
      } catch (err) {
        console.error('[RestaurantDashboard] AI review summary failed:', err);
        if (!ignore) setAiReviews(null);
      } finally {
        if (!ignore) setAiReviewsLoading(false);
      }

      try {
        setAiInventoryLoading(true);
        const invRes = await axios.get(`/api/ai/inventory/forecast?restaurantId=${restaurantId}`);
        if (!ignore) setAiInventory(Array.isArray(invRes.data) ? invRes.data : []);
      } catch (err) {
        console.error('[RestaurantDashboard] AI inventory failed:', err);
        if (!ignore) setAiInventory([]);
      } finally {
        if (!ignore) setAiInventoryLoading(false);
      }

      try {
        setRestaurantReviewsLoading(true);
        const reviewsRes = await axios.get(`/api/reviews?restaurantId=${restaurantId}`);
        const liveReviews = Array.isArray(reviewsRes.data) ? reviewsRes.data : [];
        if (!ignore) {
          setRestaurantReviews(liveReviews.map(review => ({
            ...review,
            username: review.userName || 'Customer',
            comment: review.reviewText || '',
            dish: review.createdAt || 'Review'
          })));
        }
      } catch (err) {
        console.error('[RestaurantDashboard] reviews failed:', err);
        if (!ignore) setRestaurantReviews([]);
      } finally {
        if (!ignore) setRestaurantReviewsLoading(false);
      }
    };

    fetchAiOpsData();
    return () => {
      ignore = true;
    };
  }, [activeTab, restaurantId]);

  const deliveredOrders = useMemo(
    () => (orders || []).filter(order => getNormalizedStatus(order.status) === 'DELIVERED'),
    [orders]
  );

  const activeOrders = useMemo(
    () => (orders || []).filter(order => {
      const status = getNormalizedStatus(order.status);
      return status !== 'DELIVERED' && status !== 'CANCELLED';
    }),
    [orders]
  );

  const totalRevenue = Number(analytics.totalRevenue ?? deliveredOrders.reduce((sum, order) => sum + Number(order.total || 0), 0));
  const avgOrderValue = deliveredOrders.length ? totalRevenue / deliveredOrders.length : 0;

  const statusCounts = useMemo(() => STATUS_SUMMARY.map(item => {
    const count = (orders || []).filter(order => {
      const normalized = getNormalizedStatus(order.status);
      if (item.key === 'READY_FOR_PICKUP') return normalized === 'READY_FOR_PICKUP' || normalized === 'WAITING_TO_DISPATCH';
      if (item.key === 'OUT_FOR_DELIVERY') return normalized === 'OUT_FOR_DELIVERY' || normalized === 'PICKED_UP';
      return normalized === item.key;
    }).length;
    return { ...item, count };
  }), [orders]);

  const filteredOrders = useMemo(() => (orders || []).filter(order => {
    if (orderFilter === 'All') return true;
    const normalizedOrder = getNormalizedStatus(order.status);
    const normalizedFilter = getNormalizedStatus(orderFilter);
    if (normalizedFilter === 'READY_FOR_PICKUP') {
      return normalizedOrder === 'READY_FOR_PICKUP' || normalizedOrder === 'WAITING_TO_DISPATCH';
    }
    if (normalizedFilter === 'OUT_FOR_DELIVERY') {
      return normalizedOrder === 'OUT_FOR_DELIVERY' || normalizedOrder === 'PICKED_UP';
    }
    return normalizedOrder === normalizedFilter;
  }), [orderFilter, orders]);

  const filteredMenu = useMemo(() => (menu || []).filter(item => {
    const query = menuSearch.trim().toLowerCase();
    if (!query) return true;
    return getMenuName(item).toLowerCase().includes(query)
      || String(item.menuId || '').includes(query)
      || (item.description || '').toLowerCase().includes(query);
  }), [menu, menuSearch]);

  const visibleOrders = filteredOrders.slice(0, visibleOrderCount);
  const visibleMenu = filteredMenu;
  const regularMenuItems = (menu || []).filter(item => getMenuType(item) !== 'COMBO');

  const formatRequestDate = useCallback((dateStr) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return String(dateStr);
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    } catch {
      return String(dateStr);
    }
  }, []);

  const periodStockRequests = useMemo(() => {
    const list = Array.isArray(stockRequests) ? stockRequests : [];
    if (stockReqPeriod === 'all') return list;
    const now = new Date();
    return list.filter(req => {
      const d = req.createdAt ? new Date(req.createdAt) : null;
      if (!d || isNaN(d.getTime())) return true;
      if (stockReqPeriod === 'day') {
        return d.getFullYear() === now.getFullYear() &&
               d.getMonth() === now.getMonth() &&
               d.getDate() === now.getDate();
      } else if (stockReqPeriod === 'week') {
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        return d >= sevenDaysAgo && d <= now;
      } else if (stockReqPeriod === 'month') {
        return d.getFullYear() === now.getFullYear() &&
               d.getMonth() === now.getMonth();
      } else if (stockReqPeriod === 'year') {
        return d.getFullYear() === now.getFullYear();
      }
      return true;
    });
  }, [stockRequests, stockReqPeriod]);

  const filteredStockRequests = useMemo(() => {
    return periodStockRequests.filter(req => {
      if (stockReqStatus !== 'all') {
        if ((req.status || '').toLowerCase() !== stockReqStatus.toLowerCase()) {
          return false;
        }
      }

      if (stockReqSearch.trim()) {
        const q = stockReqSearch.toLowerCase().trim();
        const idStr = String(req.id || '');
        const dish = String(req.menuItemName || '').toLowerCase();
        const custName = String(req.customerName || '').toLowerCase();
        const custId = String(req.customerId || '');
        const match = idStr.includes(q) || dish.includes(q) || custName.includes(q) || custId.includes(q) || `zb${custId}`.includes(q) || `sr-${idStr}`.includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [periodStockRequests, stockReqStatus, stockReqSearch]);

  const periodTotalCount = periodStockRequests.length;
  const periodPendingCount = periodStockRequests.filter(r => r.status === 'PENDING').length;
  const periodApprovedCount = periodStockRequests.filter(r => r.status === 'APPROVED').length;
  const periodRejectedCount = periodStockRequests.filter(r => r.status === 'REJECTED').length;

  const handleOnboardSubmit = async (event) => {
    event.preventDefault();
    const validationError = validatePartnerApplication({
      ...onboardForm,
      restName: onboardForm.name
    });
    if (validationError) {
      showAlert(validationError, 'warning');
      return;
    }

    try {
      setSubmittingOnboard(true);
      await axios.post('/api/restaurant-admin', {
        action: 'submitRestaurantRequest',
        name: onboardForm.name,
        owner: onboardForm.owner,
        email: onboardForm.email,
        phone: onboardForm.phone,
        city: onboardForm.city,
        cuisine: onboardForm.cuisine,
        address: onboardForm.address,
        deliveryTime: onboardForm.deliveryTime,
        imagePath: onboardForm.imagePath || undefined,
        licenseNo: onboardForm.licenseNo,
        aadhaarNo: onboardForm.aadhaarNo,
        gstNo: onboardForm.gstNo
      }, { timeout: 15000 });
      showAlert('Onboarding request submitted successfully.', 'success');
      await fetchRestaurantData(false);
    } catch (err) {
      showAlert(`Failed to submit onboarding request: ${err.response?.data?.error || err.message}`, 'error');
    } finally {
      setSubmittingOnboard(false);
    }
  };

  const handleToggleRestaurantStatus = async () => {
    try {
      setToggleStatusLoading(true);
      const res = await axios.post('/api/restaurant-admin', { action: 'toggleRestaurantStatus' });
      if (res.data?.success) {
        const newStatus = res.data.isOpen;
        setData(prev => ({
          ...prev,
          restaurant: prev.restaurant ? { ...prev.restaurant, isOpen: newStatus } : null
        }));
        showAlert(`Restaurant is now ${newStatus ? 'open' : 'closed'}.`, 'success');
      }
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to update status.', 'error');
    } finally {
      setToggleStatusLoading(false);
    }
  };

  const handleToggleAvailability = async (item) => {
    const stockQty = item?.quantity !== undefined && item?.quantity !== null ? Number(item.quantity) : 50;
    const currentAvailable = getMenuAvailable(item);
    const newAvailable = !currentAvailable;

    if (newAvailable && stockQty <= 0) {
      showAlert(`Cannot mark "${getMenuName(item)}" as Available because its stock quantity is 0 (Sold Out). Please update the stock quantity first.`, 'warning');
      return;
    }

    setData(prev => ({
      ...prev,
      menu: (prev.menu || []).map(menuItem => (
        menuItem.menuId === item.menuId ? { ...menuItem, isAvailable: newAvailable } : menuItem
      ))
    }));

    try {
      setActionLoading(`toggle-${item.menuId}`);
      await axios.post('/api/restaurant-admin', {
        action: 'toggleAvailability',
        menuId: item.menuId,
        isAvailable: newAvailable
      }, { timeout: 15000 });
      showAlert(`"${getMenuName(item)}" is now ${newAvailable ? 'Available' : 'Not Available'}.`, 'success');
    } catch (err) {
      setData(prev => ({
        ...prev,
        menu: (prev.menu || []).map(menuItem => (
          menuItem.menuId === item.menuId ? { ...menuItem, isAvailable: currentAvailable } : menuItem
        ))
      }));
      showAlert(`Failed to update availability: ${err.response?.data?.error || err.message}`, 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleAddDish = async (event) => {
    if (event) event.preventDefault();
    const itemName = (newItemForm.itemName || '').trim();
    const price = Number(newItemForm.price);
    const quantity = Number(newItemForm.quantity);
    const serves = Number(newItemForm.serves);
    const preparationTime = Number(newItemForm.preparationTime);
    const category = (newItemForm.category || '').trim();

    if (!itemName) {
      showAlert('Item name is required.', 'warning');
      setActiveProperty('itemName');
      return;
    }
    if (!newItemForm.price || !Number.isFinite(price) || price <= 0) {
      showAlert('Price must be greater than zero.', 'warning');
      setActiveProperty('price');
      return;
    }
    if (!newItemForm.quantity || !Number.isInteger(quantity) || quantity < 1) {
      showAlert('Quantity must be an integer of at least 1.', 'warning');
      setActiveProperty('quantity');
      return;
    }
    if (!newItemForm.serves || !Number.isInteger(serves) || serves < 1) {
      showAlert('Serves must be at least 1 person.', 'warning');
      setActiveProperty('serves');
      return;
    }
    if (!newItemForm.preparationTime || !Number.isInteger(preparationTime) || preparationTime < 1) {
      showAlert('Preparation time must be a positive duration in minutes.', 'warning');
      setActiveProperty('preparationTime');
      return;
    }
    if (!category || !MENU_CATEGORIES.includes(category)) {
      showAlert('Please select a valid category from the list.', 'warning');
      setActiveProperty('category');
      setCategoryDropdownOpen(true);
      return;
    }

    try {
      setSubmitting(true);
      await axios.post('/api/restaurant-admin', {
        action: 'addMenuItem',
        name: itemName,
        itemName,
        price,
        quantity,
        serves,
        preparationTime,
        category,
        foodType: newItemForm.foodType || 'veg',
        description: (newItemForm.description || '').trim() || category,
        restaurantId
      }, { timeout: 15000 });
      closeDrawer();
      setNewItemForm(EMPTY_MENU_ITEM_FORM);
      setActiveProperty(null);
      setCategoryDropdownOpen(false);
      await fetchRestaurantData(true);
      showAlert('Menu item added successfully.', 'success');
    } catch (err) {
      showAlert(`Failed to add menu item: ${err.response?.data?.error || err.message}`, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateDish = async (event) => {
    if (event) event.preventDefault();
    if (!editItem) return;
    const name = (editDishForm.name || '').trim();
    const price = Number(editDishForm.price);
    const quantity = Number(editDishForm.quantity);
    const serves = Number(editDishForm.serves || 1);
    const preparationTime = Number(editDishForm.preparationTime || 20);
    const category = (editDishForm.category || 'Main Course').trim();
    const foodType = editDishForm.foodType || 'veg';

    if (!name) {
      showAlert('Item name is required.', 'warning');
      setActiveEditProperty('name');
      return;
    }
    if (!editDishForm.price || !Number.isFinite(price) || price <= 0) {
      showAlert('Price must be greater than zero.', 'warning');
      setActiveEditProperty('price');
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      showAlert('Stock quantity must be a non-negative integer.', 'warning');
      setActiveEditProperty('quantity');
      return;
    }
    if (!Number.isInteger(serves) || serves < 1) {
      showAlert('Serves must be at least 1 person.', 'warning');
      setActiveEditProperty('serves');
      return;
    }
    if (!Number.isInteger(preparationTime) || preparationTime < 1) {
      showAlert('Preparation time must be a positive duration in minutes.', 'warning');
      setActiveEditProperty('preparationTime');
      return;
    }

    try {
      setSubmitting(true);
      await axios.post('/api/restaurant-admin', {
        action: 'editMenuItem',
        menuId: editItem.menuId,
        name,
        price,
        quantity,
        serves,
        preparationTime,
        category,
        foodType,
        description: (editDishForm.description || '').trim() || category,
        imagePath: editDishForm.imagePath || undefined,
        restaurantId,
        isAvailable: editDishForm.isAvailable !== false && quantity > 0
      }, { timeout: 15000 });
      closeDrawer();
      setEditItem(null);
      setEditDishForm(EMPTY_DISH_FORM);
      setActiveEditProperty(null);
      setEditCategoryDropdownOpen(false);
      await fetchRestaurantData(true);
      showAlert('Menu item updated successfully.', 'success');
    } catch (err) {
      showAlert(`Failed to update menu item: ${err.response?.data?.error || err.message}`, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCombo = async (event) => {
    if (event) event.preventDefault();
    const name = (comboForm.name || '').trim();
    const price = Number(comboForm.price);
    const serves = Number(comboForm.serves || 2);
    const preparationTime = Number(comboForm.preparationTime || 30);
    const description = (comboForm.description || '').trim();

    if (!name) {
      showAlert('Combo name is required.', 'warning');
      setActiveComboProperty('name');
      return;
    }
    if (!comboForm.price || !Number.isFinite(price) || price <= 0) {
      showAlert('Price must be greater than zero.', 'warning');
      setActiveComboProperty('price');
      return;
    }
    if (!description) {
      showAlert('Combo description is required.', 'warning');
      setActiveComboProperty('description');
      return;
    }
    if (!Number.isInteger(serves) || serves < 1) {
      showAlert('Serves must be at least 1 person.', 'warning');
      setActiveComboProperty('serves');
      return;
    }
    if (!Number.isInteger(preparationTime) || preparationTime < 1) {
      showAlert('Preparation time must be a positive duration in minutes.', 'warning');
      setActiveComboProperty('preparationTime');
      return;
    }
    if (!comboForm.menuIds || comboForm.menuIds.length === 0) {
      showAlert('Please select at least one included item for this combo.', 'warning');
      setActiveComboProperty('items');
      return;
    }

    try {
      setSubmitting(true);
      await axios.post('/api/restaurant-admin', {
        action: 'createCombo',
        name,
        price,
        serves,
        preparationTime,
        foodType: comboForm.foodType || 'non-veg',
        description,
        imagePath: comboForm.imagePath || undefined,
        restaurantId,
        menuIds: comboForm.menuIds
      }, { timeout: 15000 });
      closeDrawer();
      setComboForm(EMPTY_COMBO_FORM);
      setActiveComboProperty(null);
      await fetchRestaurantData(true);
      showAlert('Combo meal created successfully.', 'success');
    } catch (err) {
      showAlert(`Failed to create combo: ${err.response?.data?.error || err.message}`, 'error');
    } finally {
      setSubmitting(false);
    }
  };



  const toggleComboItem = (menuId) => {
    setComboForm(prev => ({
      ...prev,
      menuIds: prev.menuIds.includes(menuId)
        ? prev.menuIds.filter(id => id !== menuId)
        : [...prev.menuIds, menuId]
    }));
  };

  const handleUpdateOrderStatus = async (orderId, newStatus) => {
    try {
      setActionLoading(`order-${orderId}`);
      await axios.post('/api/restaurant-admin', {
        action: 'updateOrderStatus',
        orderId,
        status: newStatus
      }, { timeout: 15000 });
      await fetchRestaurantData(true);
      showAlert('Order status updated.', 'success');
    } catch (err) {
      showAlert(`Failed to update order status: ${err.response?.data?.error || err.message}`, 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleGenerateReplyDraft = async (reviewId) => {
    try {
      setDraftReplyLoading(prev => ({ ...prev, [reviewId]: true }));
      const res = await axios.post('/api/ai/reviews/reply', { reviewId });
      if (res.data?.suggestedReply) {
        setReviewReplyDrafts(prev => ({ ...prev, [reviewId]: res.data.suggestedReply }));
      }
    } catch (err) {
      showAlert(`Failed to generate draft: ${err.response?.data?.error || err.message}`, 'error');
    } finally {
      setDraftReplyLoading(prev => ({ ...prev, [reviewId]: false }));
    }
  };

  const handleSendDraftReply = async (reviewId) => {
    const replyText = reviewReplyDrafts[reviewId];
    if (!replyText?.trim()) {
      showAlert('Reply text cannot be empty.', 'error');
      return;
    }

    try {
      setDraftReplyLoading(prev => ({ ...prev, [reviewId]: true }));
      const res = await axios.post('/api/ai/reviews/reply', { reviewId, replyText, save: true });
      setRestaurantReviews(prev => prev.map(review => (
        review.id === reviewId
          ? {
              ...review,
              restaurantReply: res.data?.suggestedReply || replyText,
              restaurantReplyAt: res.data?.restaurantReplyAt || new Date().toString()
            }
          : review
      )));
      setReviewReplyDrafts(prev => {
        const copy = { ...prev };
        delete copy[reviewId];
        return copy;
      });
      showAlert('Reply saved.', 'success');
    } catch (err) {
      showAlert(`Failed to save reply: ${err.response?.data?.error || err.message}`, 'error');
    } finally {
      setDraftReplyLoading(prev => ({ ...prev, [reviewId]: false }));
    }
  };

  const handleStockRequestDecision = async (requestId, decision) => {
    try {
      setActionLoading(`stock-${decision.toLowerCase()}-${requestId}`);
      const res = await axios.post('/api/restaurant-admin', {
        action: 'handleStockRequest',
        requestId,
        decision
      });
      if (res.data?.success) {
        showAlert(`Quantity request has been ${decision === 'APPROVE' ? 'approved' : 'rejected'}.`, 'success');
        fetchRestaurantData(true);
      }
    } catch (err) {
      showAlert(`Failed to ${decision.toLowerCase()} request: ${err.response?.data?.error || err.message}`, 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login?redirect=/restaurant-admin');
  };

  const renderStars = (rating) => (
    <span className="ra-stars" aria-label={`${rating || 0} star rating`}>
      {Array.from({ length: Math.max(0, Math.min(5, Number(rating) || 0)) }).map((_, index) => (
        <Star key={index} size={13} fill="currentColor" />
      ))}
    </span>
  );

  if (authLoading || loading) {
    return (
      <>
        <style>{restaurantAdminStyles}</style>
        <main className="ra-page ra-center">
          <ZingBiteInlineLoader />
        </main>
      </>
    );
  }

  if (error) {
    return (
      <>
        <style>{restaurantAdminStyles}</style>
        <main className="ra-page ra-center">
          <section className="ra-access-panel">
            <AlertCircle size={36} />
            <h1>Access Restricted</h1>
            <p>{error}</p>
            <div className="ra-inline-actions">
              <button className="ra-btn ra-btn-primary" onClick={() => navigate('/login?redirect=/restaurant-admin')}>
                Switch Account
              </button>
              <button className="ra-btn ra-btn-ghost" onClick={handleLogout}>
                Logout
              </button>
            </div>
          </section>
        </main>
      </>
    );
  }

  if (!restaurant) {
    const isPending = request?.status === 'Pending';
    const isRejected = request?.status === 'Rejected';

    return (
      <>
        <style>{restaurantAdminStyles}</style>
        <main className="ra-page ra-onboard-page">
          <section className="ra-onboard-shell">
            <div className="ra-onboard-intro">
              <Store size={32} />
              <h1>Partner Onboarding</h1>
              <p>Register your restaurant and unlock the admin portal after verification.</p>
            </div>

            {isPending ? (
              <div className="ra-status-panel">
                <ZingBiteInlineLoader logoSize={44} title="Application Submitted" message={`${request.restaurantName} is pending super admin verification.`} minHeight="180px" />
                <p>
                  {request.ownerName || 'Owner pending'} | {request.contactPhone || 'Phone pending'} | {request.city || 'City pending'}
                </p>
                <span>Pending verification</span>
              </div>
            ) : (
              <form className="ra-form" onSubmit={handleOnboardSubmit}>
                {isRejected && (
                  <div className="ra-notice ra-notice-danger">
                    <AlertCircle size={16} />
                    Your previous request was rejected. Check the document IDs and submit again.
                  </div>
                )}

                <div className="ra-form-grid">
                  <label>
                    Restaurant Name
                    <input
                      type="text"
                      required
                      value={onboardForm.name}
                      onChange={event => setOnboardForm(prev => ({ ...prev, name: event.target.value }))}
                    />
                  </label>
                  <label>
                    Owner Name
                    <input
                      type="text"
                      required
                      value={onboardForm.owner}
                      onChange={event => setOnboardForm(prev => ({ ...prev, owner: event.target.value }))}
                    />
                  </label>
                  <label>
                    Contact Email
                    <input
                      type="email"
                      required
                      value={onboardForm.email}
                      onChange={event => setOnboardForm(prev => ({ ...prev, email: event.target.value }))}
                    />
                  </label>
                  <label>
                    Mobile Number
                    <input
                      type="tel"
                      required
                      inputMode="numeric"
                      maxLength={10}
                      pattern="\d{10}"
                      value={onboardForm.phone}
                      onChange={event => setOnboardForm(prev => ({ ...prev, phone: normalizeMobile(event.target.value) }))}
                    />
                  </label>
                  <label>
                    City
                    <input
                      type="text"
                      required
                      value={onboardForm.city}
                      onChange={event => setOnboardForm(prev => ({ ...prev, city: event.target.value }))}
                    />
                  </label>
                  <label>
                    Cuisine Type
                    <input
                      type="text"
                      required
                      value={onboardForm.cuisine}
                      onChange={event => setOnboardForm(prev => ({ ...prev, cuisine: event.target.value }))}
                    />
                  </label>
                  <label>
                    Delivery Time
                    <input
                      type="text"
                      required
                      value={onboardForm.deliveryTime}
                      onChange={event => setOnboardForm(prev => ({ ...prev, deliveryTime: event.target.value }))}
                    />
                  </label>
                  <label>
                    Image URL
                    <input
                      type="url"
                      value={onboardForm.imagePath}
                      onChange={event => setOnboardForm(prev => ({ ...prev, imagePath: event.target.value }))}
                    />
                  </label>
                </div>

                <label>
                  Full Address
                  <input
                    type="text"
                    required
                    value={onboardForm.address}
                    onChange={event => setOnboardForm(prev => ({ ...prev, address: event.target.value }))}
                  />
                </label>

                <div className="ra-form-grid">
                  <label>
                    FSSAI License
                    <input
                      type="text"
                      required
                      maxLength={14}
                      pattern="\d{14}"
                      value={onboardForm.licenseNo}
                      onChange={event => setOnboardForm(prev => ({ ...prev, licenseNo: normalizeFssaiLicense(event.target.value) }))}
                    />
                  </label>
                  <label>
                    Aadhaar Number
                    <input
                      type="text"
                      required
                      maxLength={12}
                      pattern="\d{12}"
                      value={onboardForm.aadhaarNo}
                      onChange={event => setOnboardForm(prev => ({ ...prev, aadhaarNo: normalizeAadhaar(event.target.value) }))}
                    />
                  </label>
                  <label className="ra-form-wide">
                    GSTIN
                    <input
                      type="text"
                      required
                      maxLength={15}
                      pattern="[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}"
                      value={onboardForm.gstNo}
                      onChange={event => setOnboardForm(prev => ({ ...prev, gstNo: normalizeGstin(event.target.value) }))}
                    />
                  </label>
                </div>

                <button className="ra-btn ra-btn-primary ra-btn-full" type="submit" disabled={submittingOnboard}>
                  {submittingOnboard ? <Loader className="ra-spin" size={16} /> : <Send size={16} />}
                  Submit Request
                </button>
              </form>
            )}
          </section>
        </main>
      </>
    );
  }

  const pendingStockRequestsCount = (stockRequests || []).filter(r => r.status === 'PENDING').length;

  return (
    <>
      <style>{restaurantAdminStyles}</style>

      <main className="ra-page">
        <div className="ra-alert-stack">
          {alerts.map(alert => (
            <div className="ra-live-alert" key={alert.id}>
              <strong>{alert.title}</strong>
              <span>{alert.body}</span>
              <button title="Dismiss alert" onClick={() => setAlerts(prev => prev.filter(item => item.id !== alert.id))}>
                <X size={15} />
              </button>
            </div>
          ))}
        </div>

        <section className="ra-topbar">
          <img
            src={restaurant.imagePath || FALLBACK_RESTAURANT_IMAGE}
            alt={restaurant.restaurantName}
            onError={event => {
              event.currentTarget.src = FALLBACK_RESTAURANT_IMAGE;
            }}
          />
          <div className="ra-topbar-copy">
            <div className="ra-title-row">
              <h1>{restaurant.restaurantName}</h1>
              <span className={`ra-open-pill ${isOpen ? 'is-open' : 'is-closed'}`}>
                {isOpen ? 'Open' : 'Closed'}
              </span>
            </div>
            <p>
              <MapPin size={15} />
              {restaurant.address}
            </p>
            <div className="ra-tag-row">
              <span>{getCuisine(restaurant)}</span>
              <span>{restaurant.deliveryTime || '30 mins'}</span>
              <span>{Number(restaurant.rating || 0).toFixed(1)} rating</span>
            </div>
          </div>
          <div className="ra-topbar-actions">
            <button
              className={`ra-btn ${isOpen ? 'ra-btn-success' : 'ra-btn-ghost'}`}
              onClick={handleToggleRestaurantStatus}
              disabled={toggleStatusLoading}
            >
              {toggleStatusLoading ? <Loader className="ra-spin" size={16} /> : isOpen ? <Eye size={16} /> : <EyeOff size={16} />}
              {isOpen ? 'Open' : 'Closed'}
            </button>
            <button className="ra-icon-btn" title="Refresh" onClick={() => fetchRestaurantData(false)}>
              <RefreshCcw size={17} />
            </button>
            <button className="ra-icon-btn" title="Logout" onClick={handleLogout}>
              <LogOut size={17} />
            </button>
          </div>
        </section>

        <div className="ra-workspace">
          <section className="ra-main">
            {activeTab === 'orders' && (
              <div className="ra-view">
                {pendingStockRequestsCount > 0 && (
                  <div className="ra-pending-approvals-banner">
                    <div className="ra-pending-approvals-head">
                      <div className="ra-pending-approvals-title">
                        <Layers size={20} />
                        <div>
                          <h3>{pendingStockRequestsCount} Quantity Request{pendingStockRequestsCount > 1 ? 's' : ''} Awaiting Approval</h3>
                          <p>Customers have requested portions exceeding available kitchen inventory.</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="ra-btn ra-btn-ghost ra-btn-sm"
                        style={{ border: '1px solid rgba(234, 88, 12, 0.3)', color: '#ea580c' }}
                        onClick={() => handleTabChange('stock_requests')}
                      >
                        View All Requests ({stockRequests.length})
                      </button>
                    </div>
                    <div className="ra-pending-approvals-cards">
                      {stockRequests.filter(r => r.status === 'PENDING').map(req => (
                        <div key={req.id} className="ra-quick-approval-card">
                          <div className="ra-quick-approval-info">
                            <strong>{req.menuItemName || `Dish #${req.menuItemId}`}</strong>
                            <div className="ra-quick-approval-meta">
                              <span>Requested: <b>{req.requestedQuantity} portions</b></span>
                              <span>Available in stock: <b>{req.availableQuantity}</b></span>
                              <span className="ra-req-diff">+{req.additionalQuantity} Extra Required</span>
                              <span>Customer: <b>{req.customerName ? `${req.customerName} (#ZB${req.customerId})` : `#ZB${req.customerId}`}</b></span>
                            </div>
                          </div>
                          <div className="ra-quick-approval-actions">
                            <button
                              type="button"
                              className="ra-btn ra-btn-primary ra-btn-sm"
                              disabled={actionLoading === `stock-approve-${req.id}`}
                              onClick={() => handleStockRequestDecision(req.id, 'APPROVE')}
                            >
                              {actionLoading === `stock-approve-${req.id}` ? <Loader className="ra-spin" size={13} /> : <CheckCircle2 size={13} />}
                              Accept Request
                            </button>
                            <button
                              type="button"
                              className="ra-btn ra-btn-ghost ra-btn-sm"
                              style={{ color: 'var(--brand-red)' }}
                              disabled={actionLoading === `stock-reject-${req.id}`}
                              onClick={() => handleStockRequestDecision(req.id, 'REJECT')}
                            >
                              {actionLoading === `stock-reject-${req.id}` ? <Loader className="ra-spin" size={13} /> : <X size={13} />}
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <header className="ra-view-header">
                  <div>
                    <h2>Orders Manager</h2>
                    <p>{filteredOrders.length} orders in view</p>
                  </div>
                  <div className="ra-filter-row filter-chip-group" aria-label="Order status filters">
                    {ORDER_FILTERS.map(status => (
                      <button
                        type="button"
                        className={`filter-chip ${orderFilter === status ? 'is-active' : ''}`}
                        aria-pressed={orderFilter === status}
                        key={status}
                        onClick={() => setOrderFilter(status)}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </header>

                {visibleOrders.length === 0 ? (
                  <EmptyState icon={ClipboardList} title="No orders here" body="New restaurant orders will land in this queue." />
                ) : (
                  <div className="ra-order-list">
                    {visibleOrders.map(order => {
                      const nextAction = getNextAction(order.status);
                      return (
                        <article className={`ra-order-card ra-status-${getStatusClass(order.status)}`} key={order.orderId}>
                          <div className="ra-order-head">
                            <div>
                              <h3>{order.formattedId || `ZB-${order.orderId}`}</h3>
                              <span className={`ra-status-pill ra-status-${getStatusClass(order.status)}`}>
                                {formatStatus(order.status)}
                              </span>
                            </div>
                            <strong>Rs {money(order.total)}</strong>
                          </div>

                          <div className="ra-order-grid">
                            <div>
                              <small>Customer</small>
                              <span>{order.userName || 'Customer'}</span>
                            </div>
                            <div>
                              <small>Phone</small>
                              {order.userPhone ? (
                                <a href={`tel:${order.userPhone}`}>
                                  <Phone size={13} />
                                  {order.userPhone}
                                </a>
                              ) : (
                                <span>Not provided</span>
                              )}
                            </div>
                            <div>
                              <small>Address</small>
                              <span>{order.userAddress || 'Not provided'}</span>
                            </div>
                            <div>
                              <small>Rider</small>
                              <span>{order.riderName || 'Awaiting match'}</span>
                            </div>
                          </div>

                          <OrderProgress status={order.status} />

                          <div className="ra-order-foot">
                            <span>Ordered {order.time || 'today'}</span>
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                              <button
                                type="button"
                                className="ra-btn ra-btn-ghost"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px' }}
                                onClick={() => setActiveChatOrderId(order.orderId)}
                              >
                                <MessageSquare size={14} />
                                Chat
                              </button>
                              {nextAction && (
                                <button
                                  className="ra-btn ra-btn-primary"
                                  disabled={actionLoading === `order-${order.orderId}`}
                                  onClick={() => handleUpdateOrderStatus(order.orderId, nextAction.nextStatus)}
                                >
                                  {actionLoading === `order-${order.orderId}` ? <Loader className="ra-spin" size={15} /> : <ChevronRight size={15} />}
                                  {nextAction.label}
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}

                    {visibleOrderCount < filteredOrders.length && (
                      <button
                        className="ra-btn ra-btn-ghost ra-load-more"
                        onClick={() => setVisibleOrderCount(count => count + RESTAURANT_DASHBOARD_PAGE_SIZE)}
                      >
                        Load more orders
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'menu' && (
              <div className="ra-view">
                <header className="ra-view-header ra-menu-header">
                  <div>
                    <h2>Menu Manager</h2>
                    <p>{filteredMenu.length} {filteredMenu.length === 1 ? 'item' : 'items'} in view</p>
                  </div>
                  <div className="ra-header-actions">
                    <AnimatedSearchBar
                      placeholder="Search menu items..."
                      value={menuSearch}
                      onSearch={event => setMenuSearch(typeof event === 'string' ? event : event?.target?.value || '')}
                    />
                    <button
                      className="ra-btn ra-btn-primary ra-add-btn"
                      onClick={() => openDrawer('select')}
                      aria-label="Add item or combo to menu"
                    >
                      <Plus size={16} />
                      <span>Add</span>
                    </button>
                  </div>
                </header>

                {visibleMenu.length === 0 ? (
                  <div className="ra-menu-empty-message">
                    <p className="ra-menu-empty-text">Item not found</p>
                    <p className="ra-menu-empty-sub">Please add the item</p>
                  </div>
                ) : (
                  <div className="ra-menu-table-wrap">
                    <div className="ra-menu-table-scroll">
                      <Table>
                        <TableHeader>
                          <TableRow className="ra-menu-thead-row">
                            <TableHead className="ra-menu-th" style={{ width: '80px' }}>ID</TableHead>
                            <TableHead className="ra-menu-th">Item Name</TableHead>
                            <TableHead className="ra-menu-th">Type</TableHead>
                            <TableHead className="ra-menu-th">Food Type</TableHead>
                            <TableHead className="ra-menu-th ra-menu-th-right">Price</TableHead>
                            <TableHead className="ra-menu-th ra-menu-th-center">Quantity</TableHead>
                            <TableHead className="ra-menu-th">Serves</TableHead>
                            <TableHead className="ra-menu-th">Prep Time</TableHead>
                            <TableHead className="ra-menu-th">Availability</TableHead>
                            <TableHead className="ra-menu-th ra-menu-th-right">Actions</TableHead>
                          </TableRow>
                        </TableHeader>

                        <TableBody>
                          {visibleMenu.map(item => {
                            const available = getMenuAvailable(item);
                            const isToggling = actionLoading === `toggle-${item.menuId}`;
                            const stockQty = item.quantity ?? 50;
                            const servesCount = item.serves || (getMenuType(item) === 'COMBO' ? 2 : 1);
                            const currentFoodType = getMenuFoodType(item);

                            return (
                              <TableRow key={item.menuId} className={`ra-menu-trow ${available ? '' : 'is-muted'}`}>
                                <TableCell className="ra-menu-td ra-menu-td-id">
                                  <span className="ra-item-id-badge">#{item.menuId}</span>
                                </TableCell>
                                <TableCell className="ra-menu-td ra-menu-td-dish">
                                  <strong className="ra-item-name">{getMenuName(item)}</strong>
                                </TableCell>
                                <TableCell className="ra-menu-td">
                                  <span className={`ra-menu-type-badge ${getMenuType(item) === 'COMBO' ? 'is-combo' : 'is-item'}`}>
                                    {getMenuType(item) === 'COMBO' ? 'Combo' : 'Item'}
                                  </span>
                                </TableCell>
                                <TableCell className="ra-menu-td ra-menu-td-foodtype">
                                  <FoodTypeBadge type={currentFoodType} />
                                </TableCell>
                                <TableCell className="ra-menu-td ra-menu-td-price">
                                  ₹{money(item.price)}
                                </TableCell>
                                <TableCell className="ra-menu-td ra-menu-td-center">
                                  <span className={`ra-quantity-badge ${stockQty <= 0 ? 'is-out-of-stock' : stockQty < 10 ? 'is-low-stock' : ''}`}>
                                    {stockQty <= 0 ? '0 (Out of stock)' : `${stockQty} in stock`}
                                  </span>
                                </TableCell>
                                <TableCell className="ra-menu-td ra-menu-td-serves">
                                  <Users size={13} />
                                  <span>{servesCount} {servesCount === 1 ? 'person' : 'persons'}</span>
                                </TableCell>
                                <TableCell className="ra-menu-td ra-menu-td-prep">
                                  <Clock size={13} />
                                  <span>{item.preparationTime || 30} min</span>
                                </TableCell>
                                <TableCell className="ra-menu-td">
                                  <label
                                    className={`ra-toggle-switch ${isToggling ? 'is-loading' : ''} ${stockQty <= 0 ? 'is-disabled' : ''}`}
                                    title={stockQty <= 0 ? 'Stock quantity is 0 (Sold Out). Update quantity to make available.' : available ? 'Click to mark as Not Available' : 'Click to mark as Available'}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={available && stockQty > 0}
                                      disabled={isToggling || stockQty <= 0}
                                      onChange={() => handleToggleAvailability(item)}
                                    />
                                    <span className="ra-toggle-slider" />
                                    <span className={`ra-toggle-label ${available && stockQty > 0 ? 'is-available' : stockQty <= 0 ? 'is-soldout' : 'is-unavailable'}`}>
                                      {available && stockQty > 0 ? 'Available' : stockQty <= 0 ? 'Sold Out' : 'Not Available'}
                                    </span>
                                  </label>
                                </TableCell>
                                <TableCell className="ra-menu-td ra-menu-td-right">
                                  <button
                                    type="button"
                                    className="ra-btn ra-btn-sm ra-btn-outline ra-update-btn"
                                    onClick={() => openEditDrawer(item)}
                                    title="Update item details, stock, or price"
                                  >
                                    <Edit3 size={13} />
                                    <span>Update</span>
                                  </button>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>

                        <TableFooter>
                          <TableRow className="ra-menu-tfoot-row">
                            <TableCell colSpan={10} className="ra-menu-td">
                              <strong>{filteredMenu.length}</strong> {filteredMenu.length === 1 ? 'item' : 'items'} total
                            </TableCell>
                          </TableRow>
                        </TableFooter>
                      </Table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'stock_requests' && (
              <div className="ra-view">
                <header className="ra-view-header">
                  <div>
                    <h2>Quantity & Order Requests</h2>
                    <p>Manage bulk and extra portion customer requests partitioned by day, week, month, and year</p>
                  </div>
                </header>

                {/* Period Metric Summary KPI Cards */}
                <div className="ra-req-kpi-grid">
                  <div className="ra-req-kpi-card">
                    <span className="ra-req-kpi-label">
                      Total Requests ({stockReqPeriod === 'day' ? 'Today' : stockReqPeriod === 'week' ? 'This Week' : stockReqPeriod === 'month' ? 'This Month' : stockReqPeriod === 'year' ? 'This Year' : 'All Time'})
                    </span>
                    <strong className="ra-req-kpi-val">{periodTotalCount}</strong>
                  </div>
                  <div className={`ra-req-kpi-card ${periodPendingCount > 0 ? 'is-alert' : ''}`}>
                    <span className="ra-req-kpi-label">Pending Approval</span>
                    <strong className="ra-req-kpi-val is-pending">{periodPendingCount}</strong>
                  </div>
                  <div className="ra-req-kpi-card">
                    <span className="ra-req-kpi-label">Approved</span>
                    <strong className="ra-req-kpi-val is-approved">{periodApprovedCount}</strong>
                  </div>
                  <div className="ra-req-kpi-card">
                    <span className="ra-req-kpi-label">Rejected</span>
                    <strong className="ra-req-kpi-val is-rejected">{periodRejectedCount}</strong>
                  </div>
                </div>

                {/* Controls Bar: Time Filter Tabs + Search + Status */}
                <div className="ra-req-controls-panel">
                  {/* Period Time Tabs */}
                  <div className="ra-req-period-tabs" role="tablist" aria-label="Time period filter">
                    <button
                      type="button"
                      className={`ra-period-tab-btn ${stockReqPeriod === 'day' ? 'is-active' : ''}`}
                      onClick={() => setStockReqPeriod('day')}
                    >
                      <Clock size={14} />
                      <span>Today (Day)</span>
                    </button>
                    <button
                      type="button"
                      className={`ra-period-tab-btn ${stockReqPeriod === 'week' ? 'is-active' : ''}`}
                      onClick={() => setStockReqPeriod('week')}
                    >
                      <CalendarDays size={14} />
                      <span>This Week</span>
                    </button>
                    <button
                      type="button"
                      className={`ra-period-tab-btn ${stockReqPeriod === 'month' ? 'is-active' : ''}`}
                      onClick={() => setStockReqPeriod('month')}
                    >
                      <Calendar size={14} />
                      <span>This Month</span>
                    </button>
                    <button
                      type="button"
                      className={`ra-period-tab-btn ${stockReqPeriod === 'year' ? 'is-active' : ''}`}
                      onClick={() => setStockReqPeriod('year')}
                    >
                      <BarChart3 size={14} />
                      <span>This Year</span>
                    </button>
                    <button
                      type="button"
                      className={`ra-period-tab-btn ${stockReqPeriod === 'all' ? 'is-active' : ''}`}
                      onClick={() => setStockReqPeriod('all')}
                    >
                      <span>All Time</span>
                    </button>
                  </div>

                  {/* Search and Status Dropdown */}
                  <div className="ra-req-filters-row">
                    <div className="ra-search-wrap">
                      <Search size={15} className="ra-search-icon" />
                      <input
                        type="text"
                        value={stockReqSearch}
                        onChange={(e) => setStockReqSearch(e.target.value)}
                        placeholder="Search by dish, customer, #ZB... or request ID"
                        className="ra-search-input"
                      />
                      {stockReqSearch && (
                        <button type="button" className="ra-search-clear" onClick={() => setStockReqSearch('')}>
                          <X size={13} />
                        </button>
                      )}
                    </div>

                    <div className="ra-status-pills-bar">
                      <button
                        type="button"
                        className={`ra-status-filter-btn ${stockReqStatus === 'all' ? 'is-active' : ''}`}
                        onClick={() => setStockReqStatus('all')}
                      >
                        All Statuses
                      </button>
                      <button
                        type="button"
                        className={`ra-status-filter-btn ${stockReqStatus === 'pending' ? 'is-active' : ''}`}
                        onClick={() => setStockReqStatus('pending')}
                      >
                        Pending {periodPendingCount > 0 && `(${periodPendingCount})`}
                      </button>
                      <button
                        type="button"
                        className={`ra-status-filter-btn ${stockReqStatus === 'approved' ? 'is-active' : ''}`}
                        onClick={() => setStockReqStatus('approved')}
                      >
                        Approved
                      </button>
                      <button
                        type="button"
                        className={`ra-status-filter-btn ${stockReqStatus === 'rejected' ? 'is-active' : ''}`}
                        onClick={() => setStockReqStatus('rejected')}
                      >
                        Rejected
                      </button>
                    </div>
                  </div>
                </div>

                {/* Table View */}
                {filteredStockRequests.length === 0 ? (
                  <EmptyState
                    icon={Layers}
                    title="No quantity requests found"
                    body={
                      stockReqSearch || stockReqStatus !== 'all' || stockReqPeriod !== 'all'
                        ? 'No requests match your selected filters. Try adjusting the period, status, or search query.'
                        : 'When customers request extra stock portions for your dishes, their requests will appear in this table.'
                    }
                  />
                ) : (
                  <div className="ra-menu-table-wrap">
                    <div className="ra-menu-table-scroll">
                      <Table className="ra-table">
                        <TableHeader>
                          <TableRow className="ra-menu-thead-row">
                            <TableHead className="ra-menu-th" style={{ width: '75px' }}>Req ID</TableHead>
                            <TableHead className="ra-menu-th" style={{ width: '130px' }}>Date & Time</TableHead>
                            <TableHead className="ra-menu-th" style={{ width: '120px' }}>Customer</TableHead>
                            <TableHead className="ra-menu-th" style={{ minWidth: '140px' }}>Dish Name</TableHead>
                            <TableHead className="ra-menu-th ra-menu-th-center" style={{ width: '90px' }}>Requested</TableHead>
                            <TableHead className="ra-menu-th ra-menu-th-center" style={{ width: '85px' }}>Stock</TableHead>
                            <TableHead className="ra-menu-th ra-menu-th-center" style={{ width: '90px' }}>Extra</TableHead>
                            <TableHead className="ra-menu-th ra-menu-th-center" style={{ width: '100px' }}>Status</TableHead>
                            <TableHead className="ra-menu-th ra-menu-th-right" style={{ width: '120px' }}>Actions</TableHead>
                          </TableRow>
                        </TableHeader>

                        <TableBody>
                          {filteredStockRequests.map(req => {
                            const isPending = req.status === 'PENDING';
                            const isApproved = req.status === 'APPROVED';
                            const isApproveLoading = actionLoading === `stock-approve-${req.id}`;
                            const isRejectLoading = actionLoading === `stock-reject-${req.id}`;

                            return (
                              <TableRow key={req.id} className={`ra-menu-trow ${isPending ? 'ra-req-row-pending' : ''}`}>
                                <TableCell className="ra-menu-td ra-menu-td-id">
                                  <span className="ra-item-id-badge">#SR-{req.id}</span>
                                </TableCell>
                                <TableCell className="ra-menu-td" style={{ fontSize: '0.80rem', color: 'var(--text-secondary)' }}>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{formatRequestDate(req.createdAt).split(',')[0]}</span>
                                    <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>{formatRequestDate(req.createdAt).split(',')[1] || ''}</span>
                                  </div>
                                </TableCell>
                                <TableCell className="ra-menu-td">
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    <strong style={{ fontSize: '0.88rem' }}>{req.customerName || 'Customer'}</strong>
                                    <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>#ZB{req.customerId}</span>
                                  </div>
                                </TableCell>
                                <TableCell className="ra-menu-td ra-menu-td-dish">
                                  <strong className="ra-item-name">{req.menuItemName || `Dish #${req.menuItemId}`}</strong>
                                  <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginLeft: '4px' }}>#{req.menuItemId}</span>
                                </TableCell>
                                <TableCell className="ra-menu-td ra-menu-td-center">
                                  <span className="ra-req-qty-badge is-requested">
                                    {req.requestedQuantity}
                                  </span>
                                </TableCell>
                                <TableCell className="ra-menu-td ra-menu-td-center">
                                  <span className="ra-req-qty-badge is-stock">
                                    {req.availableQuantity}
                                  </span>
                                </TableCell>
                                <TableCell className="ra-menu-td ra-menu-td-center">
                                  <span className="ra-req-qty-badge is-extra">
                                    +{req.additionalQuantity}
                                  </span>
                                </TableCell>
                                <TableCell className="ra-menu-td ra-menu-td-center">
                                  <span className={`ra-status-pill ${isPending ? 'ra-status-placed' : isApproved ? 'ra-status-delivered' : 'ra-status-cancelled'}`}>
                                    {isPending ? 'Pending' : isApproved ? 'Approved ✓' : 'Rejected'}
                                  </span>
                                </TableCell>
                                <TableCell className="ra-menu-td ra-menu-td-right">
                                  {isPending ? (
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', justifyContent: 'flex-end' }}>
                                      <button
                                        type="button"
                                        className="ra-btn ra-btn-sm ra-btn-primary"
                                        disabled={isApproveLoading || isRejectLoading}
                                        onClick={() => handleStockRequestDecision(req.id, 'APPROVE')}
                                        title="Approve this quantity request"
                                      >
                                        {isApproveLoading ? <Loader className="ra-spin" size={12} /> : <CheckCircle2 size={12} />}
                                        <span>Accept</span>
                                      </button>
                                      <button
                                        type="button"
                                        className="ra-btn ra-btn-sm ra-btn-ghost"
                                        style={{ color: 'var(--brand-red)' }}
                                        disabled={isApproveLoading || isRejectLoading}
                                        onClick={() => handleStockRequestDecision(req.id, 'REJECT')}
                                        title="Reject this quantity request"
                                      >
                                        {isRejectLoading ? <Loader className="ra-spin" size={12} /> : <X size={12} />}
                                        <span>Reject</span>
                                      </button>
                                    </div>
                                  ) : (
                                    <span style={{ fontSize: '0.80rem', fontWeight: 700, color: isApproved ? 'var(--status-delivered)' : 'var(--brand-red)' }}>
                                      {isApproved ? '✓ Approved' : '✕ Rejected'}
                                    </span>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>

                        <TableFooter>
                          <TableRow className="ra-menu-tfoot-row">
                            <TableCell colSpan={9} className="ra-menu-td">
                              Showing <strong>{filteredStockRequests.length}</strong> of <strong>{periodTotalCount}</strong> request{periodTotalCount === 1 ? '' : 's'} for selected period
                            </TableCell>
                          </TableRow>
                        </TableFooter>
                      </Table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'analytics' && (
              <div className="ra-view ra-analytics-view">
                <div className="ra-view-header">
                  <div>
                    <h2>Performance & Business Analytics</h2>
                    <p>Real-time revenue metrics, order velocity, inventory health, and sales trends</p>
                  </div>
                  <button className="ra-btn ra-btn-ghost" onClick={() => fetchRestaurantData(false)}>
                    <RefreshCcw size={15} /> Refresh Analytics
                  </button>
                </div>

                <section className="ra-kpi-grid">
                  <div className="ra-kpi-card">
                    <IndianRupee size={20} />
                    <span>Total Revenue</span>
                    <strong>Rs {money(totalRevenue)}</strong>
                  </div>
                  <div className="ra-kpi-card">
                    <ClipboardList size={20} />
                    <span>Active Orders</span>
                    <strong>{activeOrders.length}</strong>
                  </div>
                  <div
                    className={`ra-kpi-card ${pendingStockRequestsCount > 0 ? 'is-highlighted-warning' : ''}`}
                    onClick={() => handleTabChange('stock_requests')}
                    style={{ cursor: 'pointer' }}
                    title="Click to view quantity approval requests"
                  >
                    <Layers size={20} />
                    <span>Quantity Requests</span>
                    <strong style={{ color: pendingStockRequestsCount > 0 ? '#ea580c' : 'inherit' }}>
                      {pendingStockRequestsCount > 0 ? `${pendingStockRequestsCount} Pending` : `${stockRequests.length}`}
                    </strong>
                  </div>
                  <div className="ra-kpi-card">
                    <Utensils size={20} />
                    <span>Menu Items</span>
                    <strong>{menu.length}</strong>
                  </div>
                  <div className="ra-kpi-card">
                    <Clock size={20} />
                    <span>Avg Order</span>
                    <strong>Rs {money(avgOrderValue)}</strong>
                  </div>
                </section>

                <div className="ra-analytics-grid">
                  <SalesTrend data={analytics.dailySales} />
                  <BestsellingItems items={analytics.bestsellingItems} />
                  <section className="ra-panel">
                    <div className="ra-section-title">
                      <ClipboardList size={18} />
                      <div>
                        <h2>Order Mix</h2>
                        <p>Current operational load</p>
                      </div>
                    </div>
                    <div className="ra-status-list is-large">
                      {statusCounts.map(item => (
                        <div key={item.key}>
                          <span>{item.label}</span>
                          <b>{item.count}</b>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            )}

            {activeTab === 'ai-ops' && (
              <div className="ra-ai-grid">
                <section className="ra-panel">
                  <div className="ra-section-title">
                    <Bot size={18} />
                    <div>
                      <h2>Review Summary</h2>
                      <p>Customer sentiment and reply drafts</p>
                    </div>
                  </div>

                  {aiReviewsLoading ? (
                    <ZingBiteInlineLoader logoSize={32} message="Analyzing review sentiment..." minHeight="120px" />
                  ) : aiReviews ? (
                    <div className="ra-ai-summary">
                      <strong>{aiReviews.overallSentimentScore || 0}%</strong>
                      <p>{aiReviews.summaryText || 'No summary available.'}</p>
                      <div className="ra-tag-row">
                        {(aiReviews.positiveTags || []).map(tag => <span key={`pos-${tag}`}>{tag}</span>)}
                        {(aiReviews.negativeTags || []).map(tag => <span className="is-danger" key={`neg-${tag}`}>{tag}</span>)}
                      </div>
                    </div>
                  ) : (
                    <EmptyState icon={MessageSquare} title="No AI summary" body="Review insights appear once reviews exist." />
                  )}

                  <div className="ra-review-list">
                    {restaurantReviewsLoading ? (
                      <ZingBiteInlineLoader logoSize={32} message="Loading reviews..." minHeight="120px" />
                    ) : restaurantReviews.length === 0 ? (
                      <EmptyState icon={MessageSquare} title="No reviews yet" />
                    ) : (
                      restaurantReviews.map(review => (
                        <article className="ra-review-row" key={review.id}>
                          <div className="ra-review-head">
                            <strong>{review.username}</strong>
                            {renderStars(review.rating)}
                          </div>
                          <p>{review.comment}</p>
                          {review.restaurantReply && !reviewReplyDrafts[review.id] && (
                            <div className="ra-reply-box">
                              <small>Saved reply</small>
                              <span>{review.restaurantReply}</span>
                            </div>
                          )}
                          {reviewReplyDrafts[review.id] ? (
                            <div className="ra-reply-editor">
                              <textarea
                                rows="3"
                                value={reviewReplyDrafts[review.id]}
                                onChange={event => setReviewReplyDrafts(prev => ({ ...prev, [review.id]: event.target.value }))}
                              />
                              <div className="ra-card-actions">
                                <button
                                  className="ra-btn ra-btn-primary"
                                  disabled={draftReplyLoading[review.id]}
                                  onClick={() => handleSendDraftReply(review.id)}
                                >
                                  {draftReplyLoading[review.id] ? <Loader className="ra-spin" size={14} /> : 'Save Reply'}
                                </button>
                                <button
                                  className="ra-btn ra-btn-ghost"
                                  onClick={() => setReviewReplyDrafts(prev => {
                                    const copy = { ...prev };
                                    delete copy[review.id];
                                    return copy;
                                  })}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              className="ra-btn ra-btn-ghost"
                              disabled={draftReplyLoading[review.id]}
                              onClick={() => handleGenerateReplyDraft(review.id)}
                            >
                              {draftReplyLoading[review.id] ? <Loader className="ra-spin" size={14} /> : <Sparkles size={14} />}
                              {review.restaurantReply ? 'Regenerate Reply' : 'Draft Reply'}
                            </button>
                          )}
                        </article>
                      ))
                    )}
                  </div>
                </section>

                <section className="ra-panel">
                  <div className="ra-section-title">
                    <ChefHat size={18} />
                    <div>
                      <h2>Stock Forecast</h2>
                      <p>Tomorrow demand signals</p>
                    </div>
                  </div>

                  {aiInventoryLoading ? (
                    <ZingBiteInlineLoader logoSize={32} message="Generating demand forecast..." minHeight="120px" />
                  ) : aiInventory.length === 0 ? (
                    <EmptyState icon={ChefHat} title="No forecast" />
                  ) : (
                    <div className="ra-forecast-list">
                      {aiInventory.slice(0, 6).map(item => (
                        <div className="ra-forecast-row" key={item.menuId || item.itemName}>
                          <div>
                            <strong>{item.itemName}</strong>
                            <span>{item.reason}</span>
                          </div>
                          <b>{item.predictedQuantity} units</b>
                          {Number(item.currentStock) < Number(item.predictedQuantity) && (
                            <small>Order {Number(item.predictedQuantity) - Number(item.currentStock)} more</small>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </section>
        </div>

        {(() => {
          const drawerContent = (
            <div className="ra-drawer-surface-root">
              {/* Full-Bleed Red Header with Neumorphic Logo, Title, and Close Button - Only on selection screen */}
                    {drawerScreen === 'select' && (
                      <header className="ra-drawer-hero-header">
                        {/* Embossed Neumorphic ZingBite Logo */}
                        <div className="ra-drawer-logo-embossed" aria-hidden="true">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4" />
                          </svg>
                        </div>

                        {/* Top Row: Close Button */}
                        <div className="ra-drawer-hero-top">
                          <div />
                          <button
                            type="button"
                            className="ra-drawer-hero-close-btn"
                            onClick={closeDrawer}
                            aria-label="Close"
                            title="Close"
                          >
                            <X size={20} />
                          </button>
                        </div>

                        {/* Header Title & Subtitle with Neumorphic Embossed Capsule */}
                        <div className="ra-drawer-hero-content">
                          <div className="ra-drawer-hero-title-box">
                            <h2 className="ra-drawer-hero-title">Add to Menu</h2>
                            <p className="ra-drawer-hero-subtitle">A branded visual opening.</p>
                          </div>
                        </div>
                      </header>
                    )}

                    {/* Drawer Content */}
                    <div
                      className="ra-drawer-body"
                      ref={el => {
                        if (el && !bodyRefs.current.includes(el)) {
                          bodyRefs.current.push(el);
                        }
                      }}
                      onScroll={handleDrawerScroll}
                    >
                {drawerScreen === 'select' ? (
                  <div className={`ra-drawer-select-screen ${isTransitioningScreen ? 'is-exiting-left' : 'is-entering'}`}>
                    <div className="ra-drawer-action-label">CHOOSE AN ACTION</div>

                    <div className="ra-drawer-cards-grid">
                      {/* Option 1: Add Item Card */}
                      <button
                        type="button"
                        className="ra-drawer-neumorph-card ra-stagger-card-1"
                        onClick={() => navigateToForm('item')}
                        aria-label="Add Item - Individual menu item"
                      >
                        <div className="ra-drawer-card-icon-neumorph">
                          <Utensils size={22} />
                        </div>
                        <div className="ra-drawer-card-info">
                          <h3 className="ra-drawer-card-title">Add Item</h3>
                          <p className="ra-drawer-card-subtitle">Individual menu item</p>
                        </div>
                        <div className="ra-drawer-card-arrow-neumorph" aria-hidden="true">
                          <ChevronRight size={16} />
                        </div>
                      </button>

                      {/* Option 2: Add Combo Card */}
                      <button
                        type="button"
                        className="ra-drawer-neumorph-card ra-stagger-card-2"
                        onClick={() => navigateToForm('combo')}
                        aria-label="Add Combo - Bundled meal"
                      >
                        <div className="ra-drawer-card-icon-neumorph is-combo">
                          <Flame size={22} />
                        </div>
                        <div className="ra-drawer-card-info">
                          <h3 className="ra-drawer-card-title">Add Combo</h3>
                          <p className="ra-drawer-card-subtitle">Bundled meal</p>
                        </div>
                        <div className="ra-drawer-card-arrow-neumorph" aria-hidden="true">
                          <ChevronRight size={16} />
                        </div>
                      </button>
                    </div>
                  </div>
                ) : drawerScreen === 'item' ? (
                  <div className={`ra-property-panel-screen ${isTransitioningScreen ? 'is-exiting-right' : 'is-entering'}`}>
                    <div className="ra-form-top-bar">
                      <button
                        type="button"
                        className="ra-drawer-form-back-btn"
                        onClick={navigateBackToSelect}
                        aria-label="Back to selection"
                      >
                        <ArrowLeft size={16} />
                        <span>Back</span>
                      </button>
                      <h3 className="ra-form-top-title">Add Item</h3>
                      <button
                        type="button"
                        className="ra-drawer-form-close-btn"
                        onClick={closeDrawer}
                        aria-label="Close drawer"
                        title="Close"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <p className="ra-property-panel-hint">
                      Click any row to edit that property. Changes are retained when you move to another row.
                    </p>

                    <div className="ra-property-panel-rows" role="list">
                      {/* 1. Item name */}
                      <div
                        className={`ra-property-row ${activeProperty === 'itemName' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveProperty('itemName');
                          setCategoryDropdownOpen(false);
                          setFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveProperty('itemName');
                            setCategoryDropdownOpen(false);
                            setFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Utensils size={16} />
                          </span>
                          <span className="ra-property-label">Item name</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeProperty === 'itemName' ? (
                            <input
                              type="text"
                              className="ra-property-inline-input"
                              autoFocus
                              placeholder="Enter item name"
                              value={newItemForm.itemName}
                              onChange={(e) => setNewItemForm(prev => ({ ...prev, itemName: e.target.value }))}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  setActiveProperty('description');
                                  setCategoryDropdownOpen(false);
                                  setFoodTypeDropdownOpen(false);
                                }
                              }}
                            />
                          ) : (
                            <span className={`ra-property-value-text ${!newItemForm.itemName ? 'is-placeholder' : ''}`}>
                              {newItemForm.itemName || 'Enter item name'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 2. Description */}
                      <div
                        className={`ra-property-row ${activeProperty === 'description' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveProperty('description');
                          setCategoryDropdownOpen(false);
                          setFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveProperty('description');
                            setCategoryDropdownOpen(false);
                            setFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <FileText size={16} />
                          </span>
                          <span className="ra-property-label">Description</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeProperty === 'description' ? (
                            <textarea
                              rows={2}
                              className="ra-property-inline-textarea"
                              autoFocus
                              placeholder="Describe the item"
                              value={newItemForm.description}
                              onChange={(e) => setNewItemForm(prev => ({ ...prev, description: e.target.value }))}
                              onClick={(e) => e.stopPropagation()}
                            />
                          ) : (
                            <span className={`ra-property-value-text ${!newItemForm.description ? 'is-placeholder' : ''}`}>
                              {newItemForm.description || 'Describe the item'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 3. Price */}
                      <div
                        className={`ra-property-row ${activeProperty === 'price' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveProperty('price');
                          setCategoryDropdownOpen(false);
                          setFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveProperty('price');
                            setCategoryDropdownOpen(false);
                            setFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <IndianRupee size={16} />
                          </span>
                          <span className="ra-property-label">Price</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeProperty === 'price' ? (
                            <div className="ra-property-input-addon-wrap" onClick={(e) => e.stopPropagation()}>
                              <span className="ra-property-addon-symbol">₹</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                className="ra-property-inline-input ra-no-spinner"
                                autoFocus
                                placeholder="Enter price"
                                value={newItemForm.price}
                                onChange={(e) => setNewItemForm(prev => ({ ...prev, price: e.target.value }))}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    setActiveProperty('quantity');
                                    setCategoryDropdownOpen(false);
                                    setFoodTypeDropdownOpen(false);
                                  }
                                }}
                              />
                            </div>
                          ) : (
                            <span className={`ra-property-value-text ${!newItemForm.price ? 'is-placeholder' : ''}`}>
                              {newItemForm.price ? `₹ ${Number(newItemForm.price).toFixed(2)}` : 'Enter price'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 4. Quantity */}
                      <div
                        className={`ra-property-row ${activeProperty === 'quantity' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveProperty('quantity');
                          setCategoryDropdownOpen(false);
                          setFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveProperty('quantity');
                            setCategoryDropdownOpen(false);
                            setFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Package size={16} />
                          </span>
                          <span className="ra-property-label">Quantity</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeProperty === 'quantity' ? (
                            <input
                              type="number"
                              min="1"
                              step="1"
                              className="ra-property-inline-input ra-no-spinner"
                              autoFocus
                              placeholder="Enter quantity"
                              value={newItemForm.quantity}
                              onChange={(e) => setNewItemForm(prev => ({ ...prev, quantity: e.target.value }))}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  setActiveProperty('serves');
                                  setCategoryDropdownOpen(false);
                                  setFoodTypeDropdownOpen(false);
                                }
                              }}
                            />
                          ) : (
                            <span className={`ra-property-value-text ${!newItemForm.quantity ? 'is-placeholder' : ''}`}>
                              {newItemForm.quantity ? String(newItemForm.quantity) : 'Enter quantity'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 5. Serves */}
                      <div
                        className={`ra-property-row ${activeProperty === 'serves' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveProperty('serves');
                          setCategoryDropdownOpen(false);
                          setFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveProperty('serves');
                            setCategoryDropdownOpen(false);
                            setFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <CircleDot size={16} />
                          </span>
                          <span className="ra-property-label">Serves</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeProperty === 'serves' ? (
                            <input
                              type="number"
                              min="1"
                              max="100"
                              step="1"
                              className="ra-property-inline-input ra-no-spinner"
                              autoFocus
                              placeholder="e.g. 1-2 people"
                              value={newItemForm.serves}
                              onChange={(e) => setNewItemForm(prev => ({ ...prev, serves: e.target.value }))}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  setActiveProperty('preparationTime');
                                  setCategoryDropdownOpen(false);
                                  setFoodTypeDropdownOpen(false);
                                }
                              }}
                            />
                          ) : (
                            <span className={`ra-property-value-text ${!newItemForm.serves ? 'is-placeholder' : ''}`}>
                              {newItemForm.serves
                                ? (Number(newItemForm.serves) === 1 ? '1 person' : `${newItemForm.serves} people`)
                                : 'e.g. 1-2 people'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 6. Preparation time */}
                      <div
                        className={`ra-property-row ${activeProperty === 'preparationTime' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveProperty('preparationTime');
                          setCategoryDropdownOpen(false);
                          setFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveProperty('preparationTime');
                            setCategoryDropdownOpen(false);
                            setFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Timer size={16} />
                          </span>
                          <span className="ra-property-label">Preparation time</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeProperty === 'preparationTime' ? (
                            <div className="ra-property-input-addon-wrap" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="number"
                                min="1"
                                max="300"
                                step="1"
                                className="ra-property-inline-input ra-no-spinner"
                                autoFocus
                                placeholder="e.g. 20 min"
                                value={newItemForm.preparationTime}
                                onChange={(e) => setNewItemForm(prev => ({ ...prev, preparationTime: e.target.value }))}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    setActiveProperty('category');
                                    setCategoryDropdownOpen(true);
                                    setFoodTypeDropdownOpen(false);
                                  }
                                }}
                              />
                              <span className="ra-property-addon-suffix">min</span>
                            </div>
                          ) : (
                            <span className={`ra-property-value-text ${!newItemForm.preparationTime ? 'is-placeholder' : ''}`}>
                              {newItemForm.preparationTime ? `${newItemForm.preparationTime} min` : 'e.g. 20 min'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 7. Category Custom Dropdown */}
                      <div
                        className={`ra-property-row ra-property-category-row ${activeProperty === 'category' ? 'is-active' : ''} ${categoryDropdownOpen && activeProperty === 'category' ? 'is-dropdown-open' : ''}`}
                        onClick={(e) => {
                          setActiveProperty('category');
                          const rect = e.currentTarget.getBoundingClientRect();
                          setDropdownAnchor({ top: rect.bottom + 6, left: rect.left, width: rect.width });
                          setCategoryDropdownOpen(prev => !prev);
                          setFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveProperty('category');
                            const rect = e.currentTarget.getBoundingClientRect();
                            setDropdownAnchor({ top: rect.bottom + 6, left: rect.left, width: rect.width });
                            setCategoryDropdownOpen(prev => !prev);
                            setFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Tag size={16} />
                          </span>
                          <span className="ra-property-label">Category</span>
                        </div>
                        <div className="ra-property-row-right ra-category-trigger-container">
                          <div className="ra-category-select-display">
                            <span className={`ra-property-value-text ${!newItemForm.category ? 'is-placeholder' : ''}`}>
                              {newItemForm.category || 'Choose category'}
                            </span>
                            <ChevronDown
                              size={15}
                              className={`ra-category-chevron ${categoryDropdownOpen && activeProperty === 'category' ? 'is-open' : ''}`}
                            />
                          </div>
                        </div>
                      </div>

                      {/* 8. Food Type */}
                      <div
                        className={`ra-property-row ra-property-category-row ${activeProperty === 'foodType' ? 'is-active' : ''} ${foodTypeDropdownOpen && activeProperty === 'foodType' ? 'is-dropdown-open' : ''}`}
                        onClick={(e) => {
                          setActiveProperty('foodType');
                          const rect = e.currentTarget.getBoundingClientRect();
                          setDropdownAnchor({ top: rect.bottom + 6, left: rect.left, width: rect.width });
                          setFoodTypeDropdownOpen(prev => !prev);
                          setCategoryDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveProperty('foodType');
                            const rect = e.currentTarget.getBoundingClientRect();
                            setDropdownAnchor({ top: rect.bottom + 6, left: rect.left, width: rect.width });
                            setFoodTypeDropdownOpen(prev => !prev);
                            setCategoryDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Leaf size={16} />
                          </span>
                          <span className="ra-property-label">Food type</span>
                        </div>
                        <div className="ra-property-row-right ra-category-trigger-container">
                          <div className="ra-category-select-display">
                            <div className="ra-dropdown-selected-preview">
                              <FoodTypeSymbol type={newItemForm.foodType || 'veg'} />
                              <span className="ra-property-value-text">
                                {newItemForm.foodType === 'non-veg' ? 'Non-Veg' : newItemForm.foodType === 'beverage' ? 'Beverage' : 'Veg'}
                              </span>
                            </div>
                            <ChevronDown
                              size={15}
                              className={`ra-category-chevron ${foodTypeDropdownOpen && activeProperty === 'foodType' ? 'is-open' : ''}`}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="ra-property-panel-actions">
                      <button
                        type="button"
                        className="ra-btn ra-property-cancel-btn"
                        onClick={closeDrawer}
                        disabled={submitting}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="ra-btn ra-property-submit-btn"
                        onClick={handleAddDish}
                        disabled={submitting}
                      >
                        {submitting && <Loader className="ra-spin" size={15} />}
                        <span>Add Item</span>
                      </button>
                    </div>
                  </div>
                ) : drawerScreen === 'edit_item' ? (
                  <div className={`ra-property-panel-screen ${isTransitioningScreen ? 'is-exiting-right' : 'is-entering'}`}>
                    <div className="ra-form-top-bar">
                      <button
                        type="button"
                        className="ra-drawer-form-back-btn"
                        onClick={closeDrawer}
                        aria-label="Close drawer"
                      >
                        <ArrowLeft size={16} />
                        <span>Close</span>
                      </button>
                      <h3 className="ra-form-top-title">Update Menu Item</h3>
                      <button
                        type="button"
                        className="ra-drawer-form-close-btn"
                        onClick={closeDrawer}
                        aria-label="Close drawer"
                        title="Close"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <p className="ra-property-panel-hint">
                      Click any row to edit that property. Changes are retained when you move to another row.
                    </p>

                    <div className="ra-property-panel-rows" role="list">
                      {/* 1. Item name */}
                      <div
                        className={`ra-property-row ${activeEditProperty === 'name' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveEditProperty('name');
                          setEditCategoryDropdownOpen(false);
                          setEditFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveEditProperty('name');
                            setEditCategoryDropdownOpen(false);
                            setEditFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Utensils size={16} />
                          </span>
                          <span className="ra-property-label">Item name</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeEditProperty === 'name' ? (
                            <input
                              type="text"
                              className="ra-property-inline-input"
                              autoFocus
                              placeholder="Enter item name"
                              value={editDishForm.name}
                              onChange={(e) => setEditDishForm(prev => ({ ...prev, name: e.target.value }))}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  setActiveEditProperty('description');
                                  setEditCategoryDropdownOpen(false);
                                  setEditFoodTypeDropdownOpen(false);
                                }
                              }}
                            />
                          ) : (
                            <span className={`ra-property-value-text ${!editDishForm.name ? 'is-placeholder' : ''}`}>
                              {editDishForm.name || 'Enter item name'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 2. Description */}
                      <div
                        className={`ra-property-row ${activeEditProperty === 'description' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveEditProperty('description');
                          setEditCategoryDropdownOpen(false);
                          setEditFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveEditProperty('description');
                            setEditCategoryDropdownOpen(false);
                            setEditFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <FileText size={16} />
                          </span>
                          <span className="ra-property-label">Description</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeEditProperty === 'description' ? (
                            <textarea
                              rows={2}
                              className="ra-property-inline-textarea"
                              autoFocus
                              placeholder="Describe the dish"
                              value={editDishForm.description}
                              onChange={(e) => setEditDishForm(prev => ({ ...prev, description: e.target.value }))}
                              onClick={(e) => e.stopPropagation()}
                            />
                          ) : (
                            <span className={`ra-property-value-text ${!editDishForm.description ? 'is-placeholder' : ''}`}>
                              {editDishForm.description || 'Describe the dish'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 3. Price */}
                      <div
                        className={`ra-property-row ${activeEditProperty === 'price' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveEditProperty('price');
                          setEditCategoryDropdownOpen(false);
                          setEditFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveEditProperty('price');
                            setEditCategoryDropdownOpen(false);
                            setEditFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <IndianRupee size={16} />
                          </span>
                          <span className="ra-property-label">Price</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeEditProperty === 'price' ? (
                            <div className="ra-property-input-addon-wrap" onClick={(e) => e.stopPropagation()}>
                              <span className="ra-property-addon-symbol">₹</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                className="ra-property-inline-input ra-no-spinner"
                                autoFocus
                                placeholder="Enter price"
                                value={editDishForm.price}
                                onChange={(e) => setEditDishForm(prev => ({ ...prev, price: e.target.value }))}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    setActiveEditProperty('quantity');
                                    setEditCategoryDropdownOpen(false);
                                    setEditFoodTypeDropdownOpen(false);
                                  }
                                }}
                              />
                            </div>
                          ) : (
                            <span className={`ra-property-value-text ${!editDishForm.price ? 'is-placeholder' : ''}`}>
                              {editDishForm.price ? `₹ ${Number(editDishForm.price).toFixed(2)}` : 'Enter price'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 4. Quantity */}
                      <div
                        className={`ra-property-row ${activeEditProperty === 'quantity' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveEditProperty('quantity');
                          setEditCategoryDropdownOpen(false);
                          setEditFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveEditProperty('quantity');
                            setEditCategoryDropdownOpen(false);
                            setEditFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Package size={16} />
                          </span>
                          <span className="ra-property-label">Quantity</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeEditProperty === 'quantity' ? (
                            <input
                              type="number"
                              min="0"
                              max="10000"
                              step="1"
                              className="ra-property-inline-input ra-no-spinner"
                              autoFocus
                              placeholder="e.g. 50"
                              value={editDishForm.quantity}
                              onChange={(e) => setEditDishForm(prev => ({ ...prev, quantity: e.target.value }))}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  setActiveEditProperty('serves');
                                  setEditCategoryDropdownOpen(false);
                                  setEditFoodTypeDropdownOpen(false);
                                }
                              }}
                            />
                          ) : (
                            <span className={`ra-property-value-text ${!editDishForm.quantity ? 'is-placeholder' : ''}`}>
                              {editDishForm.quantity !== '' ? `${editDishForm.quantity} in stock` : 'e.g. 50'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 5. Serves */}
                      <div
                        className={`ra-property-row ${activeEditProperty === 'serves' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveEditProperty('serves');
                          setEditCategoryDropdownOpen(false);
                          setEditFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveEditProperty('serves');
                            setEditCategoryDropdownOpen(false);
                            setEditFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <CircleDot size={16} />
                          </span>
                          <span className="ra-property-label">Serves</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeEditProperty === 'serves' ? (
                            <input
                              type="number"
                              min="1"
                              max="50"
                              step="1"
                              className="ra-property-inline-input ra-no-spinner"
                              autoFocus
                              placeholder="e.g. 1"
                              value={editDishForm.serves}
                              onChange={(e) => setEditDishForm(prev => ({ ...prev, serves: e.target.value }))}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  setActiveEditProperty('preparationTime');
                                  setEditCategoryDropdownOpen(false);
                                  setEditFoodTypeDropdownOpen(false);
                                }
                              }}
                            />
                          ) : (
                            <span className={`ra-property-value-text ${!editDishForm.serves ? 'is-placeholder' : ''}`}>
                              {editDishForm.serves
                                ? (Number(editDishForm.serves) === 1 ? '1 person' : `${editDishForm.serves} people`)
                                : 'e.g. 1'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 6. Preparation time */}
                      <div
                        className={`ra-property-row ${activeEditProperty === 'preparationTime' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveEditProperty('preparationTime');
                          setEditCategoryDropdownOpen(false);
                          setEditFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveEditProperty('preparationTime');
                            setEditCategoryDropdownOpen(false);
                            setEditFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Timer size={16} />
                          </span>
                          <span className="ra-property-label">Preparation time</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeEditProperty === 'preparationTime' ? (
                            <div className="ra-property-input-addon-wrap" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="number"
                                min="1"
                                max="180"
                                step="1"
                                className="ra-property-inline-input ra-no-spinner"
                                autoFocus
                                placeholder="e.g. 20 min"
                                value={editDishForm.preparationTime}
                                onChange={(e) => setEditDishForm(prev => ({ ...prev, preparationTime: e.target.value }))}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    setActiveEditProperty('category');
                                    setEditCategoryDropdownOpen(true);
                                    setEditFoodTypeDropdownOpen(false);
                                  }
                                }}
                              />
                              <span className="ra-property-addon-suffix">min</span>
                            </div>
                          ) : (
                            <span className={`ra-property-value-text ${!editDishForm.preparationTime ? 'is-placeholder' : ''}`}>
                              {editDishForm.preparationTime ? `${editDishForm.preparationTime} min` : 'e.g. 20 min'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 7. Category Custom Dropdown */}
                      <div
                        className={`ra-property-row ra-property-category-row ${activeEditProperty === 'category' ? 'is-active' : ''} ${editCategoryDropdownOpen && activeEditProperty === 'category' ? 'is-dropdown-open' : ''}`}
                        onClick={(e) => {
                          setActiveEditProperty('category');
                          const rect = e.currentTarget.getBoundingClientRect();
                          setDropdownAnchor({ top: rect.bottom + 6, left: rect.left, width: rect.width });
                          setEditCategoryDropdownOpen(prev => !prev);
                          setEditFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveEditProperty('category');
                            const rect = e.currentTarget.getBoundingClientRect();
                            setDropdownAnchor({ top: rect.bottom + 6, left: rect.left, width: rect.width });
                            setEditCategoryDropdownOpen(prev => !prev);
                            setEditFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Tag size={16} />
                          </span>
                          <span className="ra-property-label">Category</span>
                        </div>
                        <div className="ra-property-row-right ra-category-trigger-container">
                          <div className="ra-category-select-display">
                            <span className={`ra-property-value-text ${!editDishForm.category ? 'is-placeholder' : ''}`}>
                              {editDishForm.category || 'Choose category'}
                            </span>
                            <ChevronDown
                              size={15}
                              className={`ra-category-chevron ${editCategoryDropdownOpen && activeEditProperty === 'category' ? 'is-open' : ''}`}
                            />
                          </div>
                        </div>
                      </div>

                      {/* 8. Food Type */}
                      <div
                        className={`ra-property-row ra-property-category-row ${activeEditProperty === 'foodType' ? 'is-active' : ''} ${editFoodTypeDropdownOpen && activeEditProperty === 'foodType' ? 'is-dropdown-open' : ''}`}
                        onClick={(e) => {
                          setActiveEditProperty('foodType');
                          const rect = e.currentTarget.getBoundingClientRect();
                          setDropdownAnchor({ top: rect.bottom + 6, left: rect.left, width: rect.width });
                          setEditFoodTypeDropdownOpen(prev => !prev);
                          setEditCategoryDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveEditProperty('foodType');
                            const rect = e.currentTarget.getBoundingClientRect();
                            setDropdownAnchor({ top: rect.bottom + 6, left: rect.left, width: rect.width });
                            setEditFoodTypeDropdownOpen(prev => !prev);
                            setEditCategoryDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Leaf size={16} />
                          </span>
                          <span className="ra-property-label">Food type</span>
                        </div>
                        <div className="ra-property-row-right ra-category-trigger-container">
                          <div className="ra-category-select-display">
                            <div className="ra-dropdown-selected-preview">
                              <FoodTypeSymbol type={editDishForm.foodType || 'veg'} />
                              <span className="ra-property-value-text">
                                {editDishForm.foodType === 'non-veg' ? 'Non-Veg' : editDishForm.foodType === 'beverage' ? 'Beverage' : 'Veg'}
                              </span>
                            </div>
                            <ChevronDown
                              size={15}
                              className={`ra-category-chevron ${editFoodTypeDropdownOpen && activeEditProperty === 'foodType' ? 'is-open' : ''}`}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="ra-property-panel-actions">
                      <button
                        type="button"
                        className="ra-btn ra-property-cancel-btn"
                        onClick={closeDrawer}
                        disabled={submitting}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="ra-btn ra-property-submit-btn"
                        onClick={handleUpdateDish}
                        disabled={submitting}
                      >
                        {submitting && <Loader className="ra-spin" size={15} />}
                        <span>Update Item</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className={`ra-property-panel-screen ${isTransitioningScreen ? 'is-exiting-right' : 'is-entering'}`}>
                    <div className="ra-form-top-bar">
                      <button
                        type="button"
                        className="ra-drawer-form-back-btn"
                        onClick={navigateBackToSelect}
                        aria-label="Back to selection"
                      >
                        <ArrowLeft size={16} />
                        <span>Back</span>
                      </button>
                      <h3 className="ra-form-top-title">Add Combo</h3>
                      <button
                        type="button"
                        className="ra-drawer-form-close-btn"
                        onClick={closeDrawer}
                        aria-label="Close drawer"
                        title="Close"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <p className="ra-property-panel-hint">
                      Click any row to edit that property. Changes are retained when you move to another row.
                    </p>

                    <div className="ra-property-panel-rows" role="list">
                      {/* Combo Name */}
                      <div
                        className={`ra-property-row ${activeComboProperty === 'name' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveComboProperty('name');
                          setComboFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveComboProperty('name');
                            setComboFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Utensils size={16} />
                          </span>
                          <span className="ra-property-label">Combo name</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeComboProperty === 'name' ? (
                            <input
                              type="text"
                              className="ra-property-inline-input"
                              autoFocus
                              placeholder="Enter combo name"
                              value={comboForm.name}
                              onChange={(e) => setComboForm(prev => ({ ...prev, name: e.target.value }))}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  setActiveComboProperty('description');
                                  setComboFoodTypeDropdownOpen(false);
                                }
                              }}
                            />
                          ) : (
                            <span className={`ra-property-value-text ${!comboForm.name ? 'is-placeholder' : ''}`}>
                              {comboForm.name || 'Enter combo name'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Combo Description */}
                      <div
                        className={`ra-property-row ${activeComboProperty === 'description' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveComboProperty('description');
                          setComboFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveComboProperty('description');
                            setComboFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <FileText size={16} />
                          </span>
                          <span className="ra-property-label">Description</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeComboProperty === 'description' ? (
                            <textarea
                              rows={2}
                              className="ra-property-inline-textarea"
                              autoFocus
                              placeholder="Describe the combo"
                              value={comboForm.description}
                              onChange={(e) => setComboForm(prev => ({ ...prev, description: e.target.value }))}
                              onClick={(e) => e.stopPropagation()}
                            />
                          ) : (
                            <span className={`ra-property-value-text ${!comboForm.description ? 'is-placeholder' : ''}`}>
                              {comboForm.description || 'Describe the combo'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Combo Price */}
                      <div
                        className={`ra-property-row ${activeComboProperty === 'price' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveComboProperty('price');
                          setComboFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveComboProperty('price');
                            setComboFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <IndianRupee size={16} />
                          </span>
                          <span className="ra-property-label">Price</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeComboProperty === 'price' ? (
                            <div className="ra-property-input-addon-wrap" onClick={(e) => e.stopPropagation()}>
                              <span className="ra-property-addon-symbol">₹</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                className="ra-property-inline-input ra-no-spinner"
                                autoFocus
                                placeholder="Enter price"
                                value={comboForm.price}
                                onChange={(e) => setComboForm(prev => ({ ...prev, price: e.target.value }))}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    setActiveComboProperty('serves');
                                    setComboFoodTypeDropdownOpen(false);
                                  }
                                }}
                              />
                            </div>
                          ) : (
                            <span className={`ra-property-value-text ${!comboForm.price ? 'is-placeholder' : ''}`}>
                              {comboForm.price ? `₹ ${Number(comboForm.price).toFixed(2)}` : 'Enter price'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Combo Serves */}
                      <div
                        className={`ra-property-row ${activeComboProperty === 'serves' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveComboProperty('serves');
                          setComboFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveComboProperty('serves');
                            setComboFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <CircleDot size={16} />
                          </span>
                          <span className="ra-property-label">Serves</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeComboProperty === 'serves' ? (
                            <input
                              type="number"
                              min="1"
                              max="100"
                              step="1"
                              className="ra-property-inline-input ra-no-spinner"
                              autoFocus
                              placeholder="e.g. 2-4 people"
                              value={comboForm.serves}
                              onChange={(e) => setComboForm(prev => ({ ...prev, serves: e.target.value }))}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  setActiveComboProperty('preparationTime');
                                  setComboFoodTypeDropdownOpen(false);
                                }
                              }}
                            />
                          ) : (
                            <span className={`ra-property-value-text ${!comboForm.serves ? 'is-placeholder' : ''}`}>
                              {comboForm.serves
                                ? (Number(comboForm.serves) === 1 ? '1 person' : `${comboForm.serves} people`)
                                : 'e.g. 2-4 people'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Combo Prep Time */}
                      <div
                        className={`ra-property-row ${activeComboProperty === 'preparationTime' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveComboProperty('preparationTime');
                          setComboFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveComboProperty('preparationTime');
                            setComboFoodTypeDropdownOpen(false);
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Timer size={16} />
                          </span>
                          <span className="ra-property-label">Preparation time</span>
                        </div>
                        <div className="ra-property-row-right">
                          {activeComboProperty === 'preparationTime' ? (
                            <div className="ra-property-input-addon-wrap" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="number"
                                min="1"
                                max="300"
                                step="1"
                                className="ra-property-inline-input ra-no-spinner"
                                autoFocus
                                placeholder="e.g. 30 min"
                                value={comboForm.preparationTime}
                                onChange={(e) => setComboForm(prev => ({ ...prev, preparationTime: e.target.value }))}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    setActiveComboProperty('foodType');
                                    setComboFoodTypeDropdownOpen(true);
                                  }
                                }}
                              />
                              <span className="ra-property-addon-suffix">min</span>
                            </div>
                          ) : (
                            <span className={`ra-property-value-text ${!comboForm.preparationTime ? 'is-placeholder' : ''}`}>
                              {comboForm.preparationTime ? `${comboForm.preparationTime} min` : 'e.g. 30 min'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Combo Food Type */}
                      <div
                        className={`ra-property-row ra-property-category-row ${activeComboProperty === 'foodType' ? 'is-active' : ''} ${comboFoodTypeDropdownOpen && activeComboProperty === 'foodType' ? 'is-dropdown-open' : ''}`}
                        onClick={(e) => {
                          setActiveComboProperty('foodType');
                          const rect = e.currentTarget.getBoundingClientRect();
                          setDropdownAnchor({ top: rect.bottom + 6, left: rect.left, width: rect.width });
                          setComboFoodTypeDropdownOpen(prev => !prev);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveComboProperty('foodType');
                            const rect = e.currentTarget.getBoundingClientRect();
                            setDropdownAnchor({ top: rect.bottom + 6, left: rect.left, width: rect.width });
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Leaf size={16} />
                          </span>
                          <span className="ra-property-label">Food type</span>
                        </div>
                        <div className="ra-property-row-right ra-category-trigger-container">
                          <div className="ra-category-select-display">
                            <div className="ra-dropdown-selected-preview">
                              <FoodTypeSymbol type={comboForm.foodType || 'veg'} />
                              <span className="ra-property-value-text">
                                {comboForm.foodType === 'non-veg' ? 'Non-Veg' : comboForm.foodType === 'beverage' ? 'Beverage' : 'Veg'}
                              </span>
                            </div>
                            <ChevronDown
                              size={15}
                              className={`ra-category-chevron ${comboFoodTypeDropdownOpen && activeComboProperty === 'foodType' ? 'is-open' : ''}`}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Combo Items Selection */}
                      <div
                        className={`ra-property-row ${activeComboProperty === 'items' ? 'is-active' : ''}`}
                        onClick={() => {
                          setActiveComboProperty('items');
                          setComboFoodTypeDropdownOpen(false);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveComboProperty('items');
                          }
                        }}
                      >
                        <div className="ra-property-row-left">
                          <span className="ra-property-icon-box">
                            <Layers size={16} />
                          </span>
                          <span className="ra-property-label">Included items</span>
                        </div>
                        <div className="ra-property-row-right">
                          <span className={`ra-property-value-text ${comboForm.menuIds.length === 0 ? 'is-placeholder' : ''}`}>
                            {comboForm.menuIds.length === 0
                              ? 'Select items'
                              : `${comboForm.menuIds.length} ${comboForm.menuIds.length === 1 ? 'item' : 'items'} selected`}
                          </span>
                        </div>
                      </div>

                      {activeComboProperty === 'items' && (
                        <div className="ra-property-combo-items-panel" onClick={(e) => e.stopPropagation()}>
                          <div className="ra-combo-picker">
                            {regularMenuItems.length === 0 ? (
                              <span className="ra-combo-empty-hint">No regular items available. Add items first.</span>
                            ) : (
                              regularMenuItems.map(item => {
                                const isChecked = comboForm.menuIds.includes(item.menuId);
                                return (
                                  <label key={item.menuId} className="ra-combo-checkbox-label">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => toggleComboItem(item.menuId)}
                                    />
                                    <span>{getMenuName(item)}</span>
                                  </label>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="ra-property-panel-actions">
                      <button
                        type="button"
                        className="ra-btn ra-property-cancel-btn"
                        onClick={closeDrawer}
                        disabled={submitting}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="ra-btn ra-property-submit-btn"
                        onClick={handleCreateCombo}
                        disabled={submitting}
                      >
                        {submitting && <Loader className="ra-spin" size={15} />}
                        <span>Add Combo</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );

          return showDrawer && typeof document !== 'undefined' && createPortal(
            <div
              className={`ra-drawer-backdrop ${isClosingDrawer ? 'is-closing' : 'is-opening'}`}
              onClick={closeDrawer}
              role="dialog"
              aria-modal="true"
              aria-label="Add Menu Item or Combo Drawer"
            >
              <section
                className={`ra-slide-drawer ${isClosingDrawer ? 'is-closing' : 'is-opening'}`}
                onClick={event => event.stopPropagation()}
              >
                {[1, 2, 3, 4, 5, 6].map((sliceIndex) => (
                  <div
                    key={sliceIndex}
                    className={`ra-drawer-slice ra-slice-${sliceIndex}`}
                    aria-hidden={sliceIndex !== 1}
                  >
                    {drawerContent}
                  </div>
                ))}

                {/* Floating Unclipped Dropdown Popups Layer */}
                {categoryDropdownOpen && activeProperty === 'category' && dropdownAnchor && (
                  <div
                    className="ra-category-dropdown-menu is-floating"
                    style={{
                      position: 'fixed',
                      top: dropdownAnchor.top,
                      left: dropdownAnchor.left,
                      width: Math.max(240, dropdownAnchor.width),
                      zIndex: 100000
                    }}
                    onClick={e => e.stopPropagation()}
                    role="listbox"
                    aria-label="Category Selection"
                  >
                    <div className="ra-category-dropdown-scroller">
                      {MENU_CATEGORIES.map((cat, idx) => {
                        const isSelected = newItemForm.category === cat;
                        return (
                          <div
                            key={cat}
                            role="option"
                            aria-selected={isSelected}
                            tabIndex={0}
                            className={`ra-category-dropdown-option ${isSelected ? 'is-selected' : ''}`}
                            style={{ '--option-index': idx }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setNewItemForm(prev => ({ ...prev, category: cat }));
                              setCategoryDropdownOpen(false);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setNewItemForm(prev => ({ ...prev, category: cat }));
                                setCategoryDropdownOpen(false);
                              }
                            }}
                          >
                            <span>{cat}</span>
                            {isSelected && <CheckCircle2 size={14} className="ra-category-option-check" />}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {foodTypeDropdownOpen && activeProperty === 'foodType' && dropdownAnchor && (
                  <div
                    className="ra-category-dropdown-menu is-floating"
                    style={{
                      position: 'fixed',
                      top: dropdownAnchor.top,
                      left: dropdownAnchor.left,
                      width: Math.max(240, dropdownAnchor.width),
                      zIndex: 100000
                    }}
                    onClick={e => e.stopPropagation()}
                    role="listbox"
                    aria-label="Food Type Selection"
                  >
                    <div className="ra-category-dropdown-scroller">
                      {FOOD_TYPE_OPTIONS.map((ft, idx) => {
                        const isSelected = (newItemForm.foodType || 'veg') === ft.id;
                        return (
                          <div
                            key={ft.id}
                            role="option"
                            aria-selected={isSelected}
                            tabIndex={0}
                            className={`ra-category-dropdown-option ${isSelected ? 'is-selected' : ''}`}
                            style={{ '--option-index': idx }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setNewItemForm(prev => ({ ...prev, foodType: ft.id }));
                              setFoodTypeDropdownOpen(false);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setNewItemForm(prev => ({ ...prev, foodType: ft.id }));
                                setFoodTypeDropdownOpen(false);
                              }
                            }}
                          >
                            <div className="ra-dropdown-option-content">
                              <FoodTypeSymbol type={ft.id} />
                              <span>{ft.label}</span>
                            </div>
                            {isSelected && <CheckCircle2 size={14} className="ra-category-option-check" />}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {editCategoryDropdownOpen && activeEditProperty === 'category' && dropdownAnchor && (
                  <div
                    className="ra-category-dropdown-menu is-floating"
                    style={{
                      position: 'fixed',
                      top: dropdownAnchor.top,
                      left: dropdownAnchor.left,
                      width: Math.max(240, dropdownAnchor.width),
                      zIndex: 100000
                    }}
                    onClick={e => e.stopPropagation()}
                    role="listbox"
                    aria-label="Category Selection"
                  >
                    <div className="ra-category-dropdown-scroller">
                      {MENU_CATEGORIES.map((cat, idx) => {
                        const isSelected = editDishForm.category === cat;
                        return (
                          <div
                            key={cat}
                            role="option"
                            aria-selected={isSelected}
                            tabIndex={0}
                            className={`ra-category-dropdown-option ${isSelected ? 'is-selected' : ''}`}
                            style={{ '--option-index': idx }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditDishForm(prev => ({ ...prev, category: cat }));
                              setEditCategoryDropdownOpen(false);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setEditDishForm(prev => ({ ...prev, category: cat }));
                                setEditCategoryDropdownOpen(false);
                              }
                            }}
                          >
                            <span>{cat}</span>
                            {isSelected && <CheckCircle2 size={14} className="ra-category-option-check" />}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {editFoodTypeDropdownOpen && activeEditProperty === 'foodType' && dropdownAnchor && (
                  <div
                    className="ra-category-dropdown-menu is-floating"
                    style={{
                      position: 'fixed',
                      top: dropdownAnchor.top,
                      left: dropdownAnchor.left,
                      width: Math.max(240, dropdownAnchor.width),
                      zIndex: 100000
                    }}
                    onClick={e => e.stopPropagation()}
                    role="listbox"
                    aria-label="Food Type Selection"
                  >
                    <div className="ra-category-dropdown-scroller">
                      {FOOD_TYPE_OPTIONS.map((ft, idx) => {
                        const isSelected = (editDishForm.foodType || 'veg') === ft.id;
                        return (
                          <div
                            key={ft.id}
                            role="option"
                            aria-selected={isSelected}
                            tabIndex={0}
                            className={`ra-category-dropdown-option ${isSelected ? 'is-selected' : ''}`}
                            style={{ '--option-index': idx }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditDishForm(prev => ({ ...prev, foodType: ft.id, dietType: ft.id }));
                              setEditFoodTypeDropdownOpen(false);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setEditDishForm(prev => ({ ...prev, foodType: ft.id, dietType: ft.id }));
                                setEditFoodTypeDropdownOpen(false);
                              }
                            }}
                          >
                            <div className="ra-dropdown-option-content">
                              <FoodTypeSymbol type={ft.id} />
                              <span>{ft.label}</span>
                            </div>
                            {isSelected && <CheckCircle2 size={14} className="ra-category-option-check" />}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {comboFoodTypeDropdownOpen && activeComboProperty === 'foodType' && dropdownAnchor && (
                  <div
                    className="ra-category-dropdown-menu is-floating"
                    style={{
                      position: 'fixed',
                      top: dropdownAnchor.top,
                      left: dropdownAnchor.left,
                      width: Math.max(240, dropdownAnchor.width),
                      zIndex: 100000
                    }}
                    onClick={e => e.stopPropagation()}
                    role="listbox"
                    aria-label="Combo Food Type Selection"
                  >
                    <div className="ra-category-dropdown-scroller">
                      {FOOD_TYPE_OPTIONS.map((ft, idx) => {
                        const isSelected = (comboForm.foodType || 'veg') === ft.id;
                        return (
                          <div
                            key={ft.id}
                            role="option"
                            aria-selected={isSelected}
                            tabIndex={0}
                            className={`ra-category-dropdown-option ${isSelected ? 'is-selected' : ''}`}
                            style={{ '--option-index': idx }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setComboForm(prev => ({ ...prev, foodType: ft.id }));
                              setComboFoodTypeDropdownOpen(false);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setComboForm(prev => ({ ...prev, foodType: ft.id }));
                                setComboFoodTypeDropdownOpen(false);
                              }
                            }}
                          >
                            <div className="ra-dropdown-option-content">
                              <FoodTypeSymbol type={ft.id} />
                              <span>{ft.label}</span>
                            </div>
                            {isSelected && <CheckCircle2 size={14} className="ra-category-option-check" />}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            </div>,
            document.body
          );
        })()}
        {activeChatOrderId && (
          <ChatWidget
            key={activeChatOrderId}
            type="order"
            targetId={activeChatOrderId}
            peerLabel="Customer"
            inFrame={true}
            userId={user?.userID || user?.userId}
            userName={user?.userName || user?.username}
            initialOpen={true}
            onClose={() => setActiveChatOrderId(null)}
          />
        )}
      </main>
    </>
  );
};

const restaurantAdminStyles = `
  .ra-page {
    position: relative;
    min-height: 100vh;
    background: var(--bg-main);
    color: var(--text-primary);
    padding: 28px clamp(14px, 3vw, 34px) 42px;
  }

  .ra-center {
    display: grid;
    place-items: center;
  }

  .ra-spin {
    animation: ra-spin 0.85s linear infinite;
    color: var(--brand-red);
  }

  @keyframes ra-spin {
    to { transform: rotate(360deg); }
  }

  .ra-topbar,
  .ra-kpi-card,
  .ra-sidebar,
  .ra-panel,
  .ra-order-card,
  .ra-onboard-shell,
  .ra-access-panel {
    background: var(--surface-card);
    border: 1px solid var(--border-medium);
    border-radius: 8px;
    box-shadow: var(--shadow-sm);
  }

  .ra-topbar {
    display: grid;
    grid-template-columns: 92px minmax(0, 1fr) auto;
    gap: 18px;
    align-items: center;
    max-width: 1360px;
    margin: 0 auto 18px;
    padding: 16px;
    border-top: 3px solid var(--brand-red);
  }

  .ra-topbar > img {
    width: 92px;
    height: 92px;
    object-fit: cover;
    border-radius: 8px;
    border: 1px solid var(--border-light);
    background: var(--bg-surface);
  }

  .ra-topbar-copy {
    min-width: 0;
  }

  .ra-title-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 6px;
  }

  .ra-title-row h1,
  .ra-view-header h2,
  .ra-section-title h2,
  .ra-onboard-intro h1,
  .ra-access-panel h1 {
    margin: 0;
    color: var(--text-primary);
    letter-spacing: 0;
  }

  .ra-title-row h1 {
    font-size: clamp(1.45rem, 3vw, 2.2rem);
    line-height: 1.05;
  }

  .ra-topbar-copy p {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 0 0 8px;
    color: var(--text-secondary);
    min-width: 0;
  }

  .ra-tag-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .ra-tag-row span {
    display: inline-flex;
    align-items: center;
    min-height: 26px;
    padding: 4px 9px;
    border-radius: 8px;
    background: var(--brand-tint);
    border: 1px solid var(--card-border);
    color: var(--brand-red);
    font-size: 0.78rem;
    font-weight: 750;
  }

  .ra-tag-row .is-danger {
    background: rgba(226, 55, 68, 0.08);
    border-color: rgba(226, 55, 68, 0.18);
    color: var(--danger);
  }

  .ra-open-pill,
  .ra-status-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 26px;
    padding: 4px 10px;
    border-radius: 8px;
    font-size: 0.76rem;
    font-weight: 800;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .ra-open-pill.is-open {
    background: rgba(96, 178, 70, 0.12);
    color: var(--success);
  }

  .ra-open-pill.is-closed {
    background: rgba(226, 55, 68, 0.1);
    color: var(--danger);
  }

  .ra-topbar-actions,
  .ra-inline-actions,
  .ra-header-actions,
  .ra-card-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .ra-topbar-actions {
    justify-content: flex-end;
  }

  .ra-btn,
  .ra-icon-btn,
  .ra-filter-row button,
  .ra-nav button {
    border: 1px solid var(--border-medium);
    border-radius: 8px;
    background: var(--bg-card);
    color: var(--text-primary);
    cursor: pointer;
    font-weight: 800;
    transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease, transform 0.18s ease;
  }

  .ra-btn {
    min-height: 38px;
    padding: 9px 13px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    font-size: 0.88rem;
  }

  .ra-btn:disabled,
  .ra-icon-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .ra-btn:not(:disabled):hover,
  .ra-icon-btn:not(:disabled):hover,
  .ra-filter-row button:hover,
  .ra-nav button:hover {
    border-color: var(--brand-red);
    color: var(--brand-red);
  }

  .ra-btn-primary {
    background: var(--brand-red);
    border-color: var(--brand-red);
    color: #fff;
  }

  .ra-btn-primary:not(:disabled):hover {
    background: var(--brand-red-hover);
    border-color: var(--brand-red-hover);
    color: #fff;
  }

  .ra-btn-success {
    background: rgba(96, 178, 70, 0.12);
    border-color: rgba(96, 178, 70, 0.32);
    color: var(--success);
  }

  .ra-btn-ghost {
    background: var(--bg-surface);
  }

  .ra-icon-btn {
    width: 38px;
    height: 38px;
    display: inline-grid;
    place-items: center;
    flex: 0 0 auto;
  }

  .ra-btn-full {
    width: 100%;
  }

  .ra-kpi-grid {
    width: 100%;
    margin: 0 0 20px;
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 14px;
  }

  .ra-kpi-card {
    padding: 15px;
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    column-gap: 12px;
    row-gap: 2px;
    border-left: 3px solid var(--brand-red);
  }

  .ra-kpi-card svg {
    grid-row: span 2;
    color: var(--brand-red);
  }

  .ra-kpi-card span {
    color: var(--text-secondary);
    font-size: 0.82rem;
    font-weight: 700;
  }

  .ra-kpi-card strong {
    color: var(--text-primary);
    font-size: 1.25rem;
    line-height: 1.1;
  }

  .ra-workspace {
    max-width: 1360px;
    margin: 0 auto;
    width: 100%;
  }

  .ra-main {
    width: 100%;
    min-width: 0;
  }

  .ra-sidebar {
    padding: 12px;
    position: sticky;
    top: 86px;
  }

  .ra-nav {
    display: grid;
    gap: 6px;
  }

  .ra-nav button {
    width: 100%;
    min-height: 42px;
    padding: 10px 12px;
    display: flex;
    align-items: center;
    gap: 9px;
    text-align: left;
  }

  .ra-nav button.is-active,
  .ra-filter-row button.is-active {
    background: var(--brand-red);
    border-color: var(--brand-red);
    color: #fff;
  }

  .ra-side-section {
    border-top: 1px solid var(--border-light);
    margin-top: 14px;
    padding-top: 14px;
  }

  .ra-side-section h2 {
    font-size: 0.92rem;
    margin: 0 0 10px;
    color: var(--text-primary);
  }

  .ra-side-section dl {
    display: grid;
    gap: 10px;
    margin: 0;
  }

  .ra-side-section dt,
  .ra-side-section small,
  .ra-order-grid small {
    color: var(--text-muted);
    font-size: 0.72rem;
    font-weight: 800;
    text-transform: uppercase;
  }

  .ra-side-section dd {
    margin: 2px 0 0;
    color: var(--text-primary);
    font-size: 0.86rem;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .ra-status-list {
    display: grid;
    gap: 7px;
  }

  .ra-status-list div {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    align-items: center;
    padding: 8px 10px;
    background: var(--bg-surface);
    border-radius: 8px;
  }

  .ra-status-list span {
    color: var(--text-secondary);
    font-size: 0.84rem;
    font-weight: 700;
  }

  .ra-status-list b {
    color: var(--brand-red);
  }

  .ra-status-list.is-large {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ra-main {
    min-width: 0;
  }

  .ra-view,
  .ra-analytics-grid,
  .ra-ai-grid {
    display: grid;
    gap: 14px;
  }

  .ra-view-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
  }

  .ra-view-header h2 {
    font-size: 1.35rem;
  }

  .ra-view-header p,
  .ra-section-title p {
    margin: 2px 0 0;
    color: var(--text-secondary);
    font-size: 0.88rem;
  }

  .ra-menu-view {
    display: grid;
    gap: 16px;
    margin-top: clamp(16px, 2.5vw, 28px);
  }

  .ra-menu-header {
    align-items: center;
    padding-top: 4px;
    margin-bottom: 4px;
  }

  .ra-filter-row {
    display: flex;
    align-items: center;
    gap: 8px;
    overflow-x: auto;
    padding-bottom: 2px;
  }

  .ra-filter-row button {
    min-height: 34px;
    padding: 7px 11px;
    border-radius: 999px;
    white-space: nowrap;
    font-size: 0.8rem;
  }

  .ra-search {
    min-width: min(280px, 100%);
    height: 38px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px;
    border: 1px solid var(--border-medium);
    border-radius: 8px;
    background: var(--bg-card);
    color: var(--text-muted);
  }

  .ra-search input {
    width: 100%;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--text-primary);
    font-size: 0.92rem;
  }

  .ra-order-list {
    display: grid;
    gap: 12px;
  }

  .ra-order-card {
    padding: 15px;
    border-left-width: 4px;
  }

  .ra-order-head,
  .ra-order-foot,
  .ra-review-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .ra-order-head h3 {
    margin: 0 0 6px;
    font-size: 1.08rem;
  }

  .ra-order-head strong {
    font-size: 1.18rem;
    color: var(--text-primary);
  }

  .ra-order-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
    margin: 14px 0;
  }

  .ra-order-grid div {
    display: grid;
    gap: 3px;
    min-width: 0;
  }

  .ra-order-grid span,
  .ra-order-grid a {
    color: var(--text-primary);
    font-size: 0.88rem;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .ra-order-grid a {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--brand-red);
  }

  .ra-progress {
    display: grid;
    grid-template-columns: repeat(7, minmax(72px, 1fr));
    gap: 6px;
    overflow-x: auto;
    padding: 8px 0;
  }

  .ra-progress-step {
    min-height: 54px;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 5px;
    border: 1px solid var(--border-light);
    border-radius: 8px;
    background: var(--bg-surface);
    color: var(--text-muted);
  }

  .ra-progress-step span {
    width: 22px;
    height: 22px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    border: 1px solid currentColor;
    font-size: 0.72rem;
    font-weight: 800;
  }

  .ra-progress-step small {
    max-width: 76px;
    text-align: center;
    font-size: 0.68rem;
    line-height: 1.15;
    font-weight: 800;
  }

  .ra-progress-step.is-done {
    background: var(--brand-tint);
    border-color: var(--card-border);
    color: var(--brand-red);
  }

  .ra-order-foot {
    margin-top: 10px;
    color: var(--text-secondary);
    font-size: 0.84rem;
    font-weight: 700;
  }

  .ra-status-placed {
    border-color: #2563eb;
  }

  .ra-status-accepted {
    border-color: #0e7490;
  }

  .ra-status-preparing {
    border-color: #b7791f;
  }

  .ra-status-ready {
    border-color: var(--success);
  }

  .ra-status-dispatch {
    border-color: #7c3aed;
  }

  .ra-status-delivered {
    border-color: var(--success);
  }

  .ra-status-cancelled {
    border-color: var(--danger);
  }

  .ra-status-pill.ra-status-placed,
  .ra-status-pill.ra-status-accepted {
    background: rgba(37, 99, 235, 0.08);
    color: #2563eb;
  }

  .ra-status-pill.ra-status-preparing {
    background: rgba(183, 121, 31, 0.1);
    color: #b7791f;
  }

  .ra-status-pill.ra-status-ready,
  .ra-status-pill.ra-status-delivered {
    background: rgba(96, 178, 70, 0.12);
    color: var(--success);
  }

  .ra-status-pill.ra-status-dispatch {
    background: rgba(124, 58, 237, 0.09);
    color: #7c3aed;
  }

  .ra-order-cancelled {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 10px 12px;
    border-radius: 8px;
    background: rgba(226, 55, 68, 0.08);
    color: var(--danger);
    font-weight: 800;
  }

  /* ─── Menu table ─── */
  .ra-menu-table-wrap {
    border: 1px solid var(--border-medium);
    border-radius: 10px;
    overflow: hidden;
    background: var(--surface-card);
    box-shadow: var(--shadow-sm);
    isolation: isolate;
  }

  .ra-menu-table-scroll {
    max-height: 520px;
    overflow: auto;
    clip-path: inset(0 round 10px);
  }

  .ra-table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    font-size: 0.88rem;
  }

  /* sticky glassmorphism header */
  .ra-menu-thead-row {
    position: sticky;
    top: 0;
    z-index: 20;
  }

  .ra-menu-th {
    height: 46px;
    padding: 0 16px;
    text-align: left;
    vertical-align: middle;
    font-weight: 700;
    font-size: 0.78rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--text-secondary);
    background: var(--bg-surface);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--border-medium);
    white-space: nowrap;
  }

  .ra-menu-th-right {
    text-align: right;
  }

  /* body rows */
  .ra-menu-trow {
    transition: background var(--transition-fast), box-shadow var(--transition-fast);
  }

  .ra-menu-trow:hover {
    background: var(--brand-tint-soft);
  }

  .ra-menu-trow.is-muted {
    opacity: 0.55;
  }

  .ra-menu-trow.is-muted:hover {
    opacity: 0.75;
  }

  .ra-menu-td {
    height: 56px;
    padding: 8px 16px;
    vertical-align: middle;
    border-bottom: 1px solid var(--border-light);
    color: var(--text-primary);
    white-space: nowrap;
  }

  .ra-menu-td-id {
    width: 85px;
  }

  .ra-item-id-badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 7px;
    border-radius: 6px;
    background: var(--bg-surface, rgba(0, 0, 0, 0.04));
    border: 1px solid var(--border-medium, rgba(0, 0, 0, 0.08));
    font-family: 'JetBrains Mono', 'Fira Code', monospace, sans-serif;
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--text-secondary);
  }

  .ra-menu-td-dish {
    min-width: 200px;
    white-space: normal;
  }

  .ra-item-name {
    font-size: 0.94rem;
    font-weight: 700;
    color: var(--text-primary);
    line-height: 1.3;
  }

  .ra-menu-type-badge {
    display: inline-block;
    color: var(--brand-red);
    background: var(--brand-tint);
    border-radius: 8px;
    padding: 3px 10px;
    font-size: 0.73rem;
    font-weight: 800;
  }

  .ra-menu-type-badge.is-combo {
    background: rgba(247, 55, 79, 0.12);
    color: var(--brand-red);
  }

  .ra-menu-type-badge.is-item {
    background: rgba(37, 99, 235, 0.08);
    color: #2563eb;
  }

  .ra-menu-td-foodtype {
    white-space: nowrap;
    min-width: 130px;
  }

  /* Real Food Diet Symbol & Badge */
  .ra-diet-symbol {
    width: 15px;
    height: 15px;
    border-radius: 3.5px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    border: 1.5px solid currentColor;
    background: transparent;
    box-sizing: border-box;
  }

  .ra-diet-symbol.is-veg {
    color: #16a34a;
    border-color: #16a34a;
  }

  .ra-diet-symbol.is-veg .ra-diet-dot {
    width: 6.5px;
    height: 6.5px;
    border-radius: 50%;
    background-color: #16a34a;
  }

  .ra-diet-symbol.is-non-veg {
    color: #dc2626;
    border-color: #dc2626;
  }

  .ra-diet-symbol.is-non-veg .ra-diet-dot {
    width: 0;
    height: 0;
    border-left: 3.5px solid transparent;
    border-right: 3.5px solid transparent;
    border-bottom: 6.5px solid #dc2626;
    border-radius: 0;
    margin-bottom: 1px;
  }

  .ra-diet-symbol.is-beverage {
    color: #2563eb;
    border-color: #2563eb;
  }

  .ra-diet-symbol.is-beverage .ra-diet-dot {
    width: 5.5px;
    height: 5.5px;
    border-radius: 1.5px;
    background-color: #2563eb;
  }

  /* Table Food Type (Plain Text with Real Badge Icon - No Border, No Button background) */
  .ra-table-foodtype-plain {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    background: transparent;
    border: none;
    padding: 0;
    font-size: 0.88rem;
    font-weight: 500;
    color: var(--text-primary);
    user-select: none;
    white-space: nowrap;
    line-height: 1;
  }

  .ra-table-foodtype-text {
    font-size: 0.88rem;
    font-weight: 500;
    color: var(--text-primary);
  }

  .ra-dropdown-selected-preview {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .ra-dropdown-option-content {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .ra-menu-td-price {
    text-align: right;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .ra-menu-td-serves {
    color: var(--text-secondary);
    font-size: 0.84rem;
    white-space: nowrap;
  }

  .ra-menu-td-serves svg {
    display: inline-block;
    vertical-align: middle;
    margin-right: 5px;
    color: var(--text-muted);
  }

  .ra-menu-td-prep {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--text-secondary);
    font-size: 0.84rem;
  }

  .ra-menu-td-prep svg {
    color: var(--text-muted);
  }

  /* ── Available / Not Available Toggle Switch ── */
  .ra-toggle-switch {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    cursor: pointer;
    user-select: none;
    vertical-align: middle;
  }

  .ra-toggle-switch.is-loading {
    opacity: 0.6;
    pointer-events: none;
  }

  .ra-toggle-switch input {
    position: absolute;
    opacity: 0;
    width: 0;
    height: 0;
    pointer-events: none;
  }

  .ra-toggle-slider {
    width: 36px;
    height: 20px;
    background: var(--border-medium, #d1d5db);
    border-radius: 20px;
    position: relative;
    transition: background-color 200ms ease;
    flex-shrink: 0;
  }

  .ra-toggle-slider::before {
    content: '';
    position: absolute;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    left: 3px;
    top: 3px;
    background: #ffffff;
    transition: transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
  }

  .ra-toggle-switch input:checked + .ra-toggle-slider {
    background: #10b981;
  }

  .ra-toggle-switch input:checked + .ra-toggle-slider::before {
    transform: translateX(16px);
  }

  .ra-toggle-switch.is-disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .ra-toggle-label {
    font-size: 0.84rem;
    font-weight: 600;
    white-space: nowrap;
    min-width: 90px;
    text-align: left;
  }

  .ra-toggle-label.is-available {
    color: #059669;
  }

  .ra-toggle-label.is-unavailable {
    color: var(--text-secondary, #6b7280);
  }

  .ra-toggle-label.is-soldout {
    color: #dc2626;
    font-weight: 700;
  }

  /* ── Empty search message ── */
  .ra-menu-empty-message {
    padding: 56px 24px;
    text-align: center;
    background: var(--surface-card);
    border-radius: 14px;
    border: 1px dashed var(--border-medium);
    margin: 18px 0;
  }

  .ra-menu-empty-text {
    font-family: 'Outfit', sans-serif;
    font-size: 1.15rem;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0 0 4px 0;
  }

  .ra-menu-empty-sub {
    font-size: 0.88rem;
    color: var(--text-secondary);
    margin: 0;
  }

  .ra-menu-th-center {
    text-align: center;
  }

  .ra-menu-td-center {
    text-align: center;
  }

  .ra-menu-td-right {
    text-align: right;
  }

  .ra-quantity-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 0.78rem;
    font-weight: 700;
    background: rgba(16, 185, 129, 0.1);
    color: #059669;
    border: 1px solid rgba(16, 185, 129, 0.2);
  }

  .ra-quantity-badge.is-low-stock {
    background: rgba(245, 158, 11, 0.12);
    color: #d97706;
    border-color: rgba(245, 158, 11, 0.25);
  }

  .ra-quantity-badge.is-out-of-stock {
    background: rgba(239, 68, 68, 0.12);
    color: #dc2626;
    border-color: rgba(239, 68, 68, 0.25);
  }

  .ra-update-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 12px;
    font-size: 0.78rem;
    font-weight: 600;
    border-radius: 7px;
    color: var(--brand-red, #f7374f);
    border: 1px solid rgba(247, 55, 79, 0.28);
    background: transparent;
    cursor: pointer;
    transition: all 180ms ease;
  }

  .ra-update-btn:hover {
    background: var(--brand-red, #f7374f);
    color: #ffffff;
    border-color: var(--brand-red, #f7374f);
    transform: translateY(-1px);
    box-shadow: 0 2px 6px rgba(247, 55, 79, 0.25);
  }

  .ra-btn-sm {
    font-size: 0.78rem;
    padding: 4px 10px;
  }

  /* footer row */
  .ra-menu-tfoot-row {
    background: var(--bg-surface);
  }

  .ra-menu-tfoot-row .ra-menu-td {
    height: 44px;
    font-size: 0.82rem;
    color: var(--text-secondary);
    border-bottom: none;
    border-top: 1px solid var(--border-medium);
  }

  /* edit row */
  .ra-menu-edit-row {
    background: var(--brand-tint-soft);
  }

  .ra-menu-edit-row .ra-menu-edit {
    padding: 16px;
    display: grid;
    gap: 10px;
  }

  .ra-menu-edit-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 10px;
  }

  .ra-menu-edit input,
  .ra-menu-edit textarea,
  .ra-form input,
  .ra-form textarea {
    width: 100%;
    border: 1px solid var(--border-medium);
    border-radius: 8px;
    padding: 10px 11px;
    background: var(--bg-card);
    color: var(--text-primary);
    outline: 0;
    font: inherit;
  }

  .ra-menu-edit input:focus,
  .ra-menu-edit textarea:focus,
  .ra-form input:focus,
  .ra-form textarea:focus {
    border-color: var(--brand-red);
    box-shadow: 0 0 0 3px var(--brand-tint-medium);
  }

  .ra-card-actions {
    justify-content: flex-end;
    margin-top: auto;
  }

  .ra-load-more {
    width: fit-content;
    margin: 6px auto 0;
  }

  .ra-panel {
    padding: 16px;
  }

  .ra-section-title {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    margin-bottom: 14px;
  }

  .ra-section-title svg {
    color: var(--brand-red);
    margin-top: 2px;
  }

  .ra-section-title h2 {
    font-size: 1.08rem;
  }

  .ra-analytics-grid,
  .ra-ai-grid {
    grid-template-columns: minmax(0, 1.35fr) minmax(280px, 0.65fr);
  }

  .ra-ai-grid .ra-panel:first-child {
    min-width: 0;
  }

  .ra-bar-chart {
    height: 280px;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(70px, 1fr));
    align-items: end;
    gap: 10px;
  }

  .ra-bar-slot {
    height: 100%;
    display: grid;
    grid-template-rows: auto 1fr auto;
    justify-items: center;
    gap: 6px;
    min-width: 0;
  }

  .ra-bar-label {
    color: var(--text-secondary);
    font-size: 0.74rem;
    font-weight: 800;
  }

  .ra-bar-track {
    width: 100%;
    max-width: 42px;
    height: 100%;
    display: flex;
    align-items: end;
    justify-content: center;
    background: var(--bg-surface);
    border-radius: 8px;
    overflow: hidden;
  }

  .ra-bar-fill {
    width: 100%;
    background: var(--brand-red);
    border-radius: 8px 8px 0 0;
  }

  .ra-bar-slot small {
    color: var(--text-muted);
    font-size: 0.72rem;
    font-weight: 700;
  }

  .ra-ranked-list,
  .ra-review-list,
  .ra-forecast-list {
    display: grid;
    gap: 10px;
  }

  .ra-ranked-row,
  .ra-review-row,
  .ra-forecast-row {
    border-top: 1px solid var(--border-light);
    padding-top: 10px;
  }

  .ra-ranked-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(90px, 150px) auto;
    align-items: center;
    gap: 10px;
  }

  .ra-ranked-row div:first-child,
  .ra-forecast-row div {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .ra-ranked-row strong,
  .ra-forecast-row strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ra-ranked-row span,
  .ra-forecast-row span {
    color: var(--text-secondary);
    font-size: 0.78rem;
  }

  .ra-rank-meter {
    height: 8px;
    background: var(--bg-surface);
    border-radius: 99px;
    overflow: hidden;
  }

  .ra-rank-meter span {
    display: block;
    height: 100%;
    background: var(--success);
  }

  .ra-ai-summary {
    display: grid;
    gap: 10px;
    padding: 14px;
    border-radius: 8px;
    background: var(--brand-tint-soft);
    border: 1px solid var(--card-border);
    margin-bottom: 14px;
  }

  .ra-ai-summary strong {
    font-size: 2.2rem;
    line-height: 1;
    color: var(--brand-red);
  }

  .ra-ai-summary p {
    margin: 0;
    color: var(--text-secondary);
  }

  .ra-review-row {
    display: grid;
    gap: 9px;
  }

  .ra-review-row p {
    margin: 0;
    color: var(--text-secondary);
    line-height: 1.5;
  }

  .ra-stars {
    display: inline-flex;
    align-items: center;
    gap: 1px;
    color: #b7791f;
  }

  .ra-reply-box,
  .ra-reply-editor {
    border: 1px solid rgba(96, 178, 70, 0.18);
    background: rgba(96, 178, 70, 0.07);
    border-radius: 8px;
    padding: 10px;
    display: grid;
    gap: 6px;
  }

  .ra-reply-box small {
    color: var(--success);
    font-weight: 800;
    text-transform: uppercase;
  }

  .ra-reply-box span {
    color: var(--text-secondary);
    font-size: 0.88rem;
    line-height: 1.45;
  }

  .ra-reply-editor textarea {
    width: 100%;
    border: 1px solid var(--border-medium);
    border-radius: 8px;
    padding: 10px;
    background: var(--bg-card);
    color: var(--text-primary);
    resize: vertical;
  }

  .ra-forecast-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
    align-items: start;
  }

  .ra-forecast-row b {
    color: var(--brand-red);
    white-space: nowrap;
  }

  .ra-forecast-row small {
    grid-column: 1 / -1;
    color: var(--danger);
    font-weight: 800;
  }

  .ra-empty-state {
    min-height: 180px;
    display: grid;
    place-items: center;
    align-content: center;
    gap: 8px;
    border: 1px dashed var(--border-medium);
    border-radius: 8px;
    color: var(--text-secondary);
    text-align: center;
    padding: 22px;
  }

  .ra-empty-state svg {
    color: var(--brand-red);
  }

  .ra-empty-state h3 {
    margin: 0;
    font-size: 1rem;
    color: var(--text-primary);
  }

  .ra-empty-state p {
    margin: 0;
    max-width: 360px;
  }

  .ra-loader-row {
    display: grid;
    place-items: center;
    min-height: 100px;
  }

  .ra-alert-stack {
    position: fixed;
    right: 18px;
    top: 18px;
    z-index: 80;
    display: grid;
    gap: 10px;
    width: min(360px, calc(100vw - 28px));
  }

  .ra-live-alert {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 3px 10px;
    padding: 12px;
    border-radius: 8px;
    background: var(--surface-overlay);
    border: 1px solid var(--card-border);
    box-shadow: var(--shadow-md);
    border-left: 4px solid var(--brand-red);
  }

  .ra-live-alert strong {
    font-size: 0.92rem;
  }

  .ra-live-alert span {
    color: var(--text-secondary);
    font-size: 0.84rem;
  }

  .ra-live-alert button {
    grid-row: 1 / span 2;
    border: 0;
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
  }

  .ra-form {
    display: grid;
    gap: 12px;
  }

  .ra-form label {
    display: grid;
    gap: 6px;
    color: var(--text-secondary);
    font-size: 0.82rem;
    font-weight: 800;
  }

  .ra-form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .ra-form-wide {
    grid-column: 1 / -1;
  }

  .ra-onboard-page {
    display: grid;
    place-items: start center;
  }

  .ra-onboard-shell,
  .ra-access-panel {
    width: min(760px, 100%);
    padding: clamp(18px, 4vw, 28px);
  }

  .ra-onboard-intro {
    display: grid;
    gap: 8px;
    margin-bottom: 18px;
  }

  .ra-onboard-intro svg,
  .ra-access-panel svg {
    color: var(--brand-red);
  }

  .ra-onboard-intro p,
  .ra-access-panel p {
    margin: 0;
    color: var(--text-secondary);
  }

  .ra-status-panel {
    display: grid;
    justify-items: center;
    gap: 10px;
    text-align: center;
    padding: 40px 18px;
  }

  .ra-status-panel h2 {
    margin: 0;
  }

  .ra-status-panel p {
    margin: 0;
    color: var(--text-secondary);
  }

  .ra-status-panel span,
  .ra-notice {
    border-radius: 8px;
    padding: 9px 11px;
    font-weight: 800;
    font-size: 0.84rem;
  }

  .ra-status-panel span {
    background: rgba(183, 121, 31, 0.1);
    color: #b7791f;
  }

  .ra-notice {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .ra-notice-danger {
    background: rgba(226, 55, 68, 0.08);
    color: var(--danger);
    border: 1px solid rgba(226, 55, 68, 0.18);
  }

  .ra-access-panel {
    text-align: center;
    display: grid;
    justify-items: center;
    gap: 12px;
  }

  /* ── Add Buttons (Section 4 & Table Footer) ── */
  .ra-add-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
    border-radius: 10px;
    background: var(--brand-red, #F7374F);
    color: #FFFFFF;
    border: none;
    padding: 9px 18px;
    cursor: pointer;
    box-shadow: 0 2px 8px rgba(247, 55, 79, 0.2);
    transition: transform 200ms ease-out, box-shadow 200ms ease-out, background-color 200ms ease-out;
  }

  .ra-add-btn:hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 14px rgba(247, 55, 79, 0.32);
    background: #e02840;
  }

  .ra-add-btn:active {
    transform: scale(0.97);
    transition-duration: 100ms;
  }

  .ra-menu-table-footer-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 18px;
    flex-wrap: wrap;
  }

  .ra-empty-menu-wrap {
    text-align: center;
    padding-bottom: 20px;
  }

  /* ── 1. Drawer Backdrop & Soft Blur Overlay (Section 1 & 18) ── */
  .ra-drawer-backdrop {
    position: fixed !important;
    top: 0 !important;
    left: 0 !important;
    right: 0 !important;
    bottom: 0 !important;
    width: 100vw !important;
    height: 100vh !important;
    z-index: 99999 !important;
    display: flex !important;
    justify-content: flex-end !important;
    background: rgba(10, 12, 18, 0.52);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    overflow: hidden;
  }

  .ra-drawer-backdrop.is-opening {
    animation: raBackdropFadeIn 400ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  .ra-drawer-backdrop.is-settled {
    opacity: 1;
  }

  .ra-drawer-backdrop.is-closing {
    animation: raBackdropFadeOut 350ms cubic-bezier(0.65, 0, 0.82, 1) both;
    pointer-events: none;
  }

  @keyframes raBackdropFadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  @keyframes raBackdropFadeOut {
    from { opacity: 1; }
    to { opacity: 0; }
  }

  /* ── 2. Physical 6-Slice Drawer Container (Section 1–15) ── */
  .ra-slide-drawer {
    width: clamp(320px, 90vw, 650px);
    max-width: 100vw;
    height: 100vh !important;
    background: transparent !important;
    border: none !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    display: block;
    position: relative;
    overflow: visible;
    box-sizing: border-box;
    pointer-events: none;
  }

  .ra-drawer-slice {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    will-change: transform;
    pointer-events: auto;
    overflow: hidden;
  }

  .ra-drawer-surface-root {
    width: 100%;
    height: 100%;
    background: #111111;
    box-shadow: -16px 0 50px rgba(0, 0, 0, 0.45);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    position: relative;
    box-sizing: border-box;
  }

  [data-theme='light'] .ra-drawer-surface-root {
    background: #f5f6fa;
    box-shadow: -14px 0 45px rgba(0, 0, 0, 0.18);
  }

  /* ── 6 Equal Physical Slices Clipping Insets (with 0.5px subpixel overlap) ── */
  .ra-slice-1 {
    clip-path: inset(0% 0% calc(83.33333% - 0.5px) 0%);
  }
  .ra-slice-2 {
    clip-path: inset(16.66667% 0% calc(66.66667% - 0.5px) 0%);
  }
  .ra-slice-3 {
    clip-path: inset(33.33333% 0% calc(50% - 0.5px) 0%);
  }
  .ra-slice-4 {
    clip-path: inset(50% 0% calc(33.33333% - 0.5px) 0%);
  }
  .ra-slice-5 {
    clip-path: inset(66.66667% 0% calc(16.66667% - 0.5px) 0%);
  }
  .ra-slice-6 {
    clip-path: inset(83.33333% 0% 0% 0%);
  }

  /* ── OPENING ANIMATION: TOP TO BOTTOM (RIGHT → LEFT) ── */
  .ra-slide-drawer.is-opening .ra-slice-1 {
    animation: raSliceEnter 560ms cubic-bezier(0.16, 1, 0.3, 1) 0ms both;
  }
  .ra-slide-drawer.is-opening .ra-slice-2 {
    animation: raSliceEnter 560ms cubic-bezier(0.16, 1, 0.3, 1) 22ms both;
  }
  .ra-slide-drawer.is-opening .ra-slice-3 {
    animation: raSliceEnter 560ms cubic-bezier(0.16, 1, 0.3, 1) 44ms both;
  }
  .ra-slide-drawer.is-opening .ra-slice-4 {
    animation: raSliceEnter 560ms cubic-bezier(0.16, 1, 0.3, 1) 66ms both;
  }
  .ra-slide-drawer.is-opening .ra-slice-5 {
    animation: raSliceEnter 560ms cubic-bezier(0.16, 1, 0.3, 1) 88ms both;
  }
  .ra-slide-drawer.is-opening .ra-slice-6 {
    animation: raSliceEnter 560ms cubic-bezier(0.16, 1, 0.3, 1) 110ms both;
  }

  @keyframes raSliceEnter {
    0% {
      transform: translate3d(110%, 0, 0);
    }
    70% {
      transform: translate3d(-4px, 0, 0);
    }
    87% {
      transform: translate3d(1px, 0, 0);
    }
    100% {
      transform: translate3d(0, 0, 0);
    }
  }

  /* ── CLOSING ANIMATION: BOTTOM TO TOP (LEFT → RIGHT) ── */
  .ra-slide-drawer.is-closing .ra-slice-6 {
    animation: raSliceExit 300ms cubic-bezier(0.65, 0, 0.82, 1) 0ms both;
  }
  .ra-slide-drawer.is-closing .ra-slice-5 {
    animation: raSliceExit 300ms cubic-bezier(0.65, 0, 0.82, 1) 10ms both;
  }
  .ra-slide-drawer.is-closing .ra-slice-4 {
    animation: raSliceExit 300ms cubic-bezier(0.65, 0, 0.82, 1) 20ms both;
  }
  .ra-slide-drawer.is-closing .ra-slice-3 {
    animation: raSliceExit 300ms cubic-bezier(0.65, 0, 0.82, 1) 30ms both;
  }
  .ra-slide-drawer.is-closing .ra-slice-2 {
    animation: raSliceExit 300ms cubic-bezier(0.65, 0, 0.82, 1) 40ms both;
  }
  .ra-slide-drawer.is-closing .ra-slice-1 {
    animation: raSliceExit 300ms cubic-bezier(0.65, 0, 0.82, 1) 50ms both;
  }

  @keyframes raSliceExit {
    0% {
      transform: translate3d(0, 0, 0);
    }
    100% {
      transform: translate3d(110%, 0, 0);
    }
  }


  /* ── 3. Full-Bleed Red Header (Rectangular, Bigger Height, No Borders) ── */
  .ra-drawer-hero-header {
    width: 100%;
    min-height: 310px;
    position: relative;
    background: linear-gradient(135deg, #DE203B 0%, #EA2B45 45%, #CE1933 100%);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.4);
    padding: 34px 32px 42px 32px;
    overflow: hidden;
    flex-shrink: 0;
    box-sizing: border-box;
    border: none !important;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }

  /* ── 4. Embossed Neumorphic ZingBite Logo (Right Side of Header) ── */
  .ra-drawer-logo-embossed {
    position: absolute;
    right: 18px;
    top: 50%;
    transform: translateY(-50%);
    width: 270px;
    height: 270px;
    pointer-events: none;
    user-select: none;
    opacity: 0.38;
    color: #D81C35;
    filter: drop-shadow(-3px -3px 5px rgba(255, 140, 160, 0.45)) drop-shadow(4px 6px 16px rgba(70, 0, 10, 0.8));
  }

  .ra-drawer-logo-embossed svg {
    width: 100%;
    height: 100%;
  }

  /* ── 5. Header Top Row: Back button / Close Button (No Borders) ── */
  .ra-drawer-hero-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    margin-bottom: 28px;
    position: relative;
    z-index: 2;
  }

  /* Back Button inside Header */
  .ra-drawer-hero-back-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    border-radius: 12px;
    background: linear-gradient(135deg, rgba(255, 255, 255, 0.16), rgba(0, 0, 0, 0.1));
    box-shadow: inset 1.5px 1.5px 3px rgba(255, 255, 255, 0.25), inset -1.5px -1.5px 3px rgba(0, 0, 0, 0.3), 2px 3px 8px rgba(90, 0, 12, 0.4);
    border: none !important;
    color: #ffffff;
    font-size: 0.84rem;
    font-weight: 700;
    cursor: pointer;
    transition: transform 160ms ease, box-shadow 160ms ease;
  }

  .ra-drawer-hero-back-btn:hover {
    transform: translateX(-2px);
  }

  /* Neumorphic Close X Button (No Borders) */
  .ra-drawer-hero-close-btn {
    width: 48px;
    height: 48px;
    border-radius: 14px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #EB314B 0%, #C9162E 100%);
    box-shadow: 3px 4px 10px rgba(80, 0, 10, 0.5), -2px -2px 6px rgba(255, 140, 160, 0.4);
    border: none !important;
    color: #ffffff;
    cursor: pointer;
    flex-shrink: 0;
    transition: transform 160ms ease, box-shadow 160ms ease;
  }

  .ra-drawer-hero-close-btn:hover {
    transform: translateY(-2px);
    box-shadow: 4px 6px 14px rgba(80, 0, 10, 0.6), -2px -2px 8px rgba(255, 150, 170, 0.5);
  }

  .ra-drawer-hero-close-btn:active {
    transform: translateY(0);
    box-shadow: inset 2px 2px 5px rgba(80, 0, 10, 0.65), inset -1px -1px 3px rgba(255, 140, 160, 0.35);
  }

  .ra-drawer-hero-close-btn:focus-visible {
    outline: 2px solid #ffffff;
    outline-offset: 2px;
  }

  /* ── 6. Header Title & Subtitle Neumorphic Capsule Box ── */
  .ra-drawer-hero-content {
    position: relative;
    z-index: 2;
    animation: raTitleEnter 420ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  @keyframes raTitleEnter {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .ra-drawer-hero-title-box {
    display: inline-flex;
    flex-direction: column;
    gap: 6px;
    padding: 22px 28px;
    border-radius: 22px;
    background: linear-gradient(135deg, rgba(255, 255, 255, 0.14) 0%, rgba(0, 0, 0, 0.08) 100%);
    box-shadow: inset 2px 2px 6px rgba(255, 255, 255, 0.22), inset -2px -2px 6px rgba(90, 0, 12, 0.35), 3px 4px 14px rgba(80, 0, 10, 0.35);
    border: none !important;
  }

  .ra-drawer-hero-title {
    font-family: 'Outfit', sans-serif;
    font-size: clamp(1.85rem, 4vw, 2.2rem);
    font-weight: 800;
    color: #ffffff !important;
    margin: 0;
    letter-spacing: -0.02em;
    line-height: 1.15;
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.28);
  }

  .ra-drawer-hero-subtitle {
    font-size: 0.94rem;
    color: rgba(255, 255, 255, 0.9) !important;
    margin: 0;
    line-height: 1.4;
    font-weight: 500;
  }

  /* ── 7. Drawer Body & Custom Thin Scrollbar (No Borders) ── */
  .ra-drawer-body {
    flex: 1;
    overflow-y: auto;
    padding: 28px 24px;
    position: relative;
    background: #111217;
    display: flex;
    flex-direction: column;
    border: none !important;
  }

  [data-theme='light'] .ra-drawer-body {
    background: #f5f6fa;
  }

  .ra-drawer-body::-webkit-scrollbar {
    width: 5px;
  }

  .ra-drawer-body::-webkit-scrollbar-track {
    background: transparent;
  }

  .ra-drawer-body::-webkit-scrollbar-thumb {
    background: rgba(247, 55, 79, 0.25);
    border-radius: 999px;
  }

  .ra-drawer-body::-webkit-scrollbar-thumb:hover {
    background: var(--brand-red, #F7374F);
  }

  /* ── 8. Choose An Action Label (Section 9) ── */
  .ra-drawer-action-label {
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #52525b;
    margin-bottom: 18px;
  }

  [data-theme='light'] .ra-drawer-action-label {
    color: #8e95a5;
  }

  /* ── 9. Add Item & Add Combo Cards (No Borders, Neumorphic Depth) ── */
  .ra-drawer-cards-grid {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  /* Neumorphic Raised Card - Zero Borders */
  .ra-drawer-neumorph-card {
    width: 100%;
    min-height: 110px;
    padding: 22px 24px;
    border-radius: 22px;
    display: flex;
    align-items: center;
    gap: 20px;
    text-align: left;
    cursor: pointer;
    box-sizing: border-box;
    border: none !important;
    outline: none;
    background: #111111;
    box-shadow: 8px 10px 26px rgba(0, 0, 0, 0.45), -4px -4px 14px rgba(255, 255, 255, 0.025);
    transition: transform 220ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 220ms cubic-bezier(0.16, 1, 0.3, 1);
  }

  [data-theme='light'] .ra-drawer-neumorph-card {
    background: #ffffff;
    box-shadow: 8px 10px 24px rgba(190, 198, 215, 0.6), -6px -6px 18px rgba(255, 255, 255, 0.95);
  }

  /* Card Hover Interactions */
  .ra-drawer-neumorph-card:hover {
    transform: translateY(-3px);
    box-shadow: 12px 16px 36px rgba(0, 0, 0, 0.6), -4px -4px 18px rgba(255, 255, 255, 0.04);
  }

  [data-theme='light'] .ra-drawer-neumorph-card:hover {
    box-shadow: 10px 14px 28px rgba(185, 194, 212, 0.75), -6px -6px 20px rgba(255, 255, 255, 1);
  }

  .ra-drawer-neumorph-card:active {
    transform: translateY(0);
    box-shadow: 4px 6px 16px rgba(0, 0, 0, 0.4);
  }

  [data-theme='light'] .ra-drawer-neumorph-card:active {
    box-shadow: 4px 6px 14px rgba(190, 198, 215, 0.5);
  }

  /* Neumorphic Raised Upward Icon Box (No Borders) */
  .ra-drawer-card-icon-neumorph {
    width: 60px;
    height: 60px;
    border-radius: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: #ffffff;
    background: linear-gradient(145deg, #222530 0%, #171922 100%);
    box-shadow: 4px 5px 14px rgba(0, 0, 0, 0.55), -2px -2px 8px rgba(255, 255, 255, 0.04), inset 1px 1px 1px rgba(255, 255, 255, 0.06);
    border: none !important;
    transition: transform 220ms ease, box-shadow 220ms ease;
  }

  .ra-drawer-card-icon-neumorph.is-combo {
    color: #ff6b7a;
  }

  [data-theme='light'] .ra-drawer-card-icon-neumorph {
    background: linear-gradient(145deg, #ffffff 0%, #f0f3f8 100%);
    color: #18181b;
    box-shadow: 4px 5px 12px rgba(185, 192, 210, 0.55), -3px -3px 8px rgba(255, 255, 255, 0.95), inset 1px 1px 1px rgba(255, 255, 255, 0.8);
  }

  [data-theme='light'] .ra-drawer-card-icon-neumorph.is-combo {
    color: #e11d48;
  }

  .ra-drawer-neumorph-card:hover .ra-drawer-card-icon-neumorph {
    transform: scale(1.06) translateY(-2px);
    box-shadow: 6px 8px 18px rgba(0, 0, 0, 0.65), -2px -2px 10px rgba(255, 255, 255, 0.06);
  }

  [data-theme='light'] .ra-drawer-neumorph-card:hover .ra-drawer-card-icon-neumorph {
    box-shadow: 6px 8px 16px rgba(185, 192, 210, 0.7), -3px -3px 10px rgba(255, 255, 255, 1);
  }

  /* Card Text */
  .ra-drawer-card-info {
    flex: 1;
    min-width: 0;
  }

  .ra-drawer-card-title {
    font-family: 'Outfit', sans-serif;
    font-size: 1.18rem;
    font-weight: 700;
    color: #ffffff;
    margin: 0 0 4px 0;
    letter-spacing: -0.015em;
  }

  [data-theme='light'] .ra-drawer-card-title {
    color: #18181b;
  }

  .ra-drawer-card-subtitle {
    font-size: 0.88rem;
    color: #71717a;
    margin: 0;
    line-height: 1.4;
  }

  [data-theme='light'] .ra-drawer-card-subtitle {
    color: #64748b;
  }

  /* Neumorphic Raised Arrow Pill (No Borders) */
  .ra-drawer-card-arrow-neumorph {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: #71717a;
    background: linear-gradient(145deg, #222530 0%, #171922 100%);
    box-shadow: 3px 3px 8px rgba(0, 0, 0, 0.45), -1.5px -1.5px 6px rgba(255, 255, 255, 0.035), inset 1px 1px 1px rgba(255, 255, 255, 0.05);
    border: none !important;
    transition: transform 220ms ease, color 220ms ease, box-shadow 220ms ease;
  }

  [data-theme='light'] .ra-drawer-card-arrow-neumorph {
    background: linear-gradient(145deg, #ffffff 0%, #f0f3f8 100%);
    box-shadow: 3px 3px 8px rgba(180, 188, 205, 0.5), -2px -2px 5px rgba(255, 255, 255, 0.9);
    color: #64748b;
  }

  .ra-drawer-neumorph-card:hover .ra-drawer-card-arrow-neumorph {
    transform: translateX(3px);
    color: #ffffff;
    box-shadow: 4px 4px 10px rgba(0, 0, 0, 0.55), -1.5px -1.5px 6px rgba(255, 255, 255, 0.05);
  }

  [data-theme='light'] .ra-drawer-neumorph-card:hover .ra-drawer-card-arrow-neumorph {
    color: #18181b;
    box-shadow: 4px 4px 10px rgba(180, 188, 205, 0.65), -2px -2px 6px rgba(255, 255, 255, 1);
  }

  /* ── Bottom Brand Footer ── */
  .ra-drawer-brand-footer {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: auto;
    padding-top: 48px;
    font-size: 0.78rem;
    color: #52525b;
    font-weight: 500;
  }

  .ra-drawer-sparkle-dot {
    color: #f43f5e;
    font-size: 0.84rem;
  }

  /* ── 10. Screen Transition Keyframes (Section 2) ── */
  .ra-drawer-select-screen.is-entering {
    animation: raOptionsEnter 350ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  .ra-drawer-select-screen.is-exiting-left {
    opacity: 0;
    transform: translateX(-25px);
    transition: opacity 220ms ease, transform 220ms ease;
  }

  .ra-drawer-form-screen.is-entering {
    animation: raFormEnter 350ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  .ra-drawer-form-screen.is-exiting-right {
    opacity: 0;
    transform: translateX(30px);
    transition: opacity 220ms ease, transform 220ms ease;
  }

  @keyframes raFormEnter {
    from {
      opacity: 0;
      transform: translateX(30px);
    }
    to {
      opacity: 1;
      transform: translateX(0);
    }
  }

  @keyframes raOptionsEnter {
    from {
      opacity: 0;
      transform: translateX(-25px);
    }
    to {
      opacity: 1;
      transform: translateX(0);
    }
  }

  /* ── Staggered Form Entrance (Section 16) ── */
  .ra-stagger-1 { animation: raFadeSlideUp 280ms ease 0ms both; }
  .ra-stagger-2 { animation: raFadeSlideUp 280ms ease 35ms both; }
  .ra-stagger-3 { animation: raFadeSlideUp 280ms ease 70ms both; }
  .ra-stagger-4 { animation: raFadeSlideUp 280ms ease 105ms both; }
  .ra-stagger-5 { animation: raFadeSlideUp 280ms ease 140ms both; }
  .ra-stagger-6 { animation: raFadeSlideUp 280ms ease 175ms both; }

  @keyframes raFadeSlideUp {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  /* ── Input Focus (Section 17) ── */
  .ra-drawer-form input,
  .ra-drawer-form select,
  .ra-drawer-form textarea {
    width: 100%;
    border: 1.5px solid var(--border-medium);
    border-radius: 10px;
    padding: 10px 12px;
    background: var(--bg-card, var(--bg-surface));
    color: var(--text-primary);
    outline: 0;
    font: inherit;
    font-size: 0.9rem;
    box-sizing: border-box;
    transition: border-color 150ms ease, box-shadow 150ms ease;
  }

  .ra-drawer-form input:focus,
  .ra-drawer-form select:focus,
  .ra-drawer-form textarea:focus {
    border-color: var(--brand-red, #F7374F) !important;
    box-shadow: 0 0 0 3px rgba(247, 55, 79, 0.10) !important;
    outline: none !important;
  }

  .ra-drawer-form-actions {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 20px;
    padding-top: 10px;
  }

  .ra-save-btn {
    flex: 1;
    justify-content: center;
    padding: 11px 20px;
    font-weight: 700;
  }

  .ra-save-btn:hover:not(:disabled) {
    transform: translateY(-1px);
  }

  .ra-save-btn:active:not(:disabled) {
    transform: scale(0.97);
  }

  .ra-form-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .ra-combo-picker-section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .ra-combo-picker-title {
    font-size: 0.82rem;
    font-weight: 700;
    color: var(--text-primary);
  }

  .ra-combo-picker {
    display: grid;
    gap: 8px;
    max-height: 220px;
    overflow-y: auto;
    padding: 14px;
    border: none !important;
    border-radius: 16px;
    background: #13141a;
    box-shadow: inset 2px 2px 6px rgba(0, 0, 0, 0.6), inset -1px -1px 3px rgba(255, 255, 255, 0.03);
  }

  [data-theme='light'] .ra-combo-picker {
    background: #eef1f6;
    box-shadow: inset 2px 2px 5px rgba(180, 188, 205, 0.55), inset -2px -2px 5px rgba(255, 255, 255, 0.9);
  }

  .ra-combo-checkbox-label {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--text-primary);
    font-size: 0.88rem;
    padding: 8px 10px;
    border-radius: 10px;
    cursor: pointer;
    transition: background 0.15s ease;
  }

  .ra-combo-checkbox-label:hover {
    background: rgba(247, 55, 79, 0.08);
  }

  .ra-combo-checkbox-label input[type="checkbox"] {
    width: 17px;
    height: 17px;
    accent-color: var(--brand-red, #F7374F);
    cursor: pointer;
  }

  .ra-combo-empty-hint {
    font-size: 0.84rem;
    color: var(--text-secondary);
    padding: 8px 4px;
  }

  /* ── Dark Mode Tokens for Drawer ── */
  [data-theme='dark'] .ra-drawer-surface-root {
    background: #111111;
    border: none !important;
    box-shadow: -16px 0 55px rgba(0, 0, 0, 0.55);
  }

  [data-theme='dark'] .ra-drawer-body {
    background: #111111;
    border: none !important;
  }

  [data-theme='dark'] .ra-combo-picker {
    background: #0a0a0a;
    border-color: rgba(255, 255, 255, 0.08);
  }

  /* ── Responsive & Reduced Motion for Drawer (Section 15) ── */
  @media (max-width: 768px) {
    .ra-slide-drawer {
      width: min(560px, 100vw);
    }
    .ra-drawer-hero-header {
      padding: 20px 22px 22px 22px;
    }
    .ra-drawer-body {
      padding: 20px;
    }
  }

  @media (max-width: 576px) {
    .ra-slide-drawer {
      width: 100vw !important;
      max-width: 100vw !important;
      border-radius: 0 !important;
    }
    .ra-drawer-hero-header {
      padding: 18px 18px 20px 18px;
    }
    .ra-drawer-hero-title {
      font-size: 1.6rem;
    }
    .ra-drawer-body {
      padding: 16px;
    }
    .ra-drawer-neumorph-card {
      padding: 16px;
      gap: 14px;
      min-height: 98px;
    }
    .ra-drawer-card-icon-neumorph {
      width: 50px;
      height: 50px;
    }
    .ra-form-row {
      grid-template-columns: 1fr;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ra-drawer-backdrop,
    .ra-slide-drawer,
    .ra-drawer-slice,
    .ra-drawer-hero-header,
    .ra-drawer-logo-embossed,
    .ra-drawer-hero-content,
    .ra-drawer-select-screen,
    .ra-drawer-form-screen {
      animation: none !important;
      transition: opacity 120ms ease !important;
      transform: none !important;
    }
  }

  /* ── Property Panel Forms (Borderless Neumorphic UI) ── */
  /* Form Top Bar (when red hero header is omitted) */
  .ra-form-top-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 8px;
    padding: 4px 0 10px 0;
    position: relative;
    z-index: 2;
  }

  .ra-drawer-form-back-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    border-radius: 14px;
    border: none !important;
    background: linear-gradient(145deg, #222530 0%, #171922 100%);
    box-shadow: 3px 4px 10px rgba(0, 0, 0, 0.45), -1.5px -1.5px 5px rgba(255, 255, 255, 0.035);
    color: #ffffff;
    font-size: 0.86rem;
    font-weight: 700;
    cursor: pointer;
    transition: transform 160ms ease, box-shadow 160ms ease;
  }

  [data-theme='light'] .ra-drawer-form-back-btn {
    background: linear-gradient(145deg, #ffffff 0%, #f0f3f8 100%);
    color: #18181b;
    box-shadow: 3px 4px 10px rgba(180, 188, 205, 0.5), -2px -2px 5px rgba(255, 255, 255, 0.9);
  }

  .ra-drawer-form-back-btn:hover {
    transform: translateX(-2px);
    box-shadow: 4px 6px 14px rgba(0, 0, 0, 0.55);
  }

  .ra-form-top-title {
    font-family: 'Outfit', sans-serif;
    font-size: 1.3rem;
    font-weight: 800;
    color: #ffffff;
    margin: 0;
    letter-spacing: -0.015em;
  }

  [data-theme='light'] .ra-form-top-title {
    color: #18181b;
  }

  .ra-drawer-form-close-btn {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: none !important;
    background: linear-gradient(145deg, #222530 0%, #171922 100%);
    box-shadow: 3px 4px 10px rgba(0, 0, 0, 0.45), -1.5px -1.5px 5px rgba(255, 255, 255, 0.035);
    color: #ffffff;
    cursor: pointer;
    flex-shrink: 0;
    transition: transform 160ms ease, box-shadow 160ms ease;
  }

  [data-theme='light'] .ra-drawer-form-close-btn {
    background: linear-gradient(145deg, #ffffff 0%, #f0f3f8 100%);
    color: #18181b;
    box-shadow: 3px 4px 10px rgba(180, 188, 205, 0.5), -2px -2px 5px rgba(255, 255, 255, 0.9);
  }

  .ra-drawer-form-close-btn:hover {
    transform: translateY(-2px);
    box-shadow: 4px 6px 14px rgba(0, 0, 0, 0.55);
  }

  .ra-property-panel-screen {
    animation: raFormEnter 350ms cubic-bezier(0.16, 1, 0.3, 1) both;
    display: flex;
    flex-direction: column;
    gap: 16px;
    background: transparent;
    padding: 0;
    border: none !important;
    box-shadow: none;
    box-sizing: border-box;
  }

  .ra-property-panel-hint {
    font-size: 0.82rem;
    color: #71717a;
    margin: 0 0 4px 2px;
    line-height: 1.45;
  }

  [data-theme='light'] .ra-property-panel-hint {
    color: #8e95a5;
  }

  .ra-property-panel-rows {
    display: flex;
    flex-direction: column;
    gap: 12px;
    position: relative;
    z-index: 10;
  }

  .ra-property-row {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    padding: 16px 20px;
    border-radius: 18px;
    border: none !important;
    outline: none;
    background: #191b22;
    box-shadow: 6px 8px 20px rgba(0, 0, 0, 0.45), -3px -3px 10px rgba(255, 255, 255, 0.025);
    cursor: pointer;
    position: relative;
    z-index: 1;
    transition: transform 180ms ease, box-shadow 180ms ease, background 180ms ease;
    user-select: none;
  }

  [data-theme='light'] .ra-property-row {
    background: #ffffff;
    box-shadow: 6px 8px 20px rgba(190, 198, 215, 0.55), -4px -4px 12px rgba(255, 255, 255, 0.95);
  }

  .ra-property-row:hover {
    background: #1e212b;
    transform: translateY(-1px);
    box-shadow: 8px 10px 24px rgba(0, 0, 0, 0.55), -3px -3px 10px rgba(255, 255, 255, 0.035);
  }

  [data-theme='light'] .ra-property-row:hover {
    background: #ffffff;
    transform: translateY(-1px);
    box-shadow: 8px 10px 24px rgba(185, 194, 212, 0.7);
  }

  .ra-property-row.is-active {
    background: #20232d !important;
    box-shadow: 8px 12px 28px rgba(0, 0, 0, 0.6), -2px -2px 8px rgba(255, 255, 255, 0.035);
    z-index: 5;
  }

  [data-theme='light'] .ra-property-row.is-active {
    background: #ffffff !important;
    box-shadow: 8px 12px 26px rgba(185, 194, 212, 0.8);
  }

  .ra-property-row.is-dropdown-open {
    z-index: 200 !important;
  }

  .ra-property-row-left {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 190px;
    flex-shrink: 0;
  }

  .ra-property-icon-box {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: #ffffff;
    background: linear-gradient(145deg, #222530 0%, #171922 100%);
    box-shadow: 3px 3px 8px rgba(0, 0, 0, 0.45), -1.5px -1.5px 5px rgba(255, 255, 255, 0.035);
    border: none !important;
    transition: transform 180ms ease, box-shadow 180ms ease;
  }

  [data-theme='light'] .ra-property-icon-box {
    background: linear-gradient(145deg, #ffffff 0%, #f0f3f8 100%);
    color: #18181b;
    box-shadow: 3px 3px 8px rgba(180, 188, 205, 0.5), -2px -2px 5px rgba(255, 255, 255, 0.9);
  }

  .ra-property-row:hover .ra-property-icon-box,
  .ra-property-row.is-active .ra-property-icon-box {
    transform: scale(1.06);
    color: var(--brand-red, #F7374F);
  }

  .ra-property-label {
    font-size: 0.94rem;
    font-weight: 700;
    color: #ffffff;
    letter-spacing: -0.01em;
  }

  [data-theme='light'] .ra-property-label {
    color: #18181b;
  }

  .ra-property-row-right {
    flex: 1;
    display: flex;
    justify-content: flex-start;
    align-items: center;
    min-width: 0;
  }

  .ra-property-value-text {
    font-size: 0.92rem;
    color: #ffffff;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 100%;
    font-weight: 500;
  }

  [data-theme='light'] .ra-property-value-text {
    color: #18181b;
  }

  .ra-property-value-text.is-placeholder {
    color: #52525b;
    font-weight: 400;
  }

  [data-theme='light'] .ra-property-value-text.is-placeholder {
    color: #94a3b8;
  }

  .ra-property-inline-input {
    width: 100%;
    max-width: 290px;
    padding: 9px 14px;
    font-size: 0.92rem;
    font-family: inherit;
    color: #ffffff;
    background: #13141a;
    box-shadow: inset 2px 2px 5px rgba(0, 0, 0, 0.65), inset -1px -1px 3px rgba(255, 255, 255, 0.03);
    border: none !important;
    border-radius: 12px;
    outline: none;
    transition: all 180ms ease;
    text-align: left;
    box-sizing: border-box;
  }

  [data-theme='light'] .ra-property-inline-input {
    background: #eef1f6;
    color: #18181b;
    box-shadow: inset 2px 2px 4px rgba(180, 188, 205, 0.55), inset -2px -2px 4px rgba(255, 255, 255, 0.9);
  }

  .ra-property-inline-input:focus {
    box-shadow: inset 2px 2px 5px rgba(0, 0, 0, 0.7), 0 0 0 2px rgba(247, 55, 79, 0.4);
  }

  .ra-property-inline-textarea {
    width: 100%;
    max-width: 320px;
    padding: 9px 14px;
    font-size: 0.88rem;
    font-family: inherit;
    color: #ffffff;
    background: #13141a;
    box-shadow: inset 2px 2px 5px rgba(0, 0, 0, 0.65), inset -1px -1px 3px rgba(255, 255, 255, 0.03);
    border: none !important;
    border-radius: 12px;
    outline: none;
    resize: vertical;
    min-height: 54px;
    transition: all 180ms ease;
    text-align: left;
    box-sizing: border-box;
  }

  [data-theme='light'] .ra-property-inline-textarea {
    background: #eef1f6;
    color: #18181b;
    box-shadow: inset 2px 2px 4px rgba(180, 188, 205, 0.55), inset -2px -2px 4px rgba(255, 255, 255, 0.9);
  }

  .ra-property-inline-textarea:focus {
    box-shadow: inset 2px 2px 5px rgba(0, 0, 0, 0.7), 0 0 0 2px rgba(247, 55, 79, 0.4);
  }

  .ra-no-spinner::-webkit-outer-spin-button,
  .ra-no-spinner::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }

  .ra-no-spinner {
    -moz-appearance: textfield;
  }

  .ra-property-input-addon-wrap {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 290px;
    width: 100%;
    justify-content: flex-start;
  }

  .ra-property-addon-symbol,
  .ra-property-addon-suffix {
    font-size: 0.92rem;
    font-weight: 700;
    color: var(--brand-red, #F7374F);
    flex-shrink: 0;
  }

  .ra-category-trigger-container {
    position: relative;
    width: 100%;
    display: flex;
    justify-content: flex-start;
  }

  .ra-category-select-display {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    padding: 6px 10px;
    border-radius: 10px;
    background: #13141a;
    box-shadow: inset 1.5px 1.5px 3px rgba(0, 0, 0, 0.6), inset -1px -1px 2px rgba(255, 255, 255, 0.03);
    transition: background 150ms ease;
  }

  [data-theme='light'] .ra-category-select-display {
    background: #eef1f6;
    box-shadow: inset 1.5px 1.5px 3px rgba(180, 188, 205, 0.5), inset -1.5px -1.5px 3px rgba(255, 255, 255, 0.9);
  }

  .ra-category-chevron {
    color: #71717a;
    transition: transform 220ms cubic-bezier(0.25, 1, 0.5, 1), color 180ms ease;
    flex-shrink: 0;
  }

  .ra-category-chevron.is-open {
    transform: rotate(180deg);
    color: var(--brand-red, #F7374F);
  }

  .ra-category-dropdown-menu {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    width: 250px;
    background: #141414;
    border: 1px solid rgba(255, 255, 255, 0.08) !important;
    border-radius: 18px;
    box-shadow: 0 20px 48px rgba(0, 0, 0, 0.85);
    z-index: 9999;
    overflow: hidden;
    animation: raCategoryDropEnter 200ms cubic-bezier(0.25, 1, 0.5, 1) both;
    transform-origin: top left;
  }

  [data-theme='light'] .ra-category-dropdown-menu {
    background: #ffffff;
    border: 1px solid rgba(0, 0, 0, 0.08) !important;
    box-shadow: 0 18px 44px rgba(180, 190, 210, 0.7);
  }

  @keyframes raCategoryDropEnter {
    from {
      opacity: 0;
      transform: translateY(-8px) scale(0.98);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  .ra-category-dropdown-scroller {
    max-height: 230px;
    overflow-y: auto;
    padding: 8px;
    scrollbar-width: thin;
    scrollbar-color: #F7374F transparent;
  }

  .ra-category-dropdown-scroller::-webkit-scrollbar {
    width: 4px;
  }

  .ra-category-dropdown-scroller::-webkit-scrollbar-track {
    background: transparent;
  }

  .ra-category-dropdown-scroller::-webkit-scrollbar-thumb {
    background: rgba(247, 55, 79, 0.35);
    border-radius: 4px;
  }

  .ra-category-dropdown-option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 14px;
    font-size: 0.86rem;
    font-weight: 500;
    color: #ffffff;
    border-radius: 10px;
    border: none !important;
    cursor: pointer;
    transition: background 150ms ease, color 150ms ease, transform 150ms ease;
    animation: raOptionStagger 180ms ease both;
    animation-delay: calc(var(--option-index, 0) * 12ms);
  }

  [data-theme='light'] .ra-category-dropdown-option {
    color: #18181b;
  }

  @keyframes raOptionStagger {
    from {
      opacity: 0;
      transform: translateX(-4px);
    }
    to {
      opacity: 1;
      transform: translateX(0);
    }
  }

  .ra-category-dropdown-option:hover {
    background: rgba(247, 55, 79, 0.14);
    color: var(--brand-red, #F7374F);
    transform: translateX(2px);
  }

  .ra-category-dropdown-option.is-selected {
    background: rgba(247, 55, 79, 0.2);
    color: var(--brand-red, #F7374F);
    font-weight: 700;
  }

  .ra-category-option-check {
    color: var(--brand-red, #F7374F);
    flex-shrink: 0;
  }

  .ra-property-chips-wrap {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .ra-property-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 7px 14px;
    border-radius: 999px;
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
    border: none !important;
    background: #13141a;
    box-shadow: inset 1px 1px 3px rgba(0, 0, 0, 0.6), 2px 2px 5px rgba(0, 0, 0, 0.3);
    color: #71717a;
    transition: all 160ms cubic-bezier(0.25, 1, 0.5, 1);
    outline: none;
  }

  [data-theme='light'] .ra-property-chip {
    background: #eef1f6;
    box-shadow: 2px 2px 5px rgba(180, 188, 205, 0.5), -2px -2px 5px rgba(255, 255, 255, 0.9);
    color: #64748b;
  }

  .ra-property-chip:hover {
    color: #ffffff;
    transform: translateY(-1px);
  }

  [data-theme='light'] .ra-property-chip:hover {
    color: #18181b;
  }

  .ra-property-chip.is-veg.is-selected {
    background: linear-gradient(135deg, rgba(34, 197, 94, 0.25), rgba(34, 197, 94, 0.12));
    color: #4ade80;
    box-shadow: 0 0 12px rgba(34, 197, 94, 0.35);
  }

  .ra-property-chip.is-non-veg.is-selected {
    background: linear-gradient(135deg, rgba(239, 68, 68, 0.25), rgba(239, 68, 68, 0.12));
    color: #f87171;
    box-shadow: 0 0 12px rgba(239, 68, 68, 0.35);
  }

  .ra-property-chip.is-beverage.is-selected {
    background: linear-gradient(135deg, rgba(59, 130, 246, 0.25), rgba(59, 130, 246, 0.12));
    color: #60a5fa;
    box-shadow: 0 0 12px rgba(59, 130, 246, 0.35);
  }

  .ra-property-panel-actions {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 14px;
    margin-top: 24px;
    padding-bottom: 8px;
    position: relative;
    z-index: 1;
  }

  .ra-property-cancel-btn {
    background: linear-gradient(145deg, #222530 0%, #171922 100%);
    color: #ffffff;
    border: none !important;
    border-radius: 14px;
    padding: 12px 24px;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 4px 5px 12px rgba(0, 0, 0, 0.45), -2px -2px 6px rgba(255, 255, 255, 0.035);
    transition: transform 180ms ease, box-shadow 180ms ease;
    flex: unset;
  }

  [data-theme='light'] .ra-property-cancel-btn {
    background: linear-gradient(145deg, #ffffff 0%, #f0f3f8 100%);
    color: #18181b;
    box-shadow: 3px 4px 10px rgba(180, 188, 205, 0.5), -2px -2px 5px rgba(255, 255, 255, 0.9);
  }

  .ra-property-cancel-btn:hover {
    transform: translateY(-2px);
    box-shadow: 5px 7px 16px rgba(0, 0, 0, 0.55);
  }

  .ra-property-submit-btn {
    background: linear-gradient(135deg, #FF455F 0%, #E62842 100%);
    color: #ffffff;
    border: none !important;
    border-radius: 14px;
    padding: 12px 28px;
    font-size: 0.92rem;
    font-weight: 700;
    cursor: pointer;
    box-shadow: 4px 6px 18px rgba(247, 55, 79, 0.45), -2px -2px 6px rgba(255, 140, 160, 0.35);
    transition: transform 180ms ease, box-shadow 180ms ease;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex: unset;
  }

  .ra-property-submit-btn:hover:not(:disabled) {
    box-shadow: 6px 8px 24px rgba(247, 55, 79, 0.6);
    transform: translateY(-2px);
  }

  .ra-property-combo-items-panel {
    margin-top: -4px;
    padding: 4px 0 10px 0;
  }

  @media (max-width: 1100px) {
    .ra-workspace,
    .ra-analytics-grid,
    .ra-ai-grid {
      grid-template-columns: 1fr;
    }

    .ra-kpi-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .ra-sidebar {
      position: static;
    }

    .ra-nav {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }

    .ra-nav button {
      justify-content: center;
    }
  }

  @media (max-width: 860px) {
    .ra-topbar {
      grid-template-columns: 72px minmax(0, 1fr);
    }

    .ra-topbar > img {
      width: 72px;
      height: 72px;
    }

    .ra-topbar-actions {
      grid-column: 1 / -1;
      justify-content: flex-start;
    }

    .ra-kpi-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .ra-order-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .ra-header-actions,
    .ra-search {
      width: 100%;
    }

    .ra-header-actions .ra-btn {
      flex: 1 1 150px;
    }
  }

  @media (max-width: 620px) {
    .ra-page {
      padding: 18px 12px 28px;
    }

    .ra-topbar {
      grid-template-columns: 1fr;
    }

    .ra-topbar > img {
      width: 100%;
      height: 160px;
    }

    .ra-kpi-grid,
    .ra-form-grid,
    .ra-status-list.is-large,
    .ra-order-grid,
    .ra-ranked-row,
    .ra-forecast-row {
      grid-template-columns: 1fr;
    }

    .ra-nav {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .ra-view-header {
      display: grid;
    }

    .ra-progress {
      grid-template-columns: repeat(7, 82px);
    }
  }

  /* ── Quantity Approval Requests ── */
  .ra-stock-req-list {
    display: grid;
    gap: 14px;
  }

  .ra-stock-req-card {
    background: var(--surface-card);
    border: 1px solid var(--border-medium);
    border-radius: 8px;
    padding: 16px 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }

  .ra-stock-req-card.is-pending {
    border-left: 4px solid #ea580c;
  }

  .ra-stock-req-card.is-approved {
    border-left: 4px solid #16a34a;
  }

  .ra-stock-req-card.is-rejected {
    border-left: 4px solid #dc2626;
    opacity: 0.75;
  }

  .ra-stock-req-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .ra-stock-req-tag {
    font-size: 0.75rem;
    font-weight: 700;
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 0.5px;
    display: block;
    margin-bottom: 2px;
  }

  .ra-stock-req-head h3 {
    font-size: 1.15rem;
    font-weight: 800;
    color: var(--text-primary);
    margin: 0;
  }

  .ra-stock-req-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
    gap: 12px;
    padding: 12px 14px;
    background: var(--bg-surface);
    border-radius: 6px;
    border: 1px solid var(--border-light);
  }

  .ra-stock-req-grid > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .ra-stock-req-grid small {
    font-size: 0.75rem;
    color: var(--text-secondary);
    font-weight: 600;
  }

  .ra-stock-req-grid span {
    font-size: 0.92rem;
    color: var(--text-primary);
    font-weight: 700;
  }

  .ra-req-highlight {
    font-size: 1rem;
    font-weight: 800;
    color: var(--text-primary);
  }

  .ra-req-diff {
    font-size: 1rem;
    font-weight: 800;
    color: #ea580c;
  }

  .ra-stock-req-actions {
    display: flex;
    align-items: center;
    gap: 10px;
    justify-content: flex-end;
    padding-top: 6px;
    border-top: 1px dashed var(--border-light);
  }

  .ra-nav-badge {
    background: #ea580c;
    color: #ffffff;
    font-size: 0.70rem;
    font-weight: 800;
    padding: 2px 7px;
    border-radius: 10px;
    margin-left: auto;
  }

  .ra-kpi-card.is-highlighted-warning {
    border: 1px solid rgba(234, 88, 12, 0.4);
    background: linear-gradient(180deg, rgba(234, 88, 12, 0.08) 0%, var(--surface-card) 100%);
  }

  .ra-pending-approvals-banner {
    background: var(--surface-card);
    border: 1px solid rgba(234, 88, 12, 0.35);
    border-left: 4px solid #ea580c;
    border-radius: 8px;
    padding: 16px;
    margin-bottom: 18px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    box-shadow: var(--shadow-sm);
  }

  .ra-pending-approvals-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .ra-pending-approvals-title {
    display: flex;
    align-items: center;
    gap: 10px;
    color: #ea580c;
  }

  .ra-pending-approvals-title h3 {
    margin: 0;
    font-size: 1rem;
    font-weight: 800;
    color: var(--text-primary);
  }

  .ra-pending-approvals-title p {
    margin: 2px 0 0;
    font-size: 0.80rem;
    color: var(--text-secondary);
  }

  .ra-pending-approvals-cards {
    display: grid;
    gap: 10px;
  }

  .ra-quick-approval-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 10px 14px;
    background: var(--bg-surface);
    border: 1px solid var(--border-light);
    border-radius: 6px;
    flex-wrap: wrap;
  }

  .ra-quick-approval-info {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .ra-quick-approval-info strong {
    font-size: 0.95rem;
    color: var(--text-primary);
  }

  .ra-quick-approval-meta {
    display: flex;
    align-items: center;
    gap: 14px;
    font-size: 0.80rem;
    color: var(--text-secondary);
    flex-wrap: wrap;
  }

  .ra-quick-approval-meta b {
    color: var(--text-primary);
  }

  .ra-quick-approval-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  /* Quantity & Order Requests Table Styles */
  .ra-req-kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 12px;
    margin-bottom: 16px;
    width: 100%;
    box-sizing: border-box;
  }

  .ra-req-kpi-card {
    background: var(--surface-card);
    border: 1px solid var(--border-light);
    border-radius: 8px;
    padding: 12px 16px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    box-shadow: var(--shadow-sm);
  }

  .ra-req-kpi-card.is-alert {
    border-color: rgba(234, 88, 12, 0.4);
    background: linear-gradient(180deg, rgba(234, 88, 12, 0.06) 0%, var(--surface-card) 100%);
  }

  .ra-req-kpi-label {
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .ra-req-kpi-val {
    font-size: 1.35rem;
    font-weight: 800;
    color: var(--text-primary);
  }

  .ra-req-kpi-val.is-pending {
    color: #ea580c;
  }

  .ra-req-kpi-val.is-approved {
    color: var(--status-delivered);
  }

  .ra-req-kpi-val.is-rejected {
    color: var(--brand-red);
  }

  .ra-req-controls-panel {
    background: var(--surface-card);
    border: 1px solid var(--border-light);
    border-radius: 8px;
    padding: 12px 14px;
    margin-bottom: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
    box-sizing: border-box;
    box-shadow: var(--shadow-sm);
  }

  .ra-req-period-tabs {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    border-bottom: 1px solid var(--border-light);
    padding-bottom: 10px;
  }

  .ra-period-tab-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: 6px;
    border: 1px solid var(--border-light);
    background: var(--bg-surface);
    color: var(--text-secondary);
    font-size: 0.80rem;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .ra-period-tab-btn:hover {
    background: var(--border-light);
    color: var(--text-primary);
  }

  .ra-period-tab-btn.is-active {
    background: var(--brand-red);
    border-color: var(--brand-red);
    color: #ffffff;
    box-shadow: 0 2px 6px rgba(247, 55, 79, 0.25);
  }

  .ra-req-filters-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    width: 100%;
  }

  .ra-search-wrap {
    position: relative;
    display: flex;
    align-items: center;
    flex: 1 1 220px;
    min-width: 160px;
    max-width: 380px;
  }

  .ra-search-input {
    width: 100%;
    box-sizing: border-box;
    height: 36px;
    padding: 0 30px 0 34px;
    border-radius: 6px;
    border: 1px solid var(--border-medium);
    background: var(--bg-surface);
    color: var(--text-primary);
    font-size: 0.82rem;
    outline: none;
    transition: border-color 0.15s ease;
  }

  .ra-search-input:focus {
    border-color: var(--brand-red);
  }

  .ra-search-icon {
    position: absolute;
    left: 10px;
    color: var(--text-tertiary);
    pointer-events: none;
  }

  .ra-search-clear {
    position: absolute;
    right: 8px;
    background: none;
    border: none;
    color: var(--text-tertiary);
    cursor: pointer;
    display: grid;
    place-items: center;
    padding: 2px;
  }

  .ra-search-clear:hover {
    color: var(--text-primary);
  }

  .ra-status-pills-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    margin-left: auto;
  }

  .ra-status-filter-btn {
    padding: 4px 10px;
    border-radius: 12px;
    border: 1px solid var(--border-light);
    background: var(--bg-surface);
    color: var(--text-secondary);
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .ra-status-filter-btn:hover {
    border-color: var(--text-secondary);
    color: var(--text-primary);
  }

  .ra-status-filter-btn.is-active {
    background: #ea580c;
    border-color: #ea580c;
    color: #ffffff;
    font-weight: 700;
  }

  .ra-req-qty-badge {
    display: inline-block;
    padding: 2px 7px;
    border-radius: 6px;
    font-size: 0.78rem;
    font-weight: 700;
  }

  .ra-req-qty-badge.is-requested {
    background: rgba(234, 88, 12, 0.12);
    color: #c2410c;
    border: 1px solid rgba(234, 88, 12, 0.25);
  }

  .ra-req-qty-badge.is-stock {
    background: var(--border-light);
    color: var(--text-primary);
  }

  .ra-req-qty-badge.is-extra {
    background: rgba(247, 55, 79, 0.10);
    color: var(--brand-red);
    font-weight: 800;
    border: 1px solid rgba(247, 55, 79, 0.2);
  }

  .ra-req-row-pending {
    background: rgba(234, 88, 12, 0.03);
  }
`;

export default RestaurantDashboard;
