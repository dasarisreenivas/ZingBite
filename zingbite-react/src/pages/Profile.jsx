import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import ZingBiteInlineLoader from '../components/loader/ZingBiteInlineLoader';
import {
  ArrowRight,
  Bike,
  Building2,
  Calendar,
  CheckCircle,
  ChefHat,
  ChevronRight,
  Edit3,
  FileText,
  Home,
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
import { AuthContext } from '../context/AuthContext';
import SortDropdown from '../components/SortDropdown';
import { useCart } from '../context/CartContext';
import { useModal } from '../context/ModalContext';
import useLeaflet from '../hooks/useLeaflet';
import useSSE from '../hooks/useSSE';
import '../styles/profile.css';

const ORDERS_PAGE_SIZE = 5;
const DEFAULT_MAP_CENTER = [12.9716, 77.5946];
const ADDRESS_LABEL_OPTIONS = [
  { value: 'Home', label: 'Home', description: 'Primary residential address', icon: Home },
  { value: 'Work', label: 'Work', description: 'Office or workplace address', icon: Building2 },
  { value: 'Other', label: 'Other', description: 'Any other delivery address', icon: MapPin }
];

const KITCHEN_ADDRESS_LABEL_OPTIONS = [
  { value: 'Primary Kitchen', label: 'Primary Kitchen', description: 'Main cooking & order dispatch facility', icon: Building2 },
  { value: 'Branch Kitchen', label: 'Branch Kitchen', description: 'Secondary outlet or express counter', icon: ChefHat },
  { value: 'Cloud Kitchen', label: 'Cloud Kitchen', description: 'Delivery-only production unit', icon: MapPin },
  { value: 'Supply Warehouse', label: 'Supply Warehouse', description: 'Ingredient storage & inventory hub', icon: Package }
];

const toNumber = (value) => {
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

const normalizeStatus = (status) => String(status || 'Delivered').trim().toUpperCase().replace(/[\s-]/g, '_');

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

const Profile = () => {
  const { user, updateUser, loading: authLoading } = useContext(AuthContext);
  const { addToCart } = useCart();
  const { showAlert } = useModal();
  const { leafletLoaded, L } = useLeaflet();
  const navigate = useNavigate();

  const isRestaurantAdmin = user?.role === 'restaurant_admin';
  const [activeTab, setActiveTab] = useState('profile');
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [roleUpgrade, setRoleUpgrade] = useState({ action: '', loading: false });
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [visibleOrderCount, setVisibleOrderCount] = useState(ORDERS_PAGE_SIZE);
  const [pastOrders, setPastOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [restaurantDetails, setRestaurantDetails] = useState(null);
  const [restaurantLoading, setRestaurantLoading] = useState(false);

  const [profileData, setProfileData] = useState({
    username: user?.userName || user?.username || 'Guest User',
    email: user?.email || 'guest@zingbite.com',
    mobile: String(user?.phoneNumber || user?.mobile || ''),
    address: user?.address || 'Address not saved',
    latitude: toNumber(user?.latitude),
    longitude: toNumber(user?.longitude),
    city: user?.city || ''
  });

  const [addresses, setAddresses] = useState(() => {
    const saved = user?.email ? localStorage.getItem(`addresses_${user.email}`) : null;
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // Ignore malformed saved addresses and fall back to defaults
      }
    }
    if (user?.role === 'restaurant_admin') {
      return [
        { id: 1, type: 'Primary Kitchen', address: user?.address || 'Main Kitchen, Culinary Zone, Indiranagar, Bangalore', city: user?.city || 'Bangalore' },
        { id: 2, type: 'Branch Kitchen', address: 'Plot 42, Industrial Cloud Kitchen Hub, Whitefield, Bangalore', city: 'Bangalore' }
      ];
    }
    return [
      { id: 1, type: 'Home', address: user?.address || '123 Main Street, Indiranagar, Bangalore', city: user?.city || 'Bangalore' },
      { id: 2, type: 'Work', address: '456 Tech Park, Whitefield, Bangalore', city: 'Bangalore' }
    ];
  });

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
  const isFetchingOrdersRef = useRef(false);

  const userName = profileData.username;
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

  const fetchPastOrders = useCallback(async (isBackground = false) => {
    if (user?.role === 'restaurant_admin') return;
    if (isFetchingOrdersRef.current) return;
    isFetchingOrdersRef.current = true;
    if (!isBackground) setOrdersLoading(true);
    try {
      const res = await axios.get('/api/orders');
      setPastOrders(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Error fetching past orders:', err);
    } finally {
      if (!isBackground) setOrdersLoading(false);
      isFetchingOrdersRef.current = false;
    }
  }, [user?.role]);

  useEffect(() => {
    if (!user) return;
    setProfileData({
      username: user.userName || user.username || 'Guest User',
      email: user.email || 'guest@zingbite.com',
      mobile: String(user.phoneNumber || user.mobile || ''),
      address: user.address || 'Address not saved',
      latitude: toNumber(user.latitude),
      longitude: toNumber(user.longitude),
      city: user.city || ''
    });
  }, [user]);

  useEffect(() => {
    if (user?.email) {
      localStorage.setItem(`addresses_${user.email}`, JSON.stringify(addresses));
    }
  }, [addresses, user?.email]);

  useEffect(() => {
    if (user && !isRestaurantAdmin) {
      fetchPastOrders(false);
    }
    if (user && isRestaurantAdmin) {
      fetchRestaurantProfile();
    }
  }, [fetchPastOrders, fetchRestaurantProfile, user, isRestaurantAdmin]);

  const profileSsePath = window.location.pathname.startsWith('/zingbite')
    ? '/zingbite/api/stream?topic=user_orders'
    : '/api/stream?topic=user_orders';

  useSSE(user && !isRestaurantAdmin ? profileSsePath : null, () => {
    fetchPastOrders(true);
  }, { enabled: !!user && !isRestaurantAdmin });

  const reverseGeocode = async (lat, lng, targetField) => {
    setGeocoding(true);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18`);
      const data = await response.json();
      if (!data?.display_name) return;
      const city = data.address?.city || data.address?.town || data.address?.village || data.address?.county || '';
      if (targetField === 'profile') {
        setProfileData(prev => ({ ...prev, address: data.display_name, latitude: lat, longitude: lng, city }));
      } else {
        setNewAddress(prev => ({ ...prev, address: data.display_name, latitude: lat, longitude: lng, city }));
      }
    } catch (err) {
      console.error('Reverse geocoding error:', err);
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

    return () => {
      clearTimeout(invalidateTimer);
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, [L, leafletLoaded, mapTarget]);

  const handleProfileSave = async (event) => {
    event.preventDefault();
    setLoading(true);
    try {
      const res = await axios.post('/api/profile', {
        action: 'update',
        username: profileData.username,
        mobile: profileData.mobile,
        address: profileData.address,
        ...(profileData.latitude != null && { latitude: profileData.latitude }),
        ...(profileData.longitude != null && { longitude: profileData.longitude }),
        ...(profileData.city && { city: profileData.city })
      });
      if (res.data.success) {
        updateUser(res.data.user);
        setIsEditing(false);
        showAlert('Profile updated successfully.', 'success');
      }
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to update profile', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleAddAddress = (event) => {
    event.preventDefault();
    if (!newAddress.address.trim()) return;
    setAddresses(prev => [...prev, {
      id: Date.now(),
      type: newAddress.type,
      address: newAddress.address,
      latitude: newAddress.latitude,
      longitude: newAddress.longitude,
      city: newAddress.city
    }]);
    setNewAddress({ type: 'Other', address: '', latitude: null, longitude: null, city: '' });
    setShowAddressForm(false);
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

  const handleRoleUpgradeRequest = async (targetRole) => {
    setRoleUpgrade({ action: targetRole, loading: true });
    try {
      if (targetRole === 'restaurant_admin') {
        navigate('/partner-with-us');
        return;
      }
      if (targetRole === 'delivery_partner') {
        navigate('/ride-with-us');
        return;
      }
      const res = await axios.post('/api/profile', { action: 'upgradeRole', role: targetRole });
      if (res.data.success) {
        showAlert('Role upgrade request submitted for admin review.', 'success');
      }
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to submit upgrade request.', 'error');
    } finally {
      setRoleUpgrade({ action: '', loading: false });
    }
  };

  const openTab = (tab) => {
    setActiveTab(tab);
    setIsEditing(false);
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
  const preferredCity = profileData.city || addresses.find(address => address.city)?.city || (isRestaurantAdmin ? 'Kitchen zone' : 'Delivery zone');
  const tabs = isRestaurantAdmin
    ? [
        { id: 'profile', label: 'Manager Profile', Icon: User },
        { id: 'restaurant', label: 'Restaurant Details', Icon: Building2 },
        { id: 'addresses', label: 'Kitchen Address', Icon: MapPin }
      ]
    : [
        { id: 'profile', label: 'Profile', Icon: User },
        { id: 'orders', label: 'Orders', Icon: Package },
        { id: 'addresses', label: 'Addresses', Icon: MapPin }
      ];

  return (
    <main className="zb-profile page-enter">
      <div className="profile-shell">
        <header className="profile-header">
          <div className="profile-avatar" aria-hidden="true">{getInitials(userName)}</div>
          <div className="profile-identity">
            <span className="profile-eyebrow">
              {user?.role === 'restaurant_admin' ? 'Restaurant Manager' : user?.role === 'delivery_partner' ? 'Delivery Partner' : user?.role === 'super_admin' ? 'System Administrator' : 'Customer profile'}
            </span>
            <h1>{userName}</h1>
            <p><span>{roleLabel}</span><span>{preferredCity}</span></p>
          </div>
        </header>

        <nav className="profile-tabs" aria-label="Profile sections">
          {tabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`profile-tab ${activeTab === id ? 'active' : ''}`}
              onClick={() => openTab(id)}
              aria-label={`Open ${label.toLowerCase()} section`}
              aria-current={activeTab === id ? 'page' : undefined}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <section className="profile-workspace">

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

              {ordersLoading ? (
                <ZingBiteInlineLoader logoSize={36} message="Loading your order history..." minHeight="140px" />
              ) : pastOrders.length === 0 ? (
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
                            <h3>{order.restaurantName || 'ZingBite Kitchen'}</h3>
                            <p>
                              <Calendar size={13} />
                              {order.date || 'Recent'} <span>ID {getOrderId(order)}</span>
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
                            <CheckCircle size={12} /> {String(order.status || 'Delivered').replace(/_/g, ' ')}
                          </span>
                          <strong>&#8377;{formatMoney(order.total ?? order.totalAmount)}</strong>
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
                      <button type="button" className="profile-secondary-btn" onClick={() => setVisibleOrderCount(count => count + ORDERS_PAGE_SIZE)}>
                        Show more orders ({pastOrders.length - visibleOrderCount} left) <ArrowRight size={15} />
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
              <div className="profile-section-heading">
                <div>
                  <span>{isRestaurantAdmin ? 'Kitchen Locations' : 'Delivery points'}</span>
                  <h2>{isRestaurantAdmin ? 'Kitchen Addresses' : 'Saved addresses'}</h2>
                </div>
                {!showAddressForm && (
                  <button type="button" className="profile-primary-btn compact" onClick={() => setShowAddressForm(true)}>
                    <Plus size={15} /> {isRestaurantAdmin ? 'Add Kitchen Address' : 'Add address'}
                  </button>
                )}
              </div>

              <div className="profile-address-grid">
                {addresses.map((address) => (
                  <article key={address.id} className="profile-address-item">
                    <div className="profile-address-icon">
                      {isRestaurantAdmin ? (
                        <Building2 size={18} />
                      ) : address.type === 'Home' ? (
                        <Home size={18} />
                      ) : (
                        <MapPin size={18} />
                      )}
                    </div>
                    <span>{address.type}</span>
                    <p>{address.address}</p>
                    {address.city && <small>{address.city}</small>}
                    <button
                      type="button"
                      className="profile-icon-btn danger"
                      onClick={() => setAddresses(prev => prev.filter(item => item.id !== address.id))}
                      aria-label={`Remove ${address.type} address`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </article>
                ))}
              </div>

              {showAddressForm && (
                <form className="profile-form-grid profile-address-form" onSubmit={handleAddAddress}>
                  <label>
                    <SortDropdown
                      fullWidth
                      value={newAddress.type}
                      onChange={type => setNewAddress(prev => ({ ...prev, type }))}
                      options={isRestaurantAdmin ? KITCHEN_ADDRESS_LABEL_OPTIONS : ADDRESS_LABEL_OPTIONS}
                      label={isRestaurantAdmin ? 'Kitchen Type' : 'Label'}
                      ariaLabel={isRestaurantAdmin ? 'Choose kitchen label' : 'Choose an address label'}
                      triggerAriaLabel={isRestaurantAdmin ? 'Kitchen label' : 'Address label'}
                      icon={isRestaurantAdmin ? Building2 : MapPin}
                    />
                  </label>
                  <label className="wide">
                    <span>{isRestaurantAdmin ? 'Kitchen full address' : 'Full address'}</span>
                    <textarea
                      required
                      rows={3}
                      value={newAddress.address}
                      onChange={event => setNewAddress(prev => ({ ...prev, address: event.target.value }))}
                      placeholder={isRestaurantAdmin ? 'Kitchen unit, commercial facility, street, industrial zone, landmark' : 'House no, building, street, landmark'}
                    />
                  </label>
                  <div className="profile-map-tool wide">
                    <button type="button" className="profile-secondary-btn" onClick={() => detectLocation('newAddress')}>
                      <MapPin size={15} /> {geocoding ? 'Detecting...' : 'Auto-detect location'}
                    </button>
                    <div ref={mapRef} className="profile-map" />
                  </div>
                  <div className="profile-form-actions wide">
                    <button type="button" className="profile-secondary-btn" onClick={() => setShowAddressForm(false)}>Cancel</button>
                    <button type="submit" className="profile-primary-btn compact">{isRestaurantAdmin ? 'Save Kitchen Address' : 'Save address'}</button>
                  </div>
                </form>
              )}
            </section>
          )}

          {activeTab === 'profile' && (
            <section className="profile-section">
              <div className="profile-section-heading">
                <div>
                  <span>Account</span>
                  <h2>{isRestaurantAdmin ? 'Manager Profile' : 'Personal details'}</h2>
                </div>
                <button type="button" className="profile-secondary-btn" onClick={() => setIsEditing(prev => !prev)}>
                  <Edit3 size={15} /> {isEditing ? 'Cancel edit' : 'Edit profile'}
                </button>
              </div>

              {isEditing ? (
                <form className="profile-form-grid" onSubmit={handleProfileSave}>
                  <label>
                    <span>Full name</span>
                    <input
                      required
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
                      value={profileData.mobile}
                      onChange={event => setProfileData(prev => ({ ...prev, mobile: event.target.value }))}
                      placeholder="Phone number"
                    />
                  </label>
                  <label className="wide">
                    <span>{isRestaurantAdmin ? 'Kitchen Address' : 'Default address'}</span>
                    <textarea
                      rows={3}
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
                    <strong>{profileData.email}</strong>
                  </div>
                  <div>
                    <Phone size={16} />
                    <span>Mobile</span>
                    <strong>{profileData.mobile || 'Not provided'}</strong>
                  </div>
                  <div className="wide">
                    <MapPin size={16} />
                    <span>{isRestaurantAdmin ? 'Kitchen Address' : 'Default address'}</span>
                    <strong>{profileData.address}</strong>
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

              {/* Partner options only for non-admin/customer users */}
              {!isRestaurantAdmin && (
                <>
                  <div className="profile-subsection">
                    <h2>Work with ZingBite</h2>
                    <p>Choose a partner path when you are ready.</p>
                  </div>
                  <div className="profile-access-grid">
                    {user?.role !== 'restaurant_admin' && (
                      <button type="button" onClick={() => handleRoleUpgradeRequest('restaurant_admin')} disabled={roleUpgrade.loading}>
                        <Building2 size={18} />
                        <span>
                          <strong>Restaurant partner</strong>
                          Open a ZingBite kitchen profile
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    )}
                    {user?.role !== 'delivery_partner' && (
                      <button type="button" onClick={() => handleRoleUpgradeRequest('delivery_partner')} disabled={roleUpgrade.loading}>
                        <Bike size={18} />
                        <span>
                          <strong>Delivery partner</strong>
                          Start accepting delivery runs
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    )}
                  </div>
                </>
              )}
            </section>
          )}
        </section>
      </div>
    </main>
  );
};

export default Profile;
