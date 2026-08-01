import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  Bot,
  CheckCircle2,
  ChefHat,
  ChevronRight,
  ClipboardList,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  IndianRupee,
  Loader,
  LogOut,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  RefreshCcw,
  Search,
  Send,
  Sparkles,
  Star,
  Store,
  Utensils,
  X
} from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import useSSE from '../hooks/useSSE';
import { useSDUI } from '../hooks/useSDUI';
import ChatWidget from '../components/ChatWidget';
import {
  normalizeAadhaar,
  normalizeFssaiLicense,
  normalizeGstin,
  normalizeMobile,
  validatePartnerApplication
} from '../utils/applicationValidation';
import SDUIRenderer from '../components/sdui/SDUIRenderer';

const RESTAURANT_DASHBOARD_PAGE_SIZE = 6;
const FALLBACK_RESTAURANT_IMAGE = 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=2070&auto=format&fit=crop';
const FALLBACK_DISH_IMAGE = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=2080&auto=format&fit=crop';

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

const EMPTY_DISH_FORM = {
  name: '',
  price: '',
  preparationTime: '30',
  description: '',
  imagePath: ''
};

const EMPTY_COMBO_FORM = {
  name: '',
  price: '',
  preparationTime: '30',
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

const MENU_FILTERS = ['All', 'Available', 'Unavailable', 'Combos'];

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
const getMenuAvailable = (item) => item?.isAvailable ?? item?.available ?? true;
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
  const { sduiConfig, loading: sduiLoading, error: sduiError, viewport, refreshLayout } = useSDUI('restaurant_dashboard');

  const [activeTab, setActiveTab] = useState('orders');
  const [activeChatOrderId, setActiveChatOrderId] = useState(null);
  const [data, setData] = useState({ restaurant: null, menu: [], orders: [], request: null, analytics: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [onboardForm, setOnboardForm] = useState(EMPTY_ONBOARD_FORM);
  const [submittingOnboard, setSubmittingOnboard] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showComboModal, setShowComboModal] = useState(false);
  const [newDish, setNewDish] = useState(EMPTY_DISH_FORM);
  const [editDish, setEditDish] = useState(EMPTY_DISH_FORM);
  const [editingMenuId, setEditingMenuId] = useState(null);
  const [comboForm, setComboForm] = useState(EMPTY_COMBO_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);
  const [toggleStatusLoading, setToggleStatusLoading] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');
  const [menuFilter, setMenuFilter] = useState('All');
  const [orderFilter, setOrderFilter] = useState('All');
  const [visibleMenuCount, setVisibleMenuCount] = useState(RESTAURANT_DASHBOARD_PAGE_SIZE);
  const [visibleOrderCount, setVisibleOrderCount] = useState(RESTAURANT_DASHBOARD_PAGE_SIZE);
  const [aiReviews, setAiReviews] = useState(null);
  const [aiReviewsLoading, setAiReviewsLoading] = useState(false);
  const [aiInventory, setAiInventory] = useState([]);
  const [aiInventoryLoading, setAiInventoryLoading] = useState(false);
  const [restaurantReviews, setRestaurantReviews] = useState([]);
  const [restaurantReviewsLoading, setRestaurantReviewsLoading] = useState(false);
  const [reviewReplyDrafts, setReviewReplyDrafts] = useState({});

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

  const { restaurant, menu = [], orders = [], request, analytics = {} } = data || {};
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
      if (payload?.event === 'new_order' || payload?.event === 'new_request') {
        playToneNotification('new');
        const newAlert = {
          id: Date.now(),
          title: payload.event === 'new_order' ? 'New order received' : 'New onboarding request',
          body: payload.event === 'new_order'
            ? `Order ZB-${payload.orderId} for Rs ${money(payload.total || payload.amount)}`
            : 'A partner request is waiting for review.'
        };
        setAlerts(prev => [newAlert, ...prev].slice(0, 3));
        window.setTimeout(() => {
          setAlerts(prev => prev.filter(alert => alert.id !== newAlert.id));
        }, 7000);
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
    setVisibleMenuCount(RESTAURANT_DASHBOARD_PAGE_SIZE);
  }, [activeTab, menuFilter, menuSearch]);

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
    const matchesSearch = !query
      || getMenuName(item).toLowerCase().includes(query)
      || (item.description || '').toLowerCase().includes(query);
    if (!matchesSearch) return false;

    if (menuFilter === 'Available') return getMenuAvailable(item);
    if (menuFilter === 'Unavailable') return !getMenuAvailable(item);
    if (menuFilter === 'Combos') return getMenuType(item) === 'COMBO';
    return true;
  }), [menu, menuFilter, menuSearch]);

  const visibleOrders = filteredOrders.slice(0, visibleOrderCount);
  const visibleMenu = filteredMenu.slice(0, visibleMenuCount);
  const regularMenuItems = (menu || []).filter(item => getMenuType(item) !== 'COMBO');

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
    const currentAvailable = getMenuAvailable(item);
    setData(prev => ({
      ...prev,
      menu: (prev.menu || []).map(menuItem => (
        menuItem.menuId === item.menuId ? { ...menuItem, isAvailable: !currentAvailable } : menuItem
      ))
    }));

    try {
      await axios.post('/api/restaurant-admin', {
        action: 'toggleAvailability',
        menuId: item.menuId,
        isAvailable: !currentAvailable
      }, { timeout: 15000 });
    } catch (err) {
      setData(prev => ({
        ...prev,
        menu: (prev.menu || []).map(menuItem => (
          menuItem.menuId === item.menuId ? { ...menuItem, isAvailable: currentAvailable } : menuItem
        ))
      }));
      showAlert(`Failed to update availability: ${err.response?.data?.error || err.message}`, 'error');
    }
  };

  const handleAddDish = async (event) => {
    event.preventDefault();
    const price = Number(newDish.price);
    const preparationTime = Number(newDish.preparationTime);
    if (!newDish.name.trim() || !newDish.description.trim() || !Number.isFinite(price) || price <= 0 || !Number.isInteger(preparationTime) || preparationTime < 5 || preparationTime > 180) {
      showAlert('Enter valid dish details and a preparation time from 5 to 180 minutes.', 'warning');
      return;
    }

    try {
      setSubmitting(true);
      await axios.post('/api/restaurant-admin', {
        action: 'addMenuItem',
        name: newDish.name,
        price,
        preparationTime,
        description: newDish.description,
        imagePath: newDish.imagePath || undefined,
        restaurantId
      }, { timeout: 15000 });
      setShowAddModal(false);
      setNewDish(EMPTY_DISH_FORM);
      await fetchRestaurantData(true);
      showAlert('Menu item added.', 'success');
    } catch (err) {
      showAlert(`Failed to add menu item: ${err.response?.data?.error || err.message}`, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const startEditingDish = (item) => {
    setEditingMenuId(item.menuId);
    setEditDish({
      name: getMenuName(item),
      price: String(item.price ?? ''),
      preparationTime: String(item.preparationTime ?? 30),
      description: item.description || '',
      imagePath: item.imagePath || ''
    });
  };

  const handleEditDish = async (event, item) => {
    event.preventDefault();
    const price = Number(editDish.price);
    const preparationTime = Number(editDish.preparationTime);
    if (!editDish.name.trim() || !editDish.description.trim() || !Number.isFinite(price) || price <= 0 || !Number.isInteger(preparationTime) || preparationTime < 5 || preparationTime > 180) {
      showAlert('Enter valid dish details and a preparation time from 5 to 180 minutes.', 'warning');
      return;
    }

    try {
      setActionLoading(`edit-${item.menuId}`);
      await axios.post('/api/restaurant-admin', {
        action: 'editMenuItem',
        menuId: item.menuId,
        name: editDish.name,
        price,
        preparationTime,
        description: editDish.description,
        imagePath: editDish.imagePath || undefined
      }, { timeout: 15000 });
      setEditingMenuId(null);
      setEditDish(EMPTY_DISH_FORM);
      await fetchRestaurantData(true);
      showAlert('Menu item updated.', 'success');
    } catch (err) {
      showAlert(`Failed to update menu item: ${err.response?.data?.error || err.message}`, 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleCreateCombo = async (event) => {
    event.preventDefault();
    const price = Number(comboForm.price);
    const preparationTime = Number(comboForm.preparationTime);
    if (!comboForm.name.trim() || !comboForm.description.trim() || !Number.isFinite(price) || price <= 0 || !Number.isInteger(preparationTime) || preparationTime < 5 || preparationTime > 180 || comboForm.menuIds.length === 0) {
      showAlert('Enter valid combo details, preparation time, and at least one item.', 'warning');
      return;
    }

    try {
      setSubmitting(true);
      await axios.post('/api/restaurant-admin', {
        action: 'createCombo',
        name: comboForm.name,
        price,
        preparationTime,
        description: comboForm.description,
        imagePath: comboForm.imagePath || undefined,
        restaurantId,
        menuIds: comboForm.menuIds
      }, { timeout: 15000 });
      setShowComboModal(false);
      setComboForm(EMPTY_COMBO_FORM);
      await fetchRestaurantData(true);
      showAlert('Combo created.', 'success');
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
          <Loader className="ra-spin" size={34} />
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
                <Loader className="ra-spin" size={38} />
                <h2>Application Submitted</h2>
                <p>
                  {request.restaurantName} is pending super admin verification.
                </p>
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

  const navItems = [
    { id: 'orders', label: 'Orders', icon: ClipboardList },
    { id: 'menu', label: 'Menu', icon: Utensils },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'ai-ops', label: 'AI Ops', icon: Sparkles }
  ];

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

        <div className="ra-workspace">
          <aside className="ra-sidebar">
            <nav className="ra-nav">
              {navItems.map(item => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    className={activeTab === item.id ? 'is-active' : ''}
                    onClick={() => setActiveTab(item.id)}
                  >
                    <Icon size={17} />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <section className="ra-side-section">
              <h2>Kitchen Profile</h2>
              <dl>
                <div>
                  <dt>FSSAI</dt>
                  <dd>{restaurant.licenseNo || 'Not set'}</dd>
                </div>
                <div>
                  <dt>GSTIN</dt>
                  <dd>{restaurant.gstNo || 'Not set'}</dd>
                </div>
                <div>
                  <dt>Aadhaar</dt>
                  <dd>{restaurant.aadhaarNo ? `XXXX-XXXX-${restaurant.aadhaarNo.slice(-4)}` : 'Not set'}</dd>
                </div>
              </dl>
            </section>

            <section className="ra-side-section">
              <h2>Status Mix</h2>
              <div className="ra-status-list">
                {statusCounts.map(item => (
                  <div key={item.key}>
                    <span>{item.label}</span>
                    <b>{item.count}</b>
                  </div>
                ))}
              </div>
            </section>
          </aside>

          <section className="ra-main">
            {activeTab === 'orders' && (
              <div className="ra-view">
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

            {activeTab === 'menu' && sduiLoading && (
              <div className="ra-loader-row">
                <Loader className="ra-spin" size={22} />
              </div>
            )}

            {activeTab === 'menu' && !sduiLoading && sduiConfig && !sduiError && (
              <SDUIRenderer
                sduiConfig={sduiConfig}
                viewport={viewport}
                context={{
                  user,
                  logout,
                  restaurant,
                  menu,
                  orders,
                  analytics
                }}
                refreshPage={() => {
                  fetchRestaurantData(true);
                  refreshLayout();
                }}
              />
            )}

            {activeTab === 'menu' && !sduiLoading && (!sduiConfig || sduiError) && (
              <div className="ra-view">
                <header className="ra-view-header ra-menu-header">
                  <div>
                    <h2>Menu Manager</h2>
                    <p>{filteredMenu.length} menu entries in view</p>
                  </div>
                  <div className="ra-header-actions">
                    <div className="ra-search">
                      <Search size={16} />
                      <input
                        type="search"
                        placeholder="Search menu"
                        value={menuSearch}
                        onChange={event => setMenuSearch(event.target.value)}
                      />
                    </div>
                    <button className="ra-btn ra-btn-primary" onClick={() => setShowAddModal(true)}>
                      <Plus size={16} />
                      Add Item
                    </button>
                    <button className="ra-btn ra-btn-ghost" onClick={() => setShowComboModal(true)}>
                      <Utensils size={16} />
                      Combo
                    </button>
                  </div>
                </header>

                <div className="ra-filter-row filter-chip-group" aria-label="Menu availability filters">
                  {MENU_FILTERS.map(filter => (
                    <button
                      type="button"
                      className={`filter-chip ${menuFilter === filter ? 'is-active' : ''}`}
                      aria-pressed={menuFilter === filter}
                      key={filter}
                      onClick={() => setMenuFilter(filter)}
                    >
                      {filter}
                    </button>
                  ))}
                </div>

                {visibleMenu.length === 0 ? (
                  <EmptyState icon={Utensils} title="No menu items" body="Add dishes or adjust the filters." />
                ) : (
                  <div className="ra-menu-grid">
                    {visibleMenu.map(item => {
                      const available = getMenuAvailable(item);
                      const isEditing = editingMenuId === item.menuId;

                      return (
                        <article className={`ra-menu-card ${available ? '' : 'is-muted'}`} key={item.menuId}>
                          <img
                            src={item.imagePath || FALLBACK_DISH_IMAGE}
                            alt={getMenuName(item)}
                            onError={event => {
                              event.currentTarget.src = FALLBACK_DISH_IMAGE;
                            }}
                          />

                          {isEditing ? (
                            <form className="ra-menu-edit" onSubmit={event => handleEditDish(event, item)}>
                              <input
                                type="text"
                                value={editDish.name}
                                onChange={event => setEditDish(prev => ({ ...prev, name: event.target.value }))}
                              />
                              <input
                                type="number"
                                step="0.01"
                                value={editDish.price}
                                onChange={event => setEditDish(prev => ({ ...prev, price: event.target.value }))}
                              />
                              <input
                                type="number"
                                min="5"
                                max="180"
                                value={editDish.preparationTime}
                                aria-label="Preparation time in minutes"
                                onChange={event => setEditDish(prev => ({ ...prev, preparationTime: event.target.value }))}
                              />
                              <textarea
                                rows="3"
                                value={editDish.description}
                                onChange={event => setEditDish(prev => ({ ...prev, description: event.target.value }))}
                              />
                              <input
                                type="url"
                                value={editDish.imagePath}
                                onChange={event => setEditDish(prev => ({ ...prev, imagePath: event.target.value }))}
                              />
                              <div className="ra-card-actions">
                                <button type="submit" className="ra-btn ra-btn-primary" disabled={actionLoading === `edit-${item.menuId}`}>
                                  {actionLoading === `edit-${item.menuId}` ? <Loader className="ra-spin" size={14} /> : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  className="ra-btn ra-btn-ghost"
                                  onClick={() => {
                                    setEditingMenuId(null);
                                    setEditDish(EMPTY_DISH_FORM);
                                  }}
                                >
                                  Cancel
                                </button>
                              </div>
                            </form>
                          ) : (
                            <div className="ra-menu-body">
                              <div className="ra-menu-topline">
                                <span>{getMenuType(item) === 'COMBO' ? 'Combo' : 'Item'}</span>
                                <b>Rs {money(item.price)}</b>
                              </div>
                              <h3>{getMenuName(item)}</h3>
                              <p>{item.description}</p>
                              <div className="ra-card-actions">
                                <button className="ra-icon-btn" title="Edit item" onClick={() => startEditingDish(item)}>
                                  <Edit3 size={16} />
                                </button>
                                <button
                                  className={`ra-btn ${available ? 'ra-btn-success' : 'ra-btn-ghost'}`}
                                  onClick={() => handleToggleAvailability(item)}
                                >
                                  {available ? <Eye size={15} /> : <EyeOff size={15} />}
                                  {available ? 'Live' : 'Hidden'}
                                </button>
                              </div>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}

                {visibleMenuCount < filteredMenu.length && (
                  <button
                    className="ra-btn ra-btn-ghost ra-load-more"
                    onClick={() => setVisibleMenuCount(count => count + RESTAURANT_DASHBOARD_PAGE_SIZE)}
                  >
                    Load more items
                  </button>
                )}
              </div>
            )}

            {activeTab === 'analytics' && (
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
                    <div className="ra-loader-row">
                      <Loader className="ra-spin" size={22} />
                    </div>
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
                      <div className="ra-loader-row">
                        <Loader className="ra-spin" size={22} />
                      </div>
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
                    <div className="ra-loader-row">
                      <Loader className="ra-spin" size={22} />
                    </div>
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

        {showAddModal && (
          <div className="ra-modal-backdrop" onClick={() => setShowAddModal(false)}>
            <section className="ra-modal" onClick={event => event.stopPropagation()}>
              <button className="ra-icon-btn ra-modal-close" title="Close" onClick={() => setShowAddModal(false)}>
                <X size={17} />
              </button>
              <h2>Add Menu Item</h2>
              <form className="ra-form" onSubmit={handleAddDish}>
                <label>
                  Dish Name
                  <input type="text" required value={newDish.name} onChange={event => setNewDish(prev => ({ ...prev, name: event.target.value }))} />
                </label>
                <label>
                  Price
                  <input type="number" required step="0.01" value={newDish.price} onChange={event => setNewDish(prev => ({ ...prev, price: event.target.value }))} />
                </label>
                <label>
                  Preparation Time (minutes)
                  <input type="number" required min="5" max="180" value={newDish.preparationTime} onChange={event => setNewDish(prev => ({ ...prev, preparationTime: event.target.value }))} />
                </label>
                <label>
                  Description
                  <textarea rows="3" required value={newDish.description} onChange={event => setNewDish(prev => ({ ...prev, description: event.target.value }))} />
                </label>
                <label>
                  Image URL
                  <input type="url" value={newDish.imagePath} onChange={event => setNewDish(prev => ({ ...prev, imagePath: event.target.value }))} />
                </label>
                <div className="ra-inline-actions">
                  <button className="ra-btn ra-btn-primary" type="submit" disabled={submitting}>
                    {submitting ? <Loader className="ra-spin" size={15} /> : <Plus size={15} />}
                    Add Item
                  </button>
                  <button className="ra-btn ra-btn-ghost" type="button" onClick={() => setShowAddModal(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        {showComboModal && (
          <div className="ra-modal-backdrop" onClick={() => setShowComboModal(false)}>
            <section className="ra-modal" onClick={event => event.stopPropagation()}>
              <button className="ra-icon-btn ra-modal-close" title="Close" onClick={() => setShowComboModal(false)}>
                <X size={17} />
              </button>
              <h2>Create Combo</h2>
              <form className="ra-form" onSubmit={handleCreateCombo}>
                <label>
                  Combo Name
                  <input type="text" required value={comboForm.name} onChange={event => setComboForm(prev => ({ ...prev, name: event.target.value }))} />
                </label>
                <label>
                  Price
                  <input type="number" required step="0.01" value={comboForm.price} onChange={event => setComboForm(prev => ({ ...prev, price: event.target.value }))} />
                </label>
                <label>
                  Preparation Time (minutes)
                  <input type="number" required min="5" max="180" value={comboForm.preparationTime} onChange={event => setComboForm(prev => ({ ...prev, preparationTime: event.target.value }))} />
                </label>
                <label>
                  Description
                  <textarea rows="3" required value={comboForm.description} onChange={event => setComboForm(prev => ({ ...prev, description: event.target.value }))} />
                </label>
                <label>
                  Image URL
                  <input type="url" value={comboForm.imagePath} onChange={event => setComboForm(prev => ({ ...prev, imagePath: event.target.value }))} />
                </label>
                <div className="ra-combo-picker">
                  {regularMenuItems.length === 0 ? (
                    <span>No regular items available.</span>
                  ) : (
                    regularMenuItems.map(item => (
                      <label key={item.menuId}>
                        <input
                          type="checkbox"
                          checked={comboForm.menuIds.includes(item.menuId)}
                          onChange={() => toggleComboItem(item.menuId)}
                        />
                        {getMenuName(item)}
                      </label>
                    ))
                  )}
                </div>
                <div className="ra-inline-actions">
                  <button className="ra-btn ra-btn-primary" type="submit" disabled={submitting}>
                    {submitting ? <Loader className="ra-spin" size={15} /> : <Plus size={15} />}
                    Create Combo
                  </button>
                  <button className="ra-btn ra-btn-ghost" type="button" onClick={() => setShowComboModal(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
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
  .ra-menu-card,
  .ra-modal,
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
  .ra-modal h2,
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
    max-width: 1360px;
    margin: 0 auto 18px;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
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
    display: grid;
    grid-template-columns: 260px minmax(0, 1fr);
    gap: 18px;
    align-items: start;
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

  .ra-menu-header {
    align-items: center;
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

  .ra-menu-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 12px;
  }

  .ra-menu-card {
    overflow: hidden;
    display: grid;
    grid-template-rows: 150px 1fr;
  }

  .ra-menu-card.is-muted {
    opacity: 0.66;
  }

  .ra-menu-card > img {
    width: 100%;
    height: 150px;
    object-fit: cover;
    background: var(--bg-surface);
  }

  .ra-menu-body,
  .ra-menu-edit {
    padding: 13px;
    display: grid;
    gap: 10px;
  }

  .ra-menu-topline {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .ra-menu-topline span {
    color: var(--brand-red);
    background: var(--brand-tint);
    border-radius: 8px;
    padding: 3px 8px;
    font-size: 0.73rem;
    font-weight: 800;
  }

  .ra-menu-topline b {
    color: var(--text-primary);
  }

  .ra-menu-body h3 {
    margin: 0;
    font-size: 1.04rem;
    line-height: 1.2;
  }

  .ra-menu-body p {
    margin: 0;
    color: var(--text-secondary);
    font-size: 0.86rem;
    line-height: 1.45;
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

  .ra-modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 70;
    display: grid;
    place-items: center;
    padding: 18px;
    background: rgba(28, 28, 28, 0.54);
  }

  .ra-modal {
    width: min(560px, 100%);
    max-height: min(760px, calc(100vh - 36px));
    overflow: auto;
    position: relative;
    padding: 18px;
  }

  .ra-modal h2 {
    font-size: 1.25rem;
    margin-bottom: 14px;
  }

  .ra-modal-close {
    position: absolute;
    right: 12px;
    top: 12px;
  }

  .ra-combo-picker {
    display: grid;
    gap: 8px;
    max-height: 220px;
    overflow: auto;
    padding: 10px;
    border: 1px solid var(--border-medium);
    border-radius: 8px;
    background: var(--bg-surface);
  }

  .ra-combo-picker label {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--text-primary);
  }

  .ra-combo-picker input {
    width: auto;
  }

  @media (max-width: 1100px) {
    .ra-workspace,
    .ra-analytics-grid,
    .ra-ai-grid {
      grid-template-columns: 1fr;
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
`;

export default RestaurantDashboard;
