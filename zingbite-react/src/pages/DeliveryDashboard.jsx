import { Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import ZingBiteInlineLoader from '../components/loader/ZingBiteInlineLoader';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUpRight,
  Bike,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Loader,
  LogOut,
  MapPin,
  MessageSquare,
  Navigation,
  PackageCheck,
  Radio,
  Route,
  Search,
  ShieldCheck,
  Store,
  WalletCards
} from 'lucide-react';
import ChatWidget from '../components/ChatWidget';
import { AuthContext } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import useSSE from '../hooks/useSSE';
import useLeaflet from '../hooks/useLeaflet';
import '../styles/delivery-dashboard.css';

const DELIVERY_LIST_PAGE_SIZE = 4;
const PAYOUT_PER_RUN = 45;

const normalizeDeliveryStatus = (status) => String(status || '').trim().toUpperCase().replace(/[\s-]/g, '_');

const formatDeliveryStatus = (status) => normalizeDeliveryStatus(status)
  .split('_')
  .filter(Boolean)
  .map(word => word.charAt(0) + word.slice(1).toLowerCase())
  .join(' ');

const formatCurrency = (amount) => Number(amount ?? 0).toFixed(2);

const getBadgeClass = (status) => normalizeDeliveryStatus(status).toLowerCase().replace(/_/g, '-') || 'unknown';

const getNextStatusAction = (status) => {
  switch (normalizeDeliveryStatus(status)) {
    case 'READY_FOR_PICKUP':
    case 'WAITING_TO_DISPATCH':
      return { label: 'Pick Up', nextStatus: 'PICKED_UP' };
    case 'PICKED_UP':
      return { label: 'Start Route', nextStatus: 'OUT_FOR_DELIVERY' };
    case 'OUT_FOR_DELIVERY':
      return { label: 'Deliver', nextStatus: 'DELIVERED' };
    default:
      return null;
  }
};

const isLiveRun = (order) => !['DELIVERED', 'CANCELLED', 'PENDING_PAYMENT'].includes(normalizeDeliveryStatus(order?.status));

const toFiniteNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const isValidLatLng = (lat, lng) => (
  Number.isFinite(lat)
  && Number.isFinite(lng)
  && lat >= -90
  && lat <= 90
  && lng >= -180
  && lng <= 180
);

const getLatLngPair = (source) => {
  if (!source) return null;

  if (Array.isArray(source) && source.length >= 2) {
    const lat = toFiniteNumber(source[0]);
    const lng = toFiniteNumber(source[1]);
    return isValidLatLng(lat, lng) ? [lat, lng] : null;
  }

  if (typeof source === 'string') {
    const [latRaw, lngRaw] = source.split(',');
    const lat = toFiniteNumber(latRaw);
    const lng = toFiniteNumber(lngRaw);
    return isValidLatLng(lat, lng) ? [lat, lng] : null;
  }

  if (typeof source !== 'object') return null;

  const lat = toFiniteNumber(source.lat ?? source.latitude);
  const lng = toFiniteNumber(source.lng ?? source.lon ?? source.longitude);
  return isValidLatLng(lat, lng) ? [lat, lng] : null;
};

const getRouteLatLngs = (path) => (
  Array.isArray(path) ? path.map(point => getLatLngPair(point)).filter(Boolean) : []
);

const getOrderLatLng = (order, latKeys, lngKeys) => {
  if (!order) return null;

  for (const latKey of latKeys) {
    for (const lngKey of lngKeys) {
      const lat = toFiniteNumber(order[latKey]);
      const lng = toFiniteNumber(order[lngKey]);
      if (isValidLatLng(lat, lng)) return [lat, lng];
    }
  }

  return null;
};

const getRestaurantCoords = (order) => getOrderLatLng(
  order,
  ['restaurantLat', 'restaurantLatitude', 'kitchenLat', 'kitchenLatitude', 'storeLat', 'storeLatitude'],
  ['restaurantLon', 'restaurantLng', 'restaurantLongitude', 'kitchenLon', 'kitchenLng', 'kitchenLongitude', 'storeLon', 'storeLng', 'storeLongitude']
);

const getCustomerCoords = (order) => getOrderLatLng(
  order,
  ['customerLat', 'customerLatitude', 'deliveryLat', 'deliveryLatitude', 'dropoffLat', 'dropoffLatitude', 'userLat', 'userLatitude'],
  ['customerLon', 'customerLng', 'customerLongitude', 'deliveryLon', 'deliveryLng', 'deliveryLongitude', 'dropoffLon', 'dropoffLng', 'dropoffLongitude', 'userLon', 'userLng', 'userLongitude']
);

const getRiderCoords = (order) => getOrderLatLng(
  order,
  ['riderLat', 'riderLatitude', 'driverLat', 'driverLatitude', 'deliveryPartnerLat', 'deliveryPartnerLatitude'],
  ['riderLon', 'riderLng', 'riderLongitude', 'driverLon', 'driverLng', 'driverLongitude', 'deliveryPartnerLon', 'deliveryPartnerLng', 'deliveryPartnerLongitude']
);

const getRoutePoints = (order) => {
  const firstMile = getRouteLatLngs(order?.pathFM);
  const lastMile = getRouteLatLngs(order?.pathLM1);
  const firstMileEnd = firstMile.length ? firstMile[firstMile.length - 1] : null;
  const lastMileStart = lastMile.length ? lastMile[0] : null;
  const lastMileEnd = lastMile.length ? lastMile[lastMile.length - 1] : null;
  const restaurant = getRestaurantCoords(order) || firstMileEnd || lastMileStart;
  const customer = getCustomerCoords(order) || lastMileEnd;
  const rider = getLatLngPair(order?.gpsCoordinates) || getRiderCoords(order) || firstMile[0] || restaurant;
  const isLastMile = ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(normalizeDeliveryStatus(order?.status));

  if (isLastMile) return lastMile.length > 1 ? lastMile : [restaurant, customer].filter(Boolean);
  return firstMile.length > 1 ? firstMile : [rider, restaurant].filter(Boolean);
};

const getRouteDistance = (points) => points.reduce((sum, point, index) => {
  if (index === 0) return 0;
  const previous = points[index - 1];
  return sum + Math.hypot(point[0] - previous[0], point[1] - previous[1]);
}, 0);

const interpolateRoute = (points, progressPercent) => {
  if (!points.length) return null;
  if (points.length === 1) return points[0];

  const total = getRouteDistance(points);
  if (total === 0) return points[0];

  let remaining = (Math.max(0, Math.min(100, progressPercent)) / 100) * total;
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1];
    const to = points[i];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (remaining <= length) {
      const ratio = length ? remaining / length : 0;
      return [
        from[0] + ((to[0] - from[0]) * ratio),
        from[1] + ((to[1] - from[1]) * ratio)
      ];
    }
    remaining -= length;
  }

  return points[points.length - 1];
};

const getRouteProgress = (points, lat, lng, fallbackProgress = 0) => {
  if (points.length < 2 || !isValidLatLng(lat, lng)) {
    return Math.max(0, Math.min(100, Number(fallbackProgress) || 0));
  }

  const total = getRouteDistance(points);
  if (total === 0) return Math.max(0, Math.min(100, Number(fallbackProgress) || 0));

  let walked = 0;
  let best = { distanceSq: Infinity, along: 0 };
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1];
    const to = points[i];
    const dLat = to[0] - from[0];
    const dLng = to[1] - from[1];
    const lengthSq = (dLat * dLat) + (dLng * dLng);
    const length = Math.sqrt(lengthSq);
    if (!length) continue;

    const t = Math.max(0, Math.min(1, (((lat - from[0]) * dLat) + ((lng - from[1]) * dLng)) / lengthSq));
    const projectedLat = from[0] + (dLat * t);
    const projectedLng = from[1] + (dLng * t);
    const distanceSq = ((lat - projectedLat) ** 2) + ((lng - projectedLng) ** 2);
    if (distanceSq < best.distanceSq) best = { distanceSq, along: walked + (length * t) };
    walked += length;
  }

  return Math.max(0, Math.min(100, (best.along / total) * 100));
};

const getRouteProgressPoints = (points, progressPercent) => {
  const target = interpolateRoute(points, progressPercent);
  if (!target || points.length < 2) return points;
  const targetProgress = Math.max(0, Math.min(100, progressPercent));
  if (targetProgress >= 100) return points;
  if (targetProgress <= 0) return [points[0], points[0]];

  const total = getRouteDistance(points);
  let remaining = (targetProgress / 100) * total;
  const progressPoints = [points[0]];

  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1];
    const to = points[i];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (remaining <= length) {
      progressPoints.push(target);
      return progressPoints;
    }
    progressPoints.push(to);
    remaining -= length;
  }

  return progressPoints;
};

const playTone = (type = 'update') => {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(type === 'new' ? 760 : 560, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  } catch {
    // Browser may block audio until the user interacts.
  }
};

const EmptyState = ({ icon: Icon = AlertTriangle, title, body }) => (
  <div className="dp-empty">
    <Icon size={30} />
    <strong>{title}</strong>
    {body && <span>{body}</span>}
  </div>
);

const DeliveryRouteMap = ({ order }) => {
  const { leafletLoaded, L } = useLeaflet();
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const riderMarkerRef = useRef(null);
  const restaurantMarkerRef = useRef(null);
  const customerMarkerRef = useRef(null);
  const routePolylineRef = useRef(null);
  const progressPolylineRef = useRef(null);
  const hasCenteredRef = useRef(false);
  const [recenterCount, setRecenterCount] = useState(0);

  const progress = Math.max(0, Math.min(100, Number(order?.gpsProgress || 0)));
  const routePoints = getRoutePoints(order);
  const hasRoute = routePoints.length > 1;
  const restaurant = getRestaurantCoords(order);
  const customer = getCustomerCoords(order);
  const riderCoords = getLatLngPair(order?.gpsCoordinates) || getRiderCoords(order) || interpolateRoute(routePoints, progress);

  const hasMapData = hasRoute || restaurant || customer || riderCoords;

  // Initialize map
  useEffect(() => {
    if (!hasMapData || !leafletLoaded || !L || !mapRef.current || mapInstanceRef.current) return;

    const center = riderCoords || restaurant || customer || [12.9716, 77.5946];
    const map = L.map(mapRef.current, {
      zoomControl: true,
      scrollWheelZoom: true
    }).setView(center, 14);
    mapInstanceRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    setTimeout(() => {
      if (mapInstanceRef.current) mapInstanceRef.current.invalidateSize();
    }, 200);

    hasCenteredRef.current = false;
  }, [leafletLoaded, L, hasMapData, order?.orderId]);

  // Cleanup on unmount
  useEffect(() => () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }
  }, []);

  // Resize handler
  useEffect(() => {
    let timeoutId;
    const handleResize = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        if (mapInstanceRef.current) mapInstanceRef.current.invalidateSize();
      }, 250);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      clearTimeout(timeoutId);
    };
  }, []);

  // Update markers and polylines
  useEffect(() => {
    if (!hasMapData || !leafletLoaded || !L || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    const restaurantIcon = L.divIcon({
      html: '<div class="dp-map-pin dp-map-pin-restaurant"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/></svg></div>',
      className: 'dp-map-marker',
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });

    const customerIcon = L.divIcon({
      html: '<div class="dp-map-pin dp-map-pin-customer"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg></div>',
      className: 'dp-map-marker',
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });

    const riderIcon = L.divIcon({
      html: '<div class="dp-map-pin dp-map-pin-rider"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg></div>',
      className: 'dp-map-marker',
      iconSize: [36, 36],
      iconAnchor: [18, 18]
    });

    const updateMarker = (ref, coords, icon, popup) => {
      if (!coords) {
        if (ref.current) { ref.current.remove(); ref.current = null; }
        return;
      }
      if (!ref.current) {
        ref.current = L.marker(coords, { icon }).addTo(map).bindPopup(popup);
      } else {
        ref.current.setLatLng(coords);
      }
    };

    updateMarker(restaurantMarkerRef, restaurant, restaurantIcon, `<b>${order?.restaurantName || 'Restaurant'}</b>`);
    updateMarker(customerMarkerRef, customer, customerIcon, `<b>${order?.customerName || 'Customer'}</b>`);
    updateMarker(riderMarkerRef, riderCoords, riderIcon, '<b>Your location</b>');

    // Draw route polyline
    if (routePolylineRef.current) { routePolylineRef.current.remove(); routePolylineRef.current = null; }
    if (progressPolylineRef.current) { progressPolylineRef.current.remove(); progressPolylineRef.current = null; }

    if (hasRoute) {
      routePolylineRef.current = L.polyline(routePoints, {
        color: 'rgba(100, 116, 139, 0.35)',
        weight: 5,
        opacity: 1,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(map);

      const progressPoints = getRouteProgressPoints(routePoints, progress);
      if (progressPoints.length > 1) {
        progressPolylineRef.current = L.polyline(progressPoints, {
          color: '#f7374f',
          weight: 5,
          opacity: 0.9,
          lineCap: 'round',
          lineJoin: 'round'
        }).addTo(map);
      }
    }

    // Fit bounds on first load or recenter
    if (!hasCenteredRef.current) {
      const boundsPoints = [
        ...(restaurant ? [restaurant] : []),
        ...(customer ? [customer] : []),
        ...(riderCoords ? [riderCoords] : []),
        ...routePoints
      ];
      if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 15);
      } else if (boundsPoints.length > 1) {
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [40, 40] });
      }
      hasCenteredRef.current = true;
    }
  }, [leafletLoaded, L, hasMapData, order, routePoints, hasRoute, restaurant, customer, riderCoords, progress, recenterCount]);

  const handleRecenter = () => {
    hasCenteredRef.current = false;
    setRecenterCount(prev => prev + 1);
  };

  if (!hasMapData) {
    return (
      <div className="dp-route-preview dp-route-preview-empty" aria-label="Delivery route preview">
        <div className="dp-map-empty-state">
          <MapPin size={28} />
          <strong>Route standby</strong>
          <span>The live map will appear when GPS or route coordinates become available.</span>
        </div>
      </div>
    );
  }

  return (
    <div className="dp-route-preview" aria-label="Delivery route map">
      <div className="dp-map-overlay-label">
        {order?.gpsCoordinates ? 'Live GPS map' : 'Route map'}
      </div>

      <div className="dp-map-legend" aria-hidden="true">
        {restaurant && <span><i className="dp-legend-dot dp-legend-restaurant" />Pickup</span>}
        {riderCoords && <span><i className="dp-legend-dot dp-legend-rider" />You</span>}
        {customer && <span><i className="dp-legend-dot dp-legend-customer" />Customer</span>}
      </div>

      {leafletLoaded && (
        <button className="dp-map-recenter" onClick={handleRecenter} aria-label="Recenter map">
          <Navigation size={14} />
          Recenter
        </button>
      )}

      <div className="dp-map-readout">
        <strong>{progress.toFixed(0)}%</strong>
        <span>{order?.gpsCoordinates || 'Route telemetry standby'}</span>
      </div>

      {leafletLoaded ? (
        <div ref={mapRef} className="dp-map-container" />
      ) : (
        <div className="dp-map-loading">
          <ZingBiteInlineLoader logoSize={30} message="Loading map..." minHeight="90px" />
        </div>
      )}
    </div>
  );
};

const RunTimeline = ({ order, actionLoading, onStatusUpdate }) => {
  const steps = [
    { key: 'ACCEPTED', label: 'Accepted' },
    { key: 'PREPARING', label: 'Kitchen prep' },
    { key: 'READY_FOR_PICKUP', label: 'Pickup ready' },
    { key: 'PICKED_UP', label: 'Picked up' },
    { key: 'OUT_FOR_DELIVERY', label: 'On route' },
    { key: 'DELIVERED', label: 'Done' }
  ];
  const normalized = normalizeDeliveryStatus(order.status);
  const indexByStatus = {
    PLACED: 0,
    ACCEPTED: 0,
    PREPARING: 1,
    WAITING_TO_DISPATCH: 2,
    READY_FOR_PICKUP: 2,
    PICKED_UP: 3,
    OUT_FOR_DELIVERY: 4,
    DELIVERED: 5
  };
  const currentIndex = indexByStatus[normalized] ?? 0;
  const nextAction = getNextStatusAction(order.status);

  return (
    <div className="dp-timeline" aria-label={`Delivery progress for order ${order.formattedId || order.orderId}`}>
      {steps.map((step, index) => (
        <div className={`dp-step ${currentIndex >= index ? 'is-done' : ''}`} key={step.key}>
          <span>{currentIndex > index ? <CheckCircle2 size={13} /> : index + 1}</span>
          <small>{step.label}</small>
        </div>
      ))}
      {nextAction && (
        <button
          className="dp-btn dp-btn-primary dp-step-action"
          disabled={actionLoading === order.orderId}
          onClick={() => onStatusUpdate(order.orderId, nextAction.nextStatus)}
        >
          {actionLoading === order.orderId ? <Loader className="dp-spin" size={15} /> : <CheckCircle2 size={15} />}
          {nextAction.label}
        </button>
      )}
    </div>
  );
};

const DeliveryDashboard = () => {
  const { user, logout, loading: authLoading, updateUser } = useContext(AuthContext);
  const { showAlert } = useModal();
  const navigate = useNavigate();
  const hasUser = Boolean(user);
  const userRole = user?.role;

  const [data, setData] = useState({
    available: [],
    active: [],
    completed: [],
    totalEarnings: 0,
    completedCount: 0,
    dailyEarnings: {},
    weeklyEarnings: {}
  });
  const [riderStatus, setRiderStatus] = useState(user?.riderStatus || 'Inactive');
  const [loading, setLoading] = useState(true);
  const [toggleLoading, setToggleLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);
  const [activeTab, setActiveTab] = useState('tasks');
  const [searchTerm, setSearchTerm] = useState('');
  const [visibleAvailableCount, setVisibleAvailableCount] = useState(DELIVERY_LIST_PAGE_SIZE);
  const [visibleActiveCount, setVisibleActiveCount] = useState(DELIVERY_LIST_PAGE_SIZE);
  const [expandedOrders, setExpandedOrders] = useState({});
  const [activeChatOrderId, setActiveChatOrderId] = useState(null);
  const [simulating, setSimulating] = useState({});
  const [watching, setWatching] = useState({});
  const simulatorsRef = useRef({});
  const watchersRef = useRef({});
  const activeOrdersRef = useRef([]);
  const userRef = useRef(user);
  const updateUserRef = useRef(updateUser);

  useEffect(() => {
    userRef.current = user;
    updateUserRef.current = updateUser;
  }, [updateUser, user]);

  useEffect(() => {
    activeOrdersRef.current = data.active || [];
  }, [data.active]);

  const syncRiderStatus = useCallback((nextStatus) => {
    if (!nextStatus) return;

    setRiderStatus(nextStatus);

    const currentUser = userRef.current;
    if (currentUser && currentUser.riderStatus !== nextStatus) {
      updateUserRef.current?.({ ...currentUser, riderStatus: nextStatus });
    }
  }, []);

  useEffect(() => {
    if (user?.riderStatus) setRiderStatus(user.riderStatus);
  }, [user?.riderStatus]);

  const fetchDeliveryData = useCallback(async (isBackground = false) => {
    try {
      if (!isBackground) setLoading(true);
      const res = await axios.get('/api/delivery');
      const nextData = {
        available: [],
        active: [],
        completed: [],
        totalEarnings: 0,
        completedCount: 0,
        dailyEarnings: {},
        weeklyEarnings: {},
        ...(res.data || {})
      };
      setData(nextData);
      syncRiderStatus(nextData.riderStatus);
    } catch (err) {
      console.error('[DeliveryDashboard] load failed:', err);
    } finally {
      if (!isBackground) setLoading(false);
    }
  }, [syncRiderStatus]);

  useEffect(() => {
    if (authLoading) return;
    if (!hasUser) {
      navigate('/login?redirect=/delivery');
      return;
    }
    if (userRole !== 'delivery_partner') {
      setLoading(false);
      return;
    }
    fetchDeliveryData(false);
  }, [authLoading, fetchDeliveryData, hasUser, navigate, userRole]);

  useEffect(() => () => {
    Object.values(simulatorsRef.current).forEach(id => clearInterval(id));
    Object.values(watchersRef.current).forEach(id => navigator.geolocation?.clearWatch(id));
  }, []);

  const ssePath = user
    ? (window.location.pathname.startsWith('/zingbite') ? '/zingbite/api/stream?topic=rider_orders' : '/api/stream?topic=rider_orders')
    : null;

  useSSE(ssePath, (event) => {
    try {
      const payload = JSON.parse(event.data);
      if (payload?.event === 'new_order' || payload?.event === 'new_request') {
        playTone('new');
        fetchDeliveryData(true);
        return;
      }

      if (!payload?.orderId) return;

      if (payload.event === 'rider_accepted') {
        if (payload.riderId === user?.userID) {
          fetchDeliveryData(true);
        } else {
          setData(prev => ({
            ...prev,
            available: (prev.available || []).filter(order => order.orderId !== payload.orderId)
          }));
        }
        return;
      }

      playTone('update');
      setData(prev => ({
        ...prev,
        active: (prev.active || []).map(order => order.orderId === payload.orderId ? { ...order, ...payload } : order),
        available: (prev.available || []).map(order => order.orderId === payload.orderId ? { ...order, ...payload } : order)
      }));
    } catch (err) {
      console.error('[DeliveryDashboard] SSE error:', err);
    }
  }, { enabled: !!user });

  const availableRuns = data.available || [];
  const activeRuns = data.active || [];
  const completedRuns = data.completed || [];
  const visibleAvailableRuns = availableRuns.slice(0, visibleAvailableCount);
  const visibleActiveRuns = activeRuns.slice(0, visibleActiveCount);
  const activeRouteQueue = useMemo(() => activeRuns.filter(isLiveRun), [activeRuns]);
  const activeMapOrder = useMemo(() => (
    activeRouteQueue.find(order => ['PICKED_UP', 'OUT_FOR_DELIVERY'].includes(normalizeDeliveryStatus(order.status)))
    || activeRouteQueue[0]
    || null
  ), [activeRouteQueue]);
  const activeMapStatus = normalizeDeliveryStatus(activeMapOrder?.status);
  const routeProgress = Math.max(0, Math.min(100, Number(activeMapOrder?.gpsProgress || 0)));
  const activeCollectTotal = activeRuns.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const openPayoutEstimate = availableRuns.length * PAYOUT_PER_RUN;
  const dailyEarningsEntries = Object.entries(data.dailyEarnings || {});
  const weeklyEarningsEntries = Object.entries(data.weeklyEarnings || {});

  const filteredCompletedRuns = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return completedRuns;
    return completedRuns.filter(order => (
      order.formattedId?.toLowerCase().includes(query)
      || String(order.orderId).includes(query)
      || order.restaurantName?.toLowerCase().includes(query)
      || order.completedAt?.toLowerCase().includes(query)
    ));
  }, [completedRuns, searchTerm]);

  const riderDisplayName = user?.userName || user?.username || 'Delivery Rider';
  const riderFirstName = riderDisplayName.trim().split(/\s+/)[0] || 'Rider';
  const nextActionTitle = activeMapOrder ? 'Continue active delivery' : availableRuns.length ? 'Claim a delivery run' : 'Stand by for offers';
  const nextActionCopy = activeMapOrder
    ? `${activeMapOrder.formattedId || `Order #${activeMapOrder.orderId}`} is moving from pickup to ${activeMapOrder.customerName || 'the customer'}.`
    : availableRuns.length
      ? `${availableRuns.length} run${availableRuns.length === 1 ? '' : 's'} waiting on the offer board.`
      : riderStatus === 'Active'
        ? 'You are online. New customer orders will appear here.'
        : 'Go active when you are ready to receive delivery offers.';
  const nextActionHref = activeMapOrder ? '#active-route' : availableRuns.length ? '#offer-board' : '#availability-control';
  const nextActionLabel = activeMapOrder ? 'Open live route' : availableRuns.length ? 'Review offers' : 'Check availability';

  const handleToggleAvailability = async () => {
    try {
      setToggleLoading(true);
      const res = await axios.post('/api/delivery', { action: 'toggleAvailability' });
      if (res.data?.success) {
        const nextStatus = res.data.riderStatus;
        syncRiderStatus(nextStatus);
        showAlert(`Status updated to ${nextStatus}`, 'success', 'Availability Updated');
      }
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to toggle availability', 'error', 'Update Failed');
    } finally {
      setToggleLoading(false);
    }
  };

  const handleClaimRun = async (orderId) => {
    try {
      setActionLoading(orderId);
      await axios.post('/api/delivery', { action: 'acceptOrder', orderId }, { timeout: 15000 });
      showAlert('Delivery run claimed successfully.', 'success', 'Claim Run Success');
      await fetchDeliveryData(false);
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to claim delivery run. Please try again.', 'error', 'Claim Run Failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleUpdateStatus = async (orderId, nextStatus) => {
    try {
      setActionLoading(orderId);
      await axios.post('/api/delivery', { orderId, status: nextStatus }, { timeout: 15000 });
      await fetchDeliveryData(false);
    } catch (err) {
      showAlert(`Failed to update status: ${err.response?.data?.error || err.message || 'Request failed'}`, 'error', 'Status Update Failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleUpdateGPS = async (orderId, progress, latitude = null, longitude = null) => {
    const safeProgress = Math.max(0, Math.min(100, Number(progress) || 0));
    const payload = { action: 'updateGPS', orderId, progress: safeProgress };
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      payload.latitude = latitude;
      payload.longitude = longitude;
    }

    try {
      const res = await axios.post('/api/delivery', payload);
      const responseData = res.data || {};
      setData(prev => ({
        ...prev,
        active: (prev.active || []).map(order => order.orderId === orderId
          ? {
              ...order,
              gpsProgress: safeProgress,
              gpsCoordinates: payload.latitude !== undefined ? `${latitude.toFixed(5)},${longitude.toFixed(5)}` : order.gpsCoordinates,
              pathFM: responseData.pathFM || order.pathFM,
              pathLM1: responseData.pathLM1 || order.pathLM1
            }
          : order)
      }));
    } catch (err) {
      console.error('[DeliveryDashboard] GPS update failed:', err);
    }
  };

  const handleProgressChange = (order, progress) => {
    if (!order?.orderId) return;
    const coords = interpolateRoute(getRoutePoints(order), progress);
    handleUpdateGPS(order.orderId, progress, coords?.[0] ?? null, coords?.[1] ?? null);
  };

  const toggleAutoSimulate = (order, currentProgress = 0) => {
    const orderId = order?.orderId;
    if (!orderId) return;

    if (simulatorsRef.current[orderId]) {
      clearInterval(simulatorsRef.current[orderId]);
      delete simulatorsRef.current[orderId];
      setSimulating(prev => ({ ...prev, [orderId]: false }));
      return;
    }

    let progress = currentProgress >= 100 ? 0 : currentProgress;
    simulatorsRef.current[orderId] = setInterval(() => {
      progress = Math.min(100, progress + 5);
      const currentOrder = activeOrdersRef.current.find(item => item.orderId === orderId) || order;
      const coords = interpolateRoute(getRoutePoints(currentOrder), progress);
      handleUpdateGPS(orderId, progress, coords?.[0] ?? null, coords?.[1] ?? null);
      if (progress >= 100) {
        clearInterval(simulatorsRef.current[orderId]);
        delete simulatorsRef.current[orderId];
        setSimulating(prev => ({ ...prev, [orderId]: false }));
      }
    }, 1200);
    setSimulating(prev => ({ ...prev, [orderId]: true }));
  };

  const toggleWatchLocation = (order) => {
    const orderId = order?.orderId;
    if (!orderId) return;

    if (watchersRef.current[orderId]) {
      navigator.geolocation.clearWatch(watchersRef.current[orderId]);
      delete watchersRef.current[orderId];
      setWatching(prev => ({ ...prev, [orderId]: false }));
      return;
    }

    if (!navigator.geolocation) {
      showAlert('Geolocation is not supported by this browser.', 'error', 'Geolocation unavailable');
      return;
    }

    if (simulatorsRef.current[orderId]) toggleAutoSimulate(order);

    watchersRef.current[orderId] = navigator.geolocation.watchPosition(
      position => {
        const { latitude, longitude } = position.coords;
        const currentOrder = activeOrdersRef.current.find(item => item.orderId === orderId) || order;
        const progress = getRouteProgress(
          getRoutePoints(currentOrder),
          latitude,
          longitude,
          currentOrder.gpsProgress ?? order.gpsProgress ?? 0
        );
        handleUpdateGPS(orderId, progress, latitude, longitude);
      },
      error => {
        showAlert(`Error retrieving geolocation: ${error.message}`, 'error', 'Geolocation Error');
        delete watchersRef.current[orderId];
        setWatching(prev => ({ ...prev, [orderId]: false }));
      },
      { enableHighAccuracy: true, maximumAge: 1000 }
    );
    setWatching(prev => ({ ...prev, [orderId]: true }));
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login?redirect=/delivery');
  };

  if (authLoading || loading) {
    return (
      <main className="dp-page dp-center">
        <ZingBiteInlineLoader />
      </main>
    );
  }

  if (user && user.role !== 'delivery_partner') {
    return (
      <main className="dp-page dp-center">
        <section className="dp-access">
          <AlertTriangle size={42} />
          <h1>Access Restricted</h1>
          <p>You do not have permission to access the Delivery Partner Portal. You are currently logged in as a <strong>{user.role}</strong>.</p>
          <div className="dp-actions">
            <button className="dp-btn dp-btn-primary" onClick={() => navigate('/login?redirect=/delivery')}>Switch Account</button>
            <button className="dp-btn dp-btn-ghost" onClick={handleLogout}>Logout</button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main id="rider-ops" className="dp-page">
        <header className="dp-header">
          <div className="dp-brand">
            <span><Bike size={23} /></span>
            <div>
              <strong>ZingBite</strong>
              <small>Delivery partner</small>
            </div>
          </div>

          <div className="dp-hero-copy">
            <span className="dp-kicker">Rider ops</span>
            <h1>Good to see you, <span>{riderFirstName}</span>.</h1>
            <p>Today's handoffs, route focus, and payout state are ready.</p>
          </div>

          <div className="dp-status-actions" id="availability-control">
            <div className="dp-status-pill" aria-live="polite">
              <span className={riderStatus === 'Active' ? 'is-active' : ''} />
              <div>
                <small>Current status</small>
                <strong>{riderStatus === 'Active' ? 'Online & accepting runs' : 'You are offline'}</strong>
              </div>
            </div>
            <button className={`dp-btn ${riderStatus === 'Active' ? 'dp-btn-success' : 'dp-btn-primary'}`} disabled={toggleLoading} onClick={handleToggleAvailability}>
              {toggleLoading ? <Loader className="dp-spin" size={16} /> : <Bike size={16} />}
              {riderStatus === 'Active' ? 'Go offline' : 'Go active'}
            </button>
            <button className="dp-icon-btn" aria-label="Logout" onClick={handleLogout}>
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <section className="dp-kpis" aria-label="Shift summary">
          <article className="is-money">
            <WalletCards size={21} />
            <span>Total earnings</span>
            <strong>&#8377;{formatCurrency(data.totalEarnings)}</strong>
          </article>
          <article className="is-done">
            <PackageCheck size={21} />
            <span>Completed</span>
            <strong>{data.completedCount ?? 0}</strong>
          </article>
          <article className="is-route">
            <Navigation size={21} />
            <span>Active runs</span>
            <strong>{activeRuns.length}</strong>
          </article>
          <article className="is-offer">
            <Radio size={21} />
            <span>Open offers</span>
            <strong>{availableRuns.length}</strong>
          </article>
        </section>

        <div className="dp-layout">
          <aside className="dp-sidebar">
            <nav className="dp-tabs" aria-label="Delivery portal sections">
              <button aria-label="Open runs tab" className={activeTab === 'tasks' ? 'is-active' : ''} onClick={() => setActiveTab('tasks')}>
                <Route size={17} />
                <span>Deliveries</span>
                <b>{activeRuns.length + availableRuns.length}</b>
              </button>
              <button aria-label="Open earnings tab" className={activeTab === 'earnings' ? 'is-active' : ''} onClick={() => setActiveTab('earnings')}>
                <WalletCards size={17} />
                <span>Earnings</span>
                <b>{completedRuns.length}</b>
              </button>
            </nav>

            <section className="dp-side-card">
              <h2>Shift load</h2>
              <div>
                <span>To collect</span>
                <strong>&#8377;{formatCurrency(activeCollectTotal)}</strong>
              </div>
              <div>
                <span>Offer estimate</span>
                <strong>&#8377;{formatCurrency(openPayoutEstimate)}</strong>
              </div>
              <div>
                <span>Route focus</span>
                <strong>{activeMapOrder?.formattedId || 'None'}</strong>
              </div>
            </section>
          </aside>

          <section className="dp-main">
            {activeTab === 'tasks' && (
              <div className="dp-task-view">
                <section className="dp-next">
                  <span><ArrowUpRight size={20} /></span>
                  <div>
                    <small>Next best action</small>
                    <h2>{nextActionTitle}</h2>
                    <p>{nextActionCopy}</p>
                  </div>
                  <a href={nextActionHref}>{nextActionLabel}<ChevronRight size={16} /></a>
                </section>

                <div className="dp-route-grid-layout">
                  <section className="dp-panel" id="active-route">
                    <div className="dp-panel-head">
                      <div>
                        <small>Route focus</small>
                        <h2>{activeMapOrder ? 'Live delivery route' : 'Route standby'}</h2>
                        <p>{activeMapOrder ? 'One accepted run stays in focus for map and GPS controls.' : 'Claim a run to open map guidance and delivery controls.'}</p>
                      </div>
                      {activeMapOrder && <span className={`dp-badge ${getBadgeClass(activeMapOrder.status)}`}>{formatDeliveryStatus(activeMapOrder.status)}</span>}
                    </div>

                    {activeMapOrder ? (
                      <>
                        <div className="dp-route-facts">
                          <div><small>Trip</small><strong>{activeMapOrder.formattedId || `#${activeMapOrder.orderId}`}</strong></div>
                          <div><small>Pickup</small><strong>{activeMapOrder.restaurantName || 'Restaurant'}</strong></div>
                          <div><small>Customer</small><strong>{activeMapOrder.customerName || 'Accepted customer'}</strong></div>
                          <div><small>Collect</small><strong>&#8377;{formatCurrency(activeMapOrder.total)}</strong></div>
                        </div>
                        <DeliveryRouteMap order={activeMapOrder} />

                        {activeMapStatus === 'OUT_FOR_DELIVERY' && (
                          <div className="dp-gps-panel">
                            <div className="dp-gps-head">
                              <div>
                                <strong>Live GPS telemetry</strong>
                                <span>{routeProgress.toFixed(0)}% route progress</span>
                              </div>
                              <div className="dp-chip-row">
                                {watching[activeMapOrder.orderId] && <span>Live GPS</span>}
                                {simulating[activeMapOrder.orderId] && <span>Simulating</span>}
                              </div>
                            </div>
                            <input
                              aria-label={`Route progress for ${activeMapOrder.formattedId || activeMapOrder.orderId}`}
                              type="range"
                              min="0"
                              max="100"
                              step="1"
                              value={routeProgress}
                              disabled={!!simulating[activeMapOrder.orderId] || !!watching[activeMapOrder.orderId]}
                              onChange={event => handleProgressChange(activeMapOrder, Number(event.target.value))}
                            />
                            <div className="dp-actions">
                              <button className={`dp-btn ${simulating[activeMapOrder.orderId] ? 'dp-btn-warn' : 'dp-btn-primary'}`} disabled={!!watching[activeMapOrder.orderId]} onClick={() => toggleAutoSimulate(activeMapOrder, routeProgress)}>
                                <Activity size={15} />
                                {simulating[activeMapOrder.orderId] ? 'Stop simulation' : 'Start simulation'}
                              </button>
                              <button className={`dp-btn ${watching[activeMapOrder.orderId] ? 'dp-btn-danger' : 'dp-btn-success'}`} onClick={() => toggleWatchLocation(activeMapOrder)}>
                                <Navigation size={15} />
                                {watching[activeMapOrder.orderId] ? 'Stop real location' : 'Use real location'}
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <EmptyState icon={Route} title="No accepted route yet" body="Available offers move here after you accept them." />
                    )}
                  </section>

                  <section className="dp-panel">
                    <div className="dp-panel-head">
                      <div>
                        <small>Active stack</small>
                        <h2>Your active runs</h2>
                        <p>{activeRuns.length} accepted run{activeRuns.length === 1 ? '' : 's'} in motion</p>
                      </div>
                      <span className="dp-soft-pill">{activeRuns.length} active</span>
                    </div>

                    {activeRuns.length === 0 ? (
                      <EmptyState icon={Bike} title="No active runs" body="Accepted orders will stack here with the next status action." />
                    ) : (
                      <div className="dp-run-stack">
                        {visibleActiveRuns.map((order, index) => (
                          <article className={`dp-run-card ${order.orderId === activeMapOrder?.orderId ? 'is-focused' : ''}`} key={order.orderId}>
                            <div className="dp-run-rail">
                              <span>{index + 1}</span>
                              {index < visibleActiveRuns.length - 1 && <ArrowDown size={14} />}
                            </div>
                            <div className="dp-run-body">
                              <div className="dp-card-top">
                                <strong>{order.formattedId || `Order #${order.orderId}`}</strong>
                                <span className={`dp-badge ${getBadgeClass(order.status)}`}>{formatDeliveryStatus(order.status)}</span>
                              </div>
                              <h3><Store size={16} /> {order.restaurantName}</h3>
                              <p><ShieldCheck size={14} /> Customer: {order.customerName || 'Accepted customer'}</p>
                              <p><MapPin size={14} /> {order.customerAddress || 'Address synced after acceptance'}</p>
                              <div className="dp-run-meta">
                                <span><WalletCards size={14} /> &#8377;{formatCurrency(order.total)}</span>
                                <span>{order.payment || 'Payment synced'}</span>
                              </div>
                              <button className="dp-btn dp-btn-ghost" aria-label={`Chat with customer for ${order.formattedId || order.orderId}`} onClick={() => setActiveChatOrderId(order.orderId)}>
                                <MessageSquare size={15} />
                                Message customer
                              </button>
                              <RunTimeline order={order} actionLoading={actionLoading} onStatusUpdate={handleUpdateStatus} />
                            </div>
                          </article>
                        ))}
                        {visibleActiveCount < activeRuns.length && (
                          <button className="dp-btn dp-btn-ghost dp-load-more" onClick={() => setVisibleActiveCount(count => count + DELIVERY_LIST_PAGE_SIZE)}>
                            Load more active tasks
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                </div>

                <section className="dp-panel" id="offer-board">
                  <div className="dp-panel-head">
                    <div>
                      <small>Offer board</small>
                      <h2>Available runs</h2>
                      <p>{availableRuns.length} claimable offer{availableRuns.length === 1 ? '' : 's'} waiting for a rider</p>
                    </div>
                    <span className="dp-soft-pill">&#8377;{formatCurrency(openPayoutEstimate)} estimate</span>
                  </div>

                  {availableRuns.length === 0 ? (
                    <EmptyState title="No open offers" body="New customer orders will appear here." />
                  ) : (
                    <>
                      <div className="dp-offer-grid">
                        {visibleAvailableRuns.map(order => (
                          <article className="dp-offer-card" key={order.orderId}>
                            <div className="dp-card-top">
                              <strong>{order.formattedId || `Order #${order.orderId}`}</strong>
                              <span className="dp-badge offer">New offer</span>
                            </div>
                            <h3>{order.restaurantName}</h3>
                            <p><MapPin size={14} /> Customer details unlock after acceptance</p>
                            <p><Clock size={14} /> Ready to claim now</p>
                            <div className="dp-offer-foot">
                              <strong>&#8377;{PAYOUT_PER_RUN}</strong>
                              <button className="dp-btn dp-btn-primary" aria-label={`Accept run ${order.formattedId || order.orderId}`} disabled={actionLoading === order.orderId} onClick={() => handleClaimRun(order.orderId)}>
                                {actionLoading === order.orderId ? <Loader className="dp-spin" size={15} /> : <ClipboardCheck size={15} />}
                                Accept run
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                      {visibleAvailableCount < availableRuns.length && (
                        <button className="dp-btn dp-btn-ghost dp-load-more" onClick={() => setVisibleAvailableCount(count => count + DELIVERY_LIST_PAGE_SIZE)}>
                          Load more available runs
                        </button>
                      )}
                    </>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'earnings' && (
              <div className="dp-earnings-view">
                <section className="dp-earnings-hero">
                  <div>
                    <small>Payout overview</small>
                    <h2>&#8377;{formatCurrency(data.totalEarnings)}</h2>
                    <p>Total earnings across {data.completedCount ?? 0} completed deliver{(data.completedCount ?? 0) === 1 ? 'y' : 'ies'}.</p>
                  </div>
                  <div className="dp-hero-stats">
                    <div><span>Today</span><strong>&#8377;{formatCurrency(dailyEarningsEntries[0]?.[1])}</strong></div>
                    <div><span>Open potential</span><strong>&#8377;{formatCurrency(openPayoutEstimate)}</strong></div>
                  </div>
                </section>

                <section className="dp-earnings-grid">
                  <article className="dp-panel">
                    <div className="dp-panel-head compact">
                      <CalendarDays size={18} />
                      <div><small>Recent activity</small><h2>Daily payouts</h2></div>
                    </div>
                    {dailyEarningsEntries.length ? (
                      <div className="dp-payout-list">
                        {dailyEarningsEntries.map(([date, amount]) => <div key={date}><span>{date}</span><strong>&#8377;{formatCurrency(amount)}</strong></div>)}
                      </div>
                    ) : (
                      <EmptyState icon={CalendarDays} title="No daily payouts" />
                    )}
                  </article>

                  <article className="dp-panel">
                    <div className="dp-panel-head compact">
                      <WalletCards size={18} />
                      <div><small>Settlement view</small><h2>Weekly payouts</h2></div>
                    </div>
                    {weeklyEarningsEntries.length ? (
                      <div className="dp-payout-list">
                        {weeklyEarningsEntries.map(([week, amount]) => <div key={week}><span>{week}</span><strong>&#8377;{formatCurrency(amount)}</strong></div>)}
                      </div>
                    ) : (
                      <EmptyState icon={WalletCards} title="No weekly payouts" />
                    )}
                  </article>
                </section>

                <section className="dp-panel">
                  <div className="dp-history-head">
                    <div>
                      <small>Rider earnings</small>
                      <h2>Payout center</h2>
                    </div>
                    <label className="dp-search">
                      <Search size={16} />
                      <input placeholder="Search completed trips..." value={searchTerm} onChange={event => setSearchTerm(event.target.value)} />
                    </label>
                  </div>

                  {completedRuns.length === 0 ? (
                    <EmptyState icon={PackageCheck} title="No completed trips yet" body="Your completed delivery logs will show up here." />
                  ) : filteredCompletedRuns.length === 0 ? (
                    <EmptyState title="No matching trips" body="Try another trip ID, restaurant, or date." />
                  ) : (
                    <div className="dp-table-wrap">
                      <table className="dp-trip-table">
                        <thead>
                          <tr>
                            <th>Trip ID</th>
                            <th>Completed Date</th>
                            <th>Restaurant</th>
                            <th>Customer Area</th>
                            <th>Payout</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredCompletedRuns.map(order => (
                            <Fragment key={order.orderId}>
                              <tr>
                                <td>{order.formattedId}</td>
                                <td>{order.completedAt || 'N/A'}</td>
                                <td>{order.restaurantName}</td>
                                <td>{order.customerAddress}</td>
                                <td>&#8377;{formatCurrency(order.payoutBreakdown?.totalCommission ?? PAYOUT_PER_RUN)}</td>
                                <td>
                                  <button className="dp-link-btn" onClick={() => setExpandedOrders(prev => ({ ...prev, [order.orderId]: !prev[order.orderId] }))}>
                                    {expandedOrders[order.orderId] ? 'Hide breakdown' : 'View breakdown'}
                                  </button>
                                </td>
                              </tr>
                              {expandedOrders[order.orderId] && (
                                <tr className="dp-breakdown-row">
                                  <td colSpan="6">
                                    <div className="dp-breakdown-grid">
                                      <div><span>Base payout fare</span><strong>&#8377;{formatCurrency(order.payoutBreakdown?.baseFare ?? 30)}</strong></div>
                                      <div><span>Distance incentive</span><strong>&#8377;{formatCurrency(order.payoutBreakdown?.distanceIncentive ?? 10)}</strong></div>
                                      <div><span>Peak hours surge</span><strong>&#8377;{formatCurrency(order.payoutBreakdown?.surgeIncentive ?? 5)}</strong></div>
                                      <div><span>Total earnings</span><strong>&#8377;{formatCurrency(order.payoutBreakdown?.totalCommission ?? PAYOUT_PER_RUN)}</strong></div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}
          </section>
        </div>

        {activeChatOrderId && (
          <ChatWidget
            key={activeChatOrderId}
            type="order"
            targetId={activeChatOrderId}
            peerLabel="Customer"
            inFrame={true}
            userId={user?.userID || user?.userId}
            userName={user?.userName || user?.username}
            receiverId={activeRuns.find(order => order.orderId === activeChatOrderId)?.customerId || 0}
            initialOpen={true}
            onClose={() => setActiveChatOrderId(null)}
          />
        )}
    </main>
  );
};

export default DeliveryDashboard;
