import { useDeliveryAddress } from '../hooks/useDeliveryAddress';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import ProfileMenu from '../components/ProfileMenu';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import ZingBiteInlineLoader from '../components/loader/ZingBiteInlineLoader';
import {
  Bell,
  Moon,
  ArrowRight,
  ArrowLeft,
  Bike,
  Building2,
  Calendar,
  CheckCircle,
  ChevronRight,
  Edit3,
  FileText,
  ChevronDown,
  Loader,
  Lock,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  User
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { AuthContext } from '../context/AuthContext';
import { motion, useReducedMotion } from 'motion/react';
import { useCart } from '../context/CartContext';
import { useModal } from '../context/ModalContext';
import useLeaflet from '../hooks/useLeaflet';
import useSSE from '../hooks/useSSE';
import '../styles/profile.css';

const ORDERS_PAGE_SIZE = 5;
const DEFAULT_MAP_CENTER = [12.9716, 77.5946];
const ADDRESS_LABEL_OPTIONS = ['Home', 'Work', 'Office', 'Other'];
const KITCHEN_ADDRESS_LABEL_OPTIONS = ['Primary Kitchen', 'Branch Kitchen', 'Cloud Kitchen', 'Supply Warehouse'];

const toNumber = (value) => {
  if (value == null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const getText = (value, fallback = '') => {
  const text = String(value ?? '').trim();
  return text || fallback;
};

const formatMoney = (value) => {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
};

const normalizeStatus = (status) => String(status || 'Unknown').trim().toUpperCase().replace(/[\s-]/g, '_');

const getStatusClass = (status) => {
  const normalized = normalizeStatus(status).toLowerCase();
  if (normalized.includes('delivered')) return 'delivered';
  if (normalized.includes('pending') || normalized.includes('placed')) return 'pending';
  if (normalized.includes('preparing') || normalized.includes('ready')) return 'preparing';
  if (normalized.includes('cancel')) return 'cancelled';
  return 'active';
};

const getInitials = (name) => {
  const cleanName = getText(name, 'Guest User');
  return cleanName
    .split(/\s+/)
    .map(part => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
};

const getOrderId = (order) => {
  const rawId = order?.id || order?.orderId || '';
  if (!rawId) return 'ZB';
  return String(rawId).startsWith('ZB-') ? String(rawId) : `ZB-${rawId}`;
};

function profileFields(user) {
  return {
    username: user?.userName || user?.username || '',
    email: user?.email || '',
    mobile: String(user?.phoneNumber || user?.mobile || ''),
    address: user?.address || '',
    latitude: toNumber(user?.latitude),
    longitude: toNumber(user?.longitude),
    city: user?.city || ''
  };
}

function SavedAddressText({ address }) {
  const text = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    if (expanded) return;
    const node = text.current;
    const measure = () => setOverflows(node.scrollHeight > node.clientHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [address, expanded]);

  return (
    <>
      <p ref={text} className={expanded ? 'saved-text expanded' : 'saved-text'}>
        <span>{address.address}</span>
        {address.city && !address.address.toLowerCase().includes(address.city.toLowerCase()) && <span>, {address.city}</span>}
      </p>
      {(expanded || overflows) && (
        <button type="button" className="saved-expand" aria-expanded={expanded}
          aria-label={`${expanded ? 'Collapse' : 'Show full'} ${address.type} address`}
          onClick={() => setExpanded(open => !open)}>
          <ChevronDown size={17} aria-hidden="true" />
        </button>
      )}
    </>
  );
}

function Profile() {
  const auth = useContext(AuthContext);
  const { section } = useParams();
  const page = ['edit', 'orders', 'addresses', 'delivery', 'preferences'].includes(section) ? section : 'profile';
  return <Account key={[auth.user?.email || auth.user?.userID, page].join(':')} page={page} {...auth} />;
}

const Account = ({ page, user, updateUser, logout, loading: authLoading }) => {
  const { darkMode, toggleTheme } = useTheme();
  const alertKey = 'orderAlerts_' + (user?.email || user?.userID);
  const [alerts, setAlerts] = useState(() => {
    try {
      return localStorage.getItem(alertKey) === 'true';
    } catch {
      return false;
    }
  });
  const [notice, setNotice] = useState('');
  const [ordersError, setOrdersError] = useState('');
  const [retry, setRetry] = useState(0);
  const { addToCart } = useCart();
  const { showAlert } = useModal();
  const { leafletLoaded, L } = useLeaflet();
  const navigate = useNavigate();

  const isRestaurantAdmin = user?.role === 'restaurant_admin';
  const [managerTab, setManagerTab] = useState('profile');
  const reduceMotion = useReducedMotion();
  const deliveryPage = !isRestaurantAdmin && page === 'delivery';
  const activeTab = isRestaurantAdmin ? managerTab : deliveryPage ? 'addresses' : page === 'edit' ? 'profile' : page;
  const [managerEditing, setManagerEditing] = useState(false);
  const isEditing = isRestaurantAdmin ? managerEditing : page === 'edit';
  const [loading, setLoading] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [showAddressForm, setShowAddressForm] = useState(deliveryPage);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [visibleOrderCount, setVisibleOrderCount] = useState(ORDERS_PAGE_SIZE);
  const [pastOrders, setPastOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [restaurantDetails, setRestaurantDetails] = useState(null);
  const [restaurantLoading, setRestaurantLoading] = useState(false);

  const [profileData, setProfileData] = useState(() => profileFields(user));
  const { addresses, selected, save } = useDeliveryAddress(user);

  function saveAddresses(next, message, active) {
    try {
      save(next, active);
      showAlert(message, 'success');
      return true;
    } catch {
      showAlert('Could not save addresses on this device.', 'error');
      return false;
    }
  }

  const [newAddress, setNewAddress] = useState({
    type: user?.role === 'restaurant_admin' ? 'Primary Kitchen' : 'Other',
    address: '',
    latitude: null,
    longitude: null,
    city: ''
  });

  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);


  const userName = user?.userName || user?.username || 'My account';
  const visiblePastOrders = pastOrders.slice(0, visibleOrderCount);
  const hasMorePastOrders = visibleOrderCount < pastOrders.length;

  const fetchRestaurantProfile = useCallback(async () => {
    if (user?.role !== 'restaurant_admin') return;
    setRestaurantLoading(true);
    try {
      const res = await axios.get('/api/restaurant-admin');
      if (res.data?.restaurant) {
        setRestaurantDetails(res.data.restaurant);
      }
    } catch (err) {
      console.error('Error fetching restaurant profile:', err);
    } finally {
      setRestaurantLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    if (user && isRestaurantAdmin) fetchRestaurantProfile();
  }, [fetchRestaurantProfile, user, isRestaurantAdmin]);

  const viewingOrders = !!user && !isRestaurantAdmin && activeTab === 'orders';
  useEffect(() => {
    if (!viewingOrders) return;
    const controller = new AbortController();
    setOrdersLoading(true);
    setOrdersError('');
    axios.get('/api/orders', {
      params: { limit: visibleOrderCount + 1 },
      timeout: 10000,
      signal: controller.signal
    }).then(({ data }) => {
      if (!Array.isArray(data) || data.some(order => !order?.id && !order?.orderId)) {
        throw new Error('Invalid order history');
      }
      if (!controller.signal.aborted) setPastOrders(data);
    }).catch(error => {
      if (!controller.signal.aborted) {
        setOrdersError(error.code === 'ECONNABORTED'
          ? 'Order history took too long to load.'
          : 'Could not load your orders.');
      }
    }).finally(() => {
      if (!controller.signal.aborted) setOrdersLoading(false);
    });
    return () => controller.abort();
  }, [viewingOrders, visibleOrderCount, retry]);

  const profileSsePath = window.location.pathname.startsWith('/zingbite')
    ? '/zingbite/api/stream?topic=user_orders'
    : '/api/stream?topic=user_orders';

  useSSE(user && !isRestaurantAdmin ? profileSsePath : null, () => {
    if (alerts) setNotice('Order update received. Check Orders for the latest status.');
    if (viewingOrders && !ordersLoading) setRetry(value => value + 1);
  }, { enabled: !!user && !isRestaurantAdmin });

  const reverseGeocode = async (lat, lng, targetField) => {
    setGeocoding(true);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18`);
      const data = await response.json();
      if (!data?.display_name) throw new Error('No address found');
      const city = data.address?.city || data.address?.town || data.address?.village || data.address?.county || '';
      if (targetField === 'profile') {
        setProfileData(prev => ({ ...prev, address: data.display_name, latitude: lat, longitude: lng, city }));
      } else {
        setNewAddress(prev => ({ ...prev, address: data.display_name, latitude: lat, longitude: lng, city }));
      }
    } catch (err) {
      console.error('Reverse geocoding error:', err);
      showAlert('Could not find this location. Enter the address manually.', 'error');
    } finally {
      setGeocoding(false);
    }
  };

  const detectLocation = (targetField) => {
    if (!navigator.geolocation) {
      showAlert('Geolocation is not supported by your browser.', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([latitude, longitude], 16);
          markerRef.current?.setLatLng([latitude, longitude]);
        }
        reverseGeocode(latitude, longitude, targetField);
      },
      (err) => showAlert(`Error retrieving location: ${err.message}`, 'error')
    );
  };

  const mapTarget = activeTab === 'profile' && isEditing
    ? 'profile'
    : activeTab === 'addresses' && showAddressForm
      ? 'newAddress'
      : null;

  useEffect(() => {
    if (!mapTarget || !leafletLoaded || !L || !mapRef.current) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
      return undefined;
    }

    if (mapInstanceRef.current) return undefined;

    const initLat = mapTarget === 'profile'
      ? profileData.latitude ?? DEFAULT_MAP_CENTER[0]
      : newAddress.latitude ?? DEFAULT_MAP_CENTER[0];
    const initLng = mapTarget === 'profile'
      ? profileData.longitude ?? DEFAULT_MAP_CENTER[1]
      : newAddress.longitude ?? DEFAULT_MAP_CENTER[1];

    const map = L.map(mapRef.current, {
      zoomControl: true,
      scrollWheelZoom: false
    }).setView([initLat, initLng], 14);
    mapInstanceRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    const marker = L.marker([initLat, initLng], { draggable: true }).addTo(map);
    markerRef.current = marker;

    const updateLocation = (lat, lng) => reverseGeocode(lat, lng, mapTarget);
    marker.on('dragend', () => {
      const latLng = marker.getLatLng();
      updateLocation(latLng.lat, latLng.lng);
    });
    map.on('click', (event) => {
      marker.setLatLng(event.latlng);
      updateLocation(event.latlng.lat, event.latlng.lng);
    });

    const invalidateTimer = setTimeout(() => map.invalidateSize(), 200);
    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => map.invalidateSize()) : null;
    observer?.observe(mapRef.current);

    return () => {
      clearTimeout(invalidateTimer);
      observer?.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, [L, leafletLoaded, mapTarget]);

  const handleProfileSave = async (event) => {
    event.preventDefault();
    if (!profileData.username.trim()) return showAlert('Enter your full name.', 'error');
    if (!profileData.address.trim()) return showAlert('Enter your default address.', 'error');
    if (!/^\+?[0-9 ()-]+$/.test(profileData.mobile.trim()) ||
        !/^\d{10,15}$/.test(profileData.mobile.replace(/\D/g, ''))) {
      return showAlert('Enter a mobile number with 10 to 15 digits.', 'error');
    }
    setLoading(true);
    try {
      const res = await axios.post('/api/profile', {
        action: 'update',
        username: profileData.username.trim(),
        mobile: profileData.mobile.trim(),
        address: profileData.address,
        ...(profileData.latitude != null && { latitude: profileData.latitude }),
        ...(profileData.longitude != null && { longitude: profileData.longitude }),
        ...(profileData.city && { city: profileData.city })
      });
      if (res.data.success && res.data.user) {
        updateUser(res.data.user);
        setProfileData(profileFields(res.data.user));
        if (isRestaurantAdmin) setManagerEditing(false);
        else navigate('/profile', { replace: true });
        showAlert('Profile updated successfully.', 'success');
      } else {
        showAlert(res.data.error || 'Could not save changes.', 'error');
      }
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to update profile', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleAddAddress = (event) => {
    event.preventDefault();
    if (!newAddress.address.trim()) return showAlert('Enter a delivery address.', 'error');
    const entry = { ...newAddress, id: Date.now(), address: newAddress.address.trim() };
    const message = isRestaurantAdmin ? 'Address saved on this device.' : 'Address saved and selected for delivery.';
    if (!saveAddresses([...addresses, entry], message, isRestaurantAdmin ? undefined : entry)) return;
    setNewAddress({ type: 'Other', address: '', latitude: null, longitude: null, city: '' });
    if (!deliveryPage) setShowAddressForm(false);
  };

  const handleReorder = async (orderItems = []) => {
    setReordering(true);
    try {
      let addedCount = 0;
      for (const item of orderItems) {
        const itemId = item?.id ?? item?.menuId ?? item?.itemId;
        if (!itemId) continue;
        const added = await addToCart(itemId, item.qty || item.quantity || 1);
        if (!added) return;
        addedCount += 1;
      }
      if (addedCount === 0) {
        showAlert('No reorderable items were found in this order.', 'warning');
        return;
      }
      navigate('/cart');
    } catch (err) {
      console.error(err);
      showAlert('Error during reordering. Please try again.', 'error');
    } finally {
      setReordering(false);
    }
  };

  const openTab = (tab) => {
    if (isEditing) setProfileData(profileFields(user));
    setManagerTab(tab);
    setManagerEditing(false);
    setShowAddressForm(false);
  };

  if (authLoading) {
    return <ZingBiteInlineLoader minHeight="400px" />;
  }

  if (!user) {
    return (
      <main className="profile-guest page-enter">
        <div className="profile-guest-icon"><User size={46} /></div>
        <h1>Please log in</h1>
        <p>Log in to view your profile dashboard, saved addresses, and past orders.</p>
        <button type="button" className="profile-primary-btn" onClick={() => navigate('/login?redirect=/profile')}>
          Log in now <ArrowRight size={16} />
        </button>
      </main>
    );
  }

  const roleLabel = String(user.role || 'customer').replace(/_/g, ' ');
  const preferredCity = user.city || addresses.find(address => address.city)?.city;
  const managerTabs = [
    { id: 'profile', label: 'Manager Profile', Icon: User },
    { id: 'restaurant', label: 'Restaurant Details', Icon: Building2 },
    { id: 'addresses', label: 'Kitchen Address', Icon: MapPin }
  ];

  return (
    <main className={deliveryPage ? 'zb-profile account-hub delivery-page' : isRestaurantAdmin ? 'zb-profile page-enter' : 'zb-profile account-hub page-enter'}>
      <div className="profile-shell">
        {deliveryPage ? (
          <header className="delivery-heading">
            <Link to="/profile/addresses" aria-label="Manage addresses">
              <ArrowLeft size={20} aria-hidden="true" /><span>Manage addresses</span>
            </Link>
            <h1>Add a delivery address</h1>
            <p>{leafletLoaded ? 'Enter your address or choose a spot on the map.' : 'Include your building, street and a nearby landmark.'}</p>
          </header>
        ) : (
        <header className="profile-header">
          {!isRestaurantAdmin && <ProfileMenu disabled={loading} />}
          <div className="profile-avatar" aria-hidden="true">{getInitials(userName)}</div>
          <div className="profile-identity">
            {isRestaurantAdmin && <span className="profile-eyebrow">Restaurant Manager</span>}
            <h1>{userName}</h1>
            <p>{isRestaurantAdmin && <span>{roleLabel}</span>}{preferredCity && <span><MapPin size={14} /> {preferredCity}</span>}</p>
          </div>
          {!isRestaurantAdmin && (
            <svg className="hub-art" viewBox="0 0 320 150" fill="none" aria-hidden="true">
              <circle cx="192" cy="102" r="99" fill="currentColor" opacity=".07" />
              <circle cx="192" cy="102" r="114" stroke="currentColor" opacity=".22" />
              <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M102 104h180l-14 9H116zM118 98a74 63 0 0 1 148 0zM185 34v-5a7 7 0 0 1 14 0v5" />
                <path d="M126 92q6-32 38-44M133 92q3-14 13-25M218 47q28 12 36 40" />
                <path d="M80 118h224M124 125h80m8 0h24" opacity=".55" />
                <path d="M91 55q0 13-12 13 12 0 12 13 0-13 12-13-12 0-12-13ZM275 25q0 10-9 10 9 0 9 10 0-10 9-10-9 0-9-10Z" />
                <path d="M44 110Q28 79 49 64q16 21-5 46Zm0 0q4-27 29-28-3 24-29 28Zm0 0Q27 87 9 91q8 20 35 19Z" opacity=".65" />
              </g>
            </svg>
          )}
        </header>
        )}

        {isRestaurantAdmin && <nav className="profile-tabs" aria-label="Profile sections">
          {managerTabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`profile-tab ${activeTab === id ? 'active' : ''}`}
              disabled={loading} onClick={() => openTab(id)}
              aria-label={`Open ${label.toLowerCase()} section`}
              aria-current={activeTab === id ? 'page' : undefined}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
        </nav>}

        <section className="profile-workspace">
          {notice && (
            <div role="status" className="hub-warning">
              {notice}
              <button className="profile-secondary-btn" onClick={() => setNotice('')}>Dismiss</button>
            </div>
          )}
          {activeTab === 'preferences' && !isRestaurantAdmin && (
            <section className="profile-section">
              <div className="profile-section-heading"><div><span>Account</span><h2>Preferences</h2></div></div>
              <div className="hub-settings">
                <label>
                  <Moon size={20} />
                  <span><strong>Dark mode</strong>Use a darker theme on this device.</span>
                  <input type="checkbox" checked={darkMode} onChange={toggleTheme} />
                </label>
                <label>
                  <Bell size={20} />
                  <span><strong>Order notifications</strong>Show live alerts while this account page is open on this device.</span>
                  <input type="checkbox" checked={alerts} onChange={() => {
                    try {
                      localStorage.setItem(alertKey, String(!alerts));
                      setAlerts(!alerts);
                      setNotice('');
                    } catch {
                      showAlert('Could not save your notification preference.', 'error');
                    }
                  }} />
                </label>
                <div>
                  <Lock size={20} />
                  <span><strong>Security</strong>Sign out of this browser when using a shared device.</span>
                  <button className="profile-secondary-btn" onClick={async () => {
                    if (!window.confirm('Sign out of ZingBite on this device?')) return;
                    await logout();
                    navigate('/login', { replace: true });
                  }}>Sign out</button>
                </div>
              </div>
            </section>
          )}

          {!isRestaurantAdmin && activeTab === 'orders' && (
            <section className="profile-section">
              <div className="profile-section-heading">
                <div>
                  <span>Order history</span>
                  <h2>Order timeline</h2>
                </div>
                <button
                  type="button"
                  className="profile-primary-btn compact"
                  onClick={() => navigate('/')}
                >
                  Browse menu <ArrowRight size={15} />
                </button>
              </div>

              {ordersError && (
                <div role="alert" className="hub-warning">
                  {ordersError} {pastOrders.length > 0 && 'Showing previously loaded orders.'}
                  <button className="profile-secondary-btn" onClick={() => setRetry(value => value + 1)}>Retry</button>
                </div>
              )}
              {ordersLoading && pastOrders.length > 0 && <div role="status">Updating orders...</div>}
              {ordersLoading && !pastOrders.length ? (
                <div role="status"><ZingBiteInlineLoader logoSize={36} message="Loading your order history..." minHeight="140px" /></div>
              ) : ordersError && !pastOrders.length ? null : pastOrders.length === 0 ? (
                <div className="profile-empty-state">
                  <ShoppingBag size={34} />
                  <h3>No orders yet</h3>
                  <p>Your completed and active orders will appear here.</p>
                </div>
              ) : (
                <div className="profile-order-list">
                  {visiblePastOrders.map((order) => {
                    const statusClass = getStatusClass(order.status);
                    const isDelivered = normalizeStatus(order.status) === 'DELIVERED';
                    const items = Array.isArray(order.items) ? order.items : [];
                    return (
                      <article key={getOrderId(order)} className="profile-order-item">
                        <div className="profile-order-main">
                          <div className="profile-order-icon"><Package size={18} /></div>
                          <div>
                            <h3>{order.restaurantName || 'Restaurant unavailable'}</h3>
                            <p>
                              <Calendar size={13} />
                              {order.date || 'Date unavailable'} <span>ID {getOrderId(order)}</span>
                            </p>
                            {items.length > 0 && (
                              <div className="profile-order-items">
                                {items.slice(0, 4).map((item, index) => (
                                  <span key={`${item.id || item.name || index}-${index}`}>
                                    {item.name || 'Menu item'} x {item.qty || item.quantity || 1}
                                  </span>
                                ))}
                                {items.length > 4 && <span>+{items.length - 4} more</span>}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="profile-order-side">
                          <span className={`profile-status-pill ${statusClass}`}>
                            <CheckCircle size={12} /> {String(order.status || 'Unknown').replace(/_/g, ' ')}
                          </span>
                          <strong>{order.total == null && order.totalAmount == null ? 'Total unavailable' : <>&#8377;{formatMoney(order.total ?? order.totalAmount)}</>}</strong>
                          {isDelivered ? (
                            <button type="button" className="profile-secondary-btn" disabled={reordering} onClick={() => handleReorder(items)}>
                              {reordering ? <Loader size={14} className="spin" /> : <ShoppingBag size={14} />}
                              Reorder
                            </button>
                          ) : (
                            <button type="button" className="profile-primary-btn compact" onClick={() => navigate(`/track-order?orderId=${getOrderId(order)}`)}>
                              Track <MapPin size={14} />
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                  {hasMorePastOrders && (
                    <div className="profile-load-more">
                      <button type="button" className="profile-secondary-btn" disabled={ordersLoading || !!ordersError} onClick={() => setVisibleOrderCount(count => count + ORDERS_PAGE_SIZE)}>
                        Show more orders <ArrowRight size={15} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {isRestaurantAdmin && activeTab === 'restaurant' && (
            <section className="profile-section">
              <div className="profile-section-heading">
                <div>
                  <span>Official Compliance & Statutory Data</span>
                  <h2>Restaurant & Kitchen Details</h2>
                </div>
                <button
                  type="button"
                  className="profile-primary-btn compact"
                  onClick={() => navigate('/restaurant-admin')}
                >
                  <Store size={15} /> Restaurant Portal <ArrowRight size={15} />
                </button>
              </div>

              {restaurantLoading ? (
                <ZingBiteInlineLoader minHeight="180px" message="Loading restaurant compliance details..." />
              ) : (
                <div className="profile-restaurant-grid">
                  {/* FSSAI Details */}
                  <article className="profile-restaurant-card">
                    <div className="profile-restaurant-card-head">
                      <div className="profile-restaurant-card-title">
                        <ShieldCheck size={20} />
                        <span>FSSAI License Details</span>
                      </div>
                      <span className="profile-badge-verified">
                        <CheckCircle size={11} /> Food Safety Approved
                      </span>
                    </div>
                    <div className="profile-stat-number">
                      <span>{restaurantDetails?.licenseNo || 'Not configured'}</span>
                    </div>
                    <div className="profile-stat-meta">
                      <span>Regulatory Standard: <b>Food Safety & Standards Act, 2006</b></span>
                      <span>Category: <b>14-Digit Statutory FSSAI License</b></span>
                      <span>Inspection Status: <b>Passed Clean & Safe Standards</b></span>
                    </div>
                  </article>

                  {/* GSTIN Details */}
                  <article className="profile-restaurant-card">
                    <div className="profile-restaurant-card-head">
                      <div className="profile-restaurant-card-title">
                        <FileText size={20} />
                        <span>GSTIN Tax Details</span>
                      </div>
                      <span className="profile-badge-active">
                        <CheckCircle size={11} /> Active Taxpayer
                      </span>
                    </div>
                    <div className="profile-stat-number">
                      <span>{restaurantDetails?.gstNo || 'Not configured'}</span>
                    </div>
                    <div className="profile-stat-meta">
                      <span>Tax Authority: <b>Goods and Services Tax Network (GSTN)</b></span>
                      <span>GST Tier: <b>5% Food & Beverage Restaurant Tier</b></span>
                      <span>Compliance: <b>Active & Regular Filings</b></span>
                    </div>
                  </article>

                  {/* Aadhaar Details */}
                  <article className="profile-restaurant-card">
                    <div className="profile-restaurant-card-head">
                      <div className="profile-restaurant-card-title">
                        <Lock size={20} />
                        <span>Aadhaar Identity Details</span>
                      </div>
                      <span className="profile-badge-verified">
                        <CheckCircle size={11} /> UIDAI Linked
                      </span>
                    </div>
                    <div className="profile-stat-number">
                      <span>
                        {restaurantDetails?.aadhaarNo
                          ? `XXXX-XXXX-${restaurantDetails.aadhaarNo.slice(-4)}`
                          : 'Not configured'}
                      </span>
                    </div>
                    <div className="profile-stat-meta">
                      <span>Signatory: <b>Authorized Restaurant Owner / Chef</b></span>
                      <span>Identity Verification: <b>UIDAI 12-Digit Identity Match</b></span>
                      <span>Privacy Status: <b>Masked in compliance with UIDAI</b></span>
                    </div>
                  </article>

                  {/* Kitchen Profile & Operational Hub */}
                  <article className="profile-restaurant-card">
                    <div className="profile-restaurant-card-head">
                      <div className="profile-restaurant-card-title">
                        <Building2 size={20} />
                        <span>Kitchen Operations</span>
                      </div>
                      <span className={restaurantDetails?.isOpen !== false ? 'profile-badge-verified' : 'profile-badge-active'}>
                        {restaurantDetails?.isOpen !== false ? '● Kitchen Live' : '○ Kitchen Paused'}
                      </span>
                    </div>
                    <div className="profile-stat-number">
                      <span>{restaurantDetails?.restaurantName || restaurantDetails?.name || 'ZingBite Kitchen'}</span>
                    </div>
                    <div className="profile-stat-meta">
                      <span>Cuisine Speciality: <b>{restaurantDetails?.cuisineType || 'Multi-Cuisine'}</b></span>
                      <span>Dispatch Address: <b>{restaurantDetails?.address || profileData.address}</b></span>
                      <span>Working Hours: <b>{restaurantDetails?.openingTime || '09:00'} - {restaurantDetails?.closingTime || '22:00'}</b></span>
                      <span>Dispatch Phone: <b>{restaurantDetails?.contactNumber || profileData.mobile || 'Not set'}</b></span>
                    </div>
                  </article>
                </div>
              )}
            </section>
          )}

          {activeTab === 'addresses' && (
            <section className="profile-section">
              {showAddressForm && (
                <form className="profile-form-grid profile-address-form" aria-label="New address" onSubmit={handleAddAddress}>
                  <fieldset className={isRestaurantAdmin ? 'address-types kitchen-types wide' : 'address-types'}>
                    <legend>{isRestaurantAdmin ? 'Kitchen type' : 'Save as'}</legend>
                    <div>
                      {(isRestaurantAdmin ? KITCHEN_ADDRESS_LABEL_OPTIONS : ADDRESS_LABEL_OPTIONS).map(value => (
                        <label key={value}>
                          <input
                            type="radio"
                            name="address-type"
                            value={value}
                            checked={newAddress.type === value}
                            onChange={() => setNewAddress(prev => ({ ...prev, type: value }))}
                          />
                          <span>
                            {newAddress.type === value && (
                              <motion.i
                                aria-hidden="true"
                                layoutId="address-selection"
                                initial={false}
                                transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 430, damping: 34 }}
                              />
                            )}
                            {value}
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <label className="wide">
                    <span>{isRestaurantAdmin ? 'Kitchen full address' : 'Full address'}</span>
                    <textarea
                      required
                      rows={3}
                      autoComplete="street-address"
                      value={newAddress.address}
                      onChange={event => setNewAddress(prev => ({ ...prev, address: event.target.value, latitude: null, longitude: null, city: '' }))}
                      placeholder={isRestaurantAdmin ? 'Kitchen unit, commercial facility, street, industrial zone, landmark' : 'House no, building, street, landmark'}
                    />
                  </label>
                  <div className="profile-map-tool wide">
                    <button type="button" className="profile-secondary-btn" disabled={geocoding} onClick={() => detectLocation('newAddress')}>
                      <MapPin size={15} /> {geocoding ? 'Detecting...' : deliveryPage ? 'Locate me' : 'Auto-detect location'}
                    </button>
                    {deliveryPage && leafletLoaded && (
                      <button type="button" className="profile-secondary-btn delivery-map-toggle"
                        aria-expanded={mapExpanded} aria-controls="address-map"
                        onClick={() => setMapExpanded(open => !open)}>
                        {mapExpanded ? 'Hide map' : 'Show map'}
                      </button>
                    )}
                    {leafletLoaded && <div ref={mapRef} id="address-map" className="profile-map" />}
                  </div>
                  <div className="profile-form-actions wide">
                    <button type="button" className="profile-secondary-btn" onClick={() => deliveryPage ? navigate('/profile/addresses') : setShowAddressForm(false)}>Cancel</button>
                    <button type="submit" disabled={geocoding} className="profile-primary-btn compact">{isRestaurantAdmin ? 'Save Kitchen Address' : 'Save address'}</button>
                  </div>
                  {deliveryPage && <p className="wide hub-note">Saves and selects on this device.</p>}
                </form>
              )}
              {deliveryPage && addresses.length > 0 && <div className="delivery-divider">or</div>}
              <div className="profile-section-heading">
                <div>
                  {!deliveryPage && <span>{isRestaurantAdmin ? 'Kitchen Locations' : 'Delivery points'}</span>}
                  <h2>{isRestaurantAdmin ? 'Kitchen Addresses' : 'Saved addresses'}</h2>
                </div>
                {!showAddressForm && (
                  <button type="button" className="profile-primary-btn compact" onClick={() => setShowAddressForm(true)}>
                    <Plus size={15} /> {isRestaurantAdmin ? 'Add Kitchen Address' : 'Add address'}
                  </button>
                )}
              </div>

              {!deliveryPage && <p className="hub-note">Saved on this device. Edit your default address in Profile.</p>}
              {!addresses.length && (deliveryPage || !showAddressForm) && <p>No saved addresses yet.</p>}
              <div className="profile-address-grid">
                {addresses.map((address) => (
                  <motion.article layout={!reduceMotion} initial={false} key={address.id} className="profile-address-item">
                    {isRestaurantAdmin && <div className="profile-address-icon"><Building2 size={18} /></div>}
                    {!isRestaurantAdmin ? (
                      <label className="delivery-choice">
                        <input
                          type="radio"
                          name="delivery-address"
                          checked={selected ? selected.id === address.id : addresses.find(item => item.address === user.address)?.id === address.id}
                          onChange={() => saveAddresses(addresses, 'Delivery address updated.', address)}
                          aria-label={`Deliver to ${address.type}, ${address.address}`}
                        />
                        {address.type}
                      </label>
                    ) : <span>{address.type}</span>}
                    {isRestaurantAdmin ? (
                      <><p>{address.address}</p>{address.city && <small>{address.city}</small>}</>
                    ) : <SavedAddressText address={address} />}
                    <button
                      type="button"
                      className="profile-icon-btn danger"
                      onClick={() => {
                        if (window.confirm('Remove this address from this device? Your profile address will stay unchanged.')) {
                          saveAddresses(addresses.filter(item => item !== address), 'Address removed.');
                        }
                      }}
                      aria-label={`Remove ${address.type} address`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </motion.article>
                ))}
              </div>

            </section>
          )}

          {activeTab === 'profile' && (
            <section className="profile-section">
              <div className="profile-section-heading">
                <div>
                  {isRestaurantAdmin && <span>Account</span>}
                  <h2>{isRestaurantAdmin ? 'Manager Profile' : 'Personal details'}</h2>
                </div>
                {isRestaurantAdmin && <button type="button" className="profile-secondary-btn" disabled={loading} onClick={() => {
                  setProfileData(profileFields(user));
                  setManagerEditing(!isEditing);
                }}>
                  <Edit3 size={15} /> {isEditing ? 'Cancel edit' : 'Edit profile'}
                </button>}
              </div>

              {isEditing ? (
                <form className="profile-form-grid" onSubmit={handleProfileSave}>
                  <label>
                    <span>Full name</span>
                    <input
                      required
                      autoFocus={!isRestaurantAdmin}
                      autoComplete="name"
                      value={profileData.username}
                      onChange={event => setProfileData(prev => ({ ...prev, username: event.target.value }))}
                    />
                  </label>
                  <label>
                    <span>Email</span>
                    <input value={profileData.email} disabled />
                  </label>
                  <label>
                    <span>Mobile</span>
                    <input
                      required type="tel" autoComplete="tel"
                      value={profileData.mobile}
                      onChange={event => setProfileData(prev => ({ ...prev, mobile: event.target.value }))}
                      placeholder="Phone number"
                    />
                  </label>
                  <label className="wide">
                    <span>{isRestaurantAdmin ? 'Kitchen Address' : 'Default address'}</span>
                    <textarea
                      rows={3}
                      required
                      value={profileData.address}
                      onChange={event => setProfileData(prev => ({ ...prev, address: event.target.value }))}
                      placeholder={isRestaurantAdmin ? 'Enter kitchen dispatch address' : 'Add your default delivery address'}
                    />
                  </label>
                  <div className="profile-map-tool wide">
                    <button type="button" className="profile-secondary-btn" onClick={() => detectLocation('profile')}>
                      <MapPin size={15} /> {geocoding ? 'Detecting...' : 'Auto-detect location'}
                    </button>
                    <div ref={mapRef} className="profile-map" />
                  </div>
                  <div className="profile-form-actions wide">
                    {!isRestaurantAdmin && (
                      <button type="button" className="profile-secondary-btn" disabled={loading}
                        onClick={() => navigate('/profile', { replace: true })}>
                        Cancel edit
                      </button>
                    )}
                    <button type="submit" className="profile-primary-btn" disabled={loading}>
                      {loading ? <Loader size={15} className="spin" /> : <ShieldCheck size={15} />}
                      Save changes
                    </button>
                  </div>
                </form>
              ) : (
                <div className="profile-detail-list">
                  <div>
                    <Mail size={16} />
                    <span>Email</span>
                    <strong>{profileData.email || 'Not provided'}</strong>
                  </div>
                  <div>
                    <Phone size={16} />
                    <span>Mobile</span>
                    <strong>{profileData.mobile || 'Not provided'}</strong>
                  </div>
                  <div className="wide">
                    <MapPin size={16} />
                    <span>{isRestaurantAdmin ? 'Kitchen Address' : 'Default address'}</span>
                    <strong>{profileData.address || 'Not provided'}</strong>
                  </div>
                </div>
              )}

              {/* Restaurant Details Column (FSSAI, GSTIN, Aadhaar) for restaurant_admin */}
              {isRestaurantAdmin && (
                <div style={{ marginTop: '28px' }}>
                  <div className="profile-section-heading" style={{ marginBottom: '12px' }}>
                    <div>
                      <span>Statutory & Kitchen Credentials</span>
                      <h2>Restaurant Details</h2>
                    </div>
                    <button
                      type="button"
                      className="profile-secondary-btn"
                      onClick={() => navigate('/restaurant-admin')}
                    >
                      <Store size={15} /> Open Admin Portal
                    </button>
                  </div>

                  {restaurantLoading ? (
                    <ZingBiteInlineLoader minHeight="120px" message="Loading restaurant credentials..." />
                  ) : (
                    <div className="profile-restaurant-grid">
                      {/* FSSAI Card */}
                      <article className="profile-restaurant-card">
                        <div className="profile-restaurant-card-head">
                          <div className="profile-restaurant-card-title">
                            <ShieldCheck size={18} />
                            <span>FSSAI Details</span>
                          </div>
                          <span className="profile-badge-verified">
                            <CheckCircle size={11} /> Verified
                          </span>
                        </div>
                        <div className="profile-stat-number">
                          <span>{restaurantDetails?.licenseNo || 'Not set'}</span>
                        </div>
                        <div className="profile-stat-meta">
                          <span>Regulatory Body: <b>Food Safety & Standards Authority</b></span>
                          <span>Category: <b>Food Business Operator (FBO)</b></span>
                        </div>
                      </article>

                      {/* GSTIN Card */}
                      <article className="profile-restaurant-card">
                        <div className="profile-restaurant-card-head">
                          <div className="profile-restaurant-card-title">
                            <FileText size={18} />
                            <span>GSTIN Details</span>
                          </div>
                          <span className="profile-badge-active">
                            <CheckCircle size={11} /> Registered
                          </span>
                        </div>
                        <div className="profile-stat-number">
                          <span>{restaurantDetails?.gstNo || 'Not set'}</span>
                        </div>
                        <div className="profile-stat-meta">
                          <span>Tax Registration: <b>Goods & Services Tax</b></span>
                          <span>Filing Status: <b>Active Taxpayer</b></span>
                        </div>
                      </article>

                      {/* Aadhaar Card */}
                      <article className="profile-restaurant-card">
                        <div className="profile-restaurant-card-head">
                          <div className="profile-restaurant-card-title">
                            <Lock size={18} />
                            <span>Aadhaar Details</span>
                          </div>
                          <span className="profile-badge-verified">
                            <CheckCircle size={11} /> UIDAI Linked
                          </span>
                        </div>
                        <div className="profile-stat-number">
                          <span>
                            {restaurantDetails?.aadhaarNo
                              ? `XXXX-XXXX-${restaurantDetails.aadhaarNo.slice(-4)}`
                              : 'Not set'}
                          </span>
                        </div>
                        <div className="profile-stat-meta">
                          <span>Signatory ID: <b>Authorized Kitchen Owner</b></span>
                          <span>KYC Compliance: <b>Identity Verified</b></span>
                        </div>
                      </article>

                      {/* Kitchen Info Card */}
                      <article className="profile-restaurant-card">
                        <div className="profile-restaurant-card-head">
                          <div className="profile-restaurant-card-title">
                            <Store size={18} />
                            <span>Kitchen Identity</span>
                          </div>
                          <span className={restaurantDetails?.isOpen !== false ? 'profile-badge-verified' : 'profile-badge-active'}>
                            {restaurantDetails?.isOpen !== false ? '● Live' : '○ Closed'}
                          </span>
                        </div>
                        <div className="profile-stat-number">
                          <span>{restaurantDetails?.restaurantName || restaurantDetails?.name || 'ZingBite Kitchen'}</span>
                        </div>
                        <div className="profile-stat-meta">
                          <span>Cuisine: <b>{restaurantDetails?.cuisineType || 'Multi-Cuisine'}</b></span>
                          <span>Operating Hours: <b>{restaurantDetails?.openingTime || '09:00'} - {restaurantDetails?.closingTime || '22:00'}</b></span>
                        </div>
                      </article>
                    </div>
                  )}
                </div>
              )}

              {!isRestaurantAdmin && !isEditing && (
                <section className="hub-partners" aria-labelledby="partner-title">
                  <h2 id="partner-title">Work with ZingBite</h2>
                  <div className="profile-access-grid">
                    <Link to="/partner-with-us">
                      <Store size={40} aria-hidden="true" />
                      <span><strong>Restaurant partner</strong>Open a ZingBite kitchen profile</span>
                      <ChevronRight size={18} aria-hidden="true" />
                    </Link>
                    {user.role !== 'delivery_partner' && (
                      <Link to="/ride-with-us">
                        <Bike size={40} aria-hidden="true" />
                        <span><strong>Delivery partner</strong>Start accepting delivery runs</span>
                        <ChevronRight size={18} aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </section>
              )}
            </section>
          )}
        </section>
      </div>
    </main>
  );
};

export default Profile;
