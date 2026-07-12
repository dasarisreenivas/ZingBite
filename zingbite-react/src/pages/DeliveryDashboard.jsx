import React, { useState, useEffect, useContext, useMemo } from 'react';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { useModal } from '../context/ModalContext';
import {
  Activity,
  ArrowUpRight,
  ArrowDown,
  Bike,
  CalendarDays,
  CheckCircle2,
  Clock,
  CircleDollarSign,
  Navigation,
  Loader,
  AlertTriangle,
  MapPin,
  ClipboardCheck,
  LogOut,
  MessageSquare,
  ChevronRight,
  PackageCheck,
  Radio,
  Route,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  WalletCards
} from 'lucide-react';
import ChatWidget from '../components/ChatWidget';
import useSSE from '../hooks/useSSE';
import useLeaflet from '../hooks/useLeaflet';
import '../styles/delivery-dashboard.css';

const DELIVERY_LIST_PAGE_SIZE = 4;

const normalizeDeliveryStatus = (status) => String(status || '').trim().toUpperCase().replace(/[\s-]/g, '_');

const formatDeliveryStatus = (status) => normalizeDeliveryStatus(status)
  .split('_')
  .filter(Boolean)
  .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
  .join(' ');

const isFirstMileRouteVisible = (status) => (
  !['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'PENDING_PAYMENT'].includes(normalizeDeliveryStatus(status))
);

const isLastMileRouteVisible = (status) => (
  ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(normalizeDeliveryStatus(status))
);

const hasDrawableRoutePath = (points) => Array.isArray(points) && points.length > 2;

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
    const parts = source.split(',').map(part => toFiniteNumber(part));
    return parts.length >= 2 && isValidLatLng(parts[0], parts[1]) ? [parts[0], parts[1]] : null;
  }

  if (typeof source !== 'object') return null;

  const lat = toFiniteNumber(source.lat ?? source.latitude);
  const lng = toFiniteNumber(source.lng ?? source.lon ?? source.longitude);
  return isValidLatLng(lat, lng) ? [lat, lng] : null;
};

const getOrderLatLng = (order, latKeys, lngKeys) => {
  if (!order) return null;

  const latKeyList = Array.isArray(latKeys) ? latKeys : [latKeys];
  const lngKeyList = Array.isArray(lngKeys) ? lngKeys : [lngKeys];

  for (const latKey of latKeyList) {
    for (const lngKey of lngKeyList) {
      const lat = toFiniteNumber(order[latKey]);
      const lng = toFiniteNumber(order[lngKey]);
      if (isValidLatLng(lat, lng)) return [lat, lng];
    }
  }

  return null;
};

const getRouteLatLngs = (path) => (
  Array.isArray(path)
    ? path.map(node => getLatLngPair(node)).filter(Boolean)
    : []
);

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

const getOrderRouteAnchors = (order) => {
  const pathFM = getRouteLatLngs(order?.pathFM);
  const pathLM1 = getRouteLatLngs(order?.pathLM1);
  const firstMileEnd = pathFM.length > 0 ? pathFM[pathFM.length - 1] : null;
  const lastMileStart = pathLM1.length > 0 ? pathLM1[0] : null;
  const lastMileEnd = pathLM1.length > 0 ? pathLM1[pathLM1.length - 1] : null;
  const restaurant = getRestaurantCoords(order) || firstMileEnd || lastMileStart;
  const customer = getCustomerCoords(order) || lastMileEnd;
  const rider = getLatLngPair(order?.gpsCoordinates) || getRiderCoords(order) || (pathFM.length > 0 ? pathFM[0] : null) || restaurant || customer;

  return {
    pathFM,
    pathLM1,
    restaurant,
    customer,
    rider
  };
};

const hasDistinctLatLngs = (start, end) => (
  Boolean(start && end && (start[0] !== end[0] || start[1] !== end[1]))
);

const getStraightLinePath = (start, end) => (
  hasDistinctLatLngs(start, end) ? [start, end] : []
);

const getLastMileProgressPath = (order) => {
  const { pathLM1, restaurant, customer } = getOrderRouteAnchors(order);
  return pathLM1.length > 1 ? pathLM1 : getStraightLinePath(restaurant, customer);
};

const interpolatePolyline = (points, progressPercent) => {
  if (!points || points.length === 0) return null;
  if (points.length === 1) return points[0];
  
  const segments = [];
  let totalLength = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const dx = p2[0] - p1[0];
    const dy = p2[1] - p1[1];
    const len = Math.sqrt(dx * dx + dy * dy);
    segments.push({ from: p1, to: p2, length: len });
    totalLength += len;
  }
  
  if (totalLength === 0) return points[0];
  
  const targetDist = (progressPercent / 100) * totalLength;
  
  let accumulated = 0;
  for (const seg of segments) {
    if (accumulated + seg.length >= targetDist) {
      const segmentProgress = seg.length > 0 ? (targetDist - accumulated) / seg.length : 0;
      const lat = seg.from[0] + (seg.to[0] - seg.from[0]) * segmentProgress;
      const lng = seg.from[1] + (seg.to[1] - seg.from[1]) * segmentProgress;
      return [lat, lng];
    }
    accumulated += seg.length;
  }
  
  return points[points.length - 1];
};

const calculateProgressAlongPath = (points, lat, lng, fallbackProgress = 0) => {
  if (!points || points.length < 2 || !isValidLatLng(lat, lng)) {
    return Math.max(0, Math.min(100, fallbackProgress));
  }

  const segments = [];
  let totalLength = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i];
    const to = points[i + 1];
    const dLat = to[0] - from[0];
    const dLng = to[1] - from[1];
    const length = Math.sqrt(dLat * dLat + dLng * dLng);

    if (length > 0) {
      segments.push({ from, dLat, dLng, length, accumulated: totalLength });
      totalLength += length;
    }
  }

  if (totalLength === 0) {
    return Math.max(0, Math.min(100, fallbackProgress));
  }

  let nearest = {
    distanceSq: Infinity,
    distanceAlongPath: 0
  };

  for (const segment of segments) {
    const relativeLat = lat - segment.from[0];
    const relativeLng = lng - segment.from[1];
    const segmentLengthSq = segment.length * segment.length;
    const t = Math.max(0, Math.min(1, ((relativeLat * segment.dLat) + (relativeLng * segment.dLng)) / segmentLengthSq));
    const projectedLat = segment.from[0] + segment.dLat * t;
    const projectedLng = segment.from[1] + segment.dLng * t;
    const offRouteLat = lat - projectedLat;
    const offRouteLng = lng - projectedLng;
    const distanceSq = offRouteLat * offRouteLat + offRouteLng * offRouteLng;

    if (distanceSq < nearest.distanceSq) {
      nearest = {
        distanceSq,
        distanceAlongPath: segment.accumulated + segment.length * t
      };
    }
  }

  return Math.max(0, Math.min(100, (nearest.distanceAlongPath / totalLength) * 100));
};

const calculateOrderProgressFromCoords = (order, lat, lng, fallbackProgress = 0) => (
  calculateProgressAlongPath(getLastMileProgressPath(order), lat, lng, fallbackProgress)
);

const getProjectedOrderCoords = (order, progressPercent) => {
  const position = interpolatePolyline(getLastMileProgressPath(order), progressPercent);
  return position && isValidLatLng(position[0], position[1]) ? position : null;
};

const FallbackDeliveryMap = ({ order, currentLat, currentLng, isRealGPS }) => (
  <div className="fallback-route-map" role="img" aria-label="Delivery route preview">
    <div className="fallback-map-grid" />
    <div className="fallback-route-line" />
    <div className="fallback-route-pulse" />
    <div className="fallback-pin fallback-pin-kitchen">
      <span>K</span>
      <strong>{order?.restaurantName || 'Kitchen'}</strong>
    </div>
    <div className="fallback-pin fallback-pin-rider">
      <span>R</span>
      <strong>{isRealGPS ? 'Live rider' : 'Projected rider'}</strong>
    </div>
    <div className="fallback-pin fallback-pin-customer">
      <span>C</span>
      <strong>{order?.customerName || 'Customer'}</strong>
    </div>
    <div className="fallback-map-note">
      <strong>Route preview active</strong>
      <span>
        {isValidLatLng(currentLat, currentLng)
          ? `${currentLat.toFixed(5)}, ${currentLng.toFixed(5)}`
          : 'Coordinates unavailable'}
      </span>
    </div>
  </div>
);

const ActiveDeliveryMap = React.memo(({ order }) => {
  const { leafletLoaded, leafletError, L } = useLeaflet();
  const mapRef = React.useRef(null);
  const mapInstanceRef = React.useRef(null);
  const riderMarkerRef = React.useRef(null);
  const restaurantMarkerRef = React.useRef(null);
  const customerMarkerRef = React.useRef(null);
  const routePolylineRef = React.useRef(null);
  const polylineFMRef = React.useRef(null);
  const polylineLMRef = React.useRef(null);
  const hasFitBoundsRef = React.useRef(false);
  const [loadWaitExpired, setLoadWaitExpired] = React.useState(false);

  useEffect(() => {
    setLoadWaitExpired(false);
    if (leafletLoaded) return undefined;

    const timeoutId = setTimeout(() => setLoadWaitExpired(true), 3500);
    return () => clearTimeout(timeoutId);
  }, [leafletLoaded, order?.orderId]);

  // Initialize Map
  useEffect(() => {
    if (!leafletLoaded || !mapRef.current) return;
    if (mapInstanceRef.current) return;

    if (!L) return;

    const map = L.map(mapRef.current, {
      zoomControl: true,
      scrollWheelZoom: true
    }).setView([0, 0], 2);
    mapInstanceRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    setTimeout(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    }, 200);

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        riderMarkerRef.current = null;
        restaurantMarkerRef.current = null;
        customerMarkerRef.current = null;
        routePolylineRef.current = null;
        polylineFMRef.current = null;
        polylineLMRef.current = null;
        hasFitBoundsRef.current = false;
      }
    };
  }, [leafletLoaded, order?.orderId, L]);

  useEffect(() => {
    hasFitBoundsRef.current = false;
  }, [order?.orderId]);

  // Resolve current coordinates from order data first, then from route geometry.
  const routeAnchors = useMemo(() => getOrderRouteAnchors(order), [order]);
  const {
    pathFM: routePathFM,
    pathLM1: routePathLM1,
    restaurant: restaurantCoords,
    customer: customerCoords,
    rider: riderBaseCoords
  } = routeAnchors;

  let currentCoords = riderBaseCoords;
  let isRealGPS = false;

  const gpsCoords = getLatLngPair(order?.gpsCoordinates);
  if (gpsCoords) {
    currentCoords = gpsCoords;
    isRealGPS = true;
  }

  if (!isRealGPS && order) {
    const progress = order.gpsProgress || 0;
    const status = normalizeDeliveryStatus(order.status);
    const pathPoints = ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(status)
      ? (routePathLM1.length > 1 ? routePathLM1 : getStraightLinePath(restaurantCoords, customerCoords))
      : (routePathFM.length > 1 ? routePathFM : getStraightLinePath(riderBaseCoords, restaurantCoords));

    if (pathPoints.length > 1) {
      const pos = interpolatePolyline(pathPoints, progress);
      if (pos) {
        currentCoords = pos;
      }
    }
  }

  const currentLat = currentCoords?.[0] ?? null;
  const currentLng = currentCoords?.[1] ?? null;

  // Handle Markers & Path rendering dynamically
  useEffect(() => {
    if (!leafletLoaded || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    if (!L) return;

    // 1. Setup Icons
    const restaurantIcon = L.divIcon({
      html: '<div class="delivery-map-pin kitchen">K</div>',
      className: 'custom-map-marker-restaurant',
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });

    const customerIcon = L.divIcon({
      html: '<div class="delivery-map-pin customer">C</div>',
      className: 'custom-map-marker-customer',
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });

    const riderIcon = L.divIcon({
      html: '<div class="delivery-map-pin rider">R</div>',
      className: 'custom-map-marker-rider',
      iconSize: [34, 34],
      iconAnchor: [17, 17]
    });

    const syncMarker = (markerRef, coords, icon, popupHtml) => {
      if (!coords) {
        if (markerRef.current) {
          markerRef.current.remove();
          markerRef.current = null;
        }
        return;
      }

      if (!markerRef.current) {
        markerRef.current = L.marker(coords, { icon }).addTo(map).bindPopup(popupHtml);
      } else {
        markerRef.current.setLatLng(coords);
      }
    };

    // 2. Keep pins on real order coordinates or route-derived endpoints only.
    syncMarker(restaurantMarkerRef, restaurantCoords, restaurantIcon, '<b>ZingBite Kitchen</b>');
    syncMarker(customerMarkerRef, customerCoords, customerIcon, '<b>Customer Address</b>');
    syncMarker(
      riderMarkerRef,
      isValidLatLng(currentLat, currentLng) ? [currentLat, currentLng] : null,
      riderIcon,
      '<b>Rider (You)</b>'
    );

    // 4. Remove previous polylines
    if (routePolylineRef.current) {
      routePolylineRef.current.remove();
      routePolylineRef.current = null;
    }
    if (polylineFMRef.current) {
      polylineFMRef.current.remove();
      polylineFMRef.current = null;
    }
    if (polylineLMRef.current) {
      polylineLMRef.current.remove();
      polylineLMRef.current = null;
    }

    // 5. Draw only the active road-geometry leg. Do not synthesize straight fallback lines.
    const latlngsFM = isFirstMileRouteVisible(order?.status) ? routePathFM : [];
    const latlngsLM = isLastMileRouteVisible(order?.status) ? routePathLM1 : [];
    if (hasDrawableRoutePath(latlngsFM)) {
      polylineFMRef.current = L.polyline(latlngsFM, { color: '#06b6d4', weight: 4, opacity: 0.8 }).addTo(map);
    }
    if (hasDrawableRoutePath(latlngsLM)) {
      polylineLMRef.current = L.polyline(latlngsLM, { color: '#8b5cf6', weight: 4, opacity: 0.8, dashArray: '6, 6' }).addTo(map);
    }

    // 6. Fit map bounds once per order. After that, keep rider zoom/pan untouched.
    if (!hasFitBoundsRef.current) {
      const boundPoints = [
        isValidLatLng(currentLat, currentLng) ? [currentLat, currentLng] : null,
        restaurantCoords,
        customerCoords,
        ...latlngsFM,
        ...latlngsLM
      ].filter(Boolean);

      if (boundPoints.length > 1) {
        map.fitBounds(L.latLngBounds(boundPoints), { padding: [40, 40] });
        hasFitBoundsRef.current = true;
      } else if (boundPoints.length === 1) {
        map.setView(boundPoints[0], 15);
        hasFitBoundsRef.current = true;
      }
    }

  }, [leafletLoaded, routePathFM, routePathLM1, currentLat, currentLng, restaurantCoords, customerCoords, order?.orderId, order?.gpsCoordinates, order?.status, order?.gpsProgress, L]);

  const mapWrapperStyle = useMemo(() => ({
    height: 'clamp(360px, 52vh, 560px)',
    minHeight: '360px',
    position: 'relative',
    borderRadius: '22px',
    overflow: 'hidden',
    border: '1px solid var(--border-medium)'
  }), []);
  const showFallbackMap = Boolean(leafletError || (!leafletLoaded && loadWaitExpired));

  return (
    <div className="map-wrapper" style={mapWrapperStyle}>
      <div className="map-overlay-text">
        <span className="map-overlay-pulse" />
        {isRealGPS ? 'LIVE GPS MAP' : 'PROJECTED ROUTE MAP'}
      </div>
      
      {leafletLoaded && (
        <div 
          ref={mapRef} 
          style={{ 
            width: '100%', 
            height: '100%', 
            zIndex: 1
          }} 
        />
      )}

      {!leafletLoaded && showFallbackMap && (
        <FallbackDeliveryMap
          order={order}
          currentLat={currentLat}
          currentLng={currentLng}
          isRealGPS={isRealGPS}
        />
      )}

      {!leafletLoaded && !showFallbackMap && (
        <div className="delivery-map-loading">
          <Loader size={22} className="spin" />
          <span>
            Loading interactive map...
          </span>
        </div>
      )}
    </div>
  );
});

const DeliveryDashboard = () => {
  const { user, logout, loading: authLoading, updateUser } = useContext(AuthContext);
  const navigate = useNavigate();
  const { showAlert } = useModal();
  const [data, setData] = useState({ available: [], active: [], completed: [], totalEarnings: 0, completedCount: 0 });
  const [riderStatus, setRiderStatus] = useState(user?.riderStatus || 'Inactive');
  const [toggleLoading, setToggleLoading] = useState(false);

  useEffect(() => {
    if (user?.riderStatus) {
      setRiderStatus(user.riderStatus);
    }
  }, [user]);

  const handleToggleAvailability = async () => {
    try {
      setToggleLoading(true);
      const res = await axios.post('/api/delivery', { action: 'toggleAvailability' });
      if (res.data && res.data.success) {
        const newStatus = res.data.riderStatus;
        setRiderStatus(newStatus);
        updateUser({ ...user, riderStatus: newStatus });
        showAlert(`Status updated to ${newStatus}`, "success", "Availability Updated");
      }
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to toggle availability', "error", "Update Failed");
    } finally {
      setToggleLoading(false);
    }
  };

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [simulators, setSimulators] = useState({});
  const [watchers, setWatchers] = useState({});
  const [activeChatOrderId, setActiveChatOrderId] = useState(null);
  const [visibleAvailableCount, setVisibleAvailableCount] = useState(DELIVERY_LIST_PAGE_SIZE);
  const [visibleActiveCount, setVisibleActiveCount] = useState(DELIVERY_LIST_PAGE_SIZE);
  const [activeTab, setActiveTab] = useState('tasks');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedOrders, setExpandedOrders] = useState({});

  const handleUpdateGPS = async (orderId, progress, latitude = null, longitude = null) => {
    try {
      const safeProgress = Math.max(0, Math.min(100, Number(progress) || 0));
      const updateLat = toFiniteNumber(latitude);
      const updateLng = toFiniteNumber(longitude);
      const hasCoordinates = isValidLatLng(updateLat, updateLng);
      const payload = {
        action: 'updateGPS',
        orderId,
        progress: safeProgress
      };
      if (hasCoordinates) {
        payload.latitude = updateLat;
        payload.longitude = updateLng;
      }
      const res = await axios.post('/api/delivery', payload);
      const responseData = res.data || {};
      setData(prev => ({
        ...prev,
        active: (prev.active || []).map(a => a.orderId === orderId ? { 
          ...a, 
          gpsProgress: safeProgress,
          gpsCoordinates: hasCoordinates ? `${updateLat.toFixed(5)},${updateLng.toFixed(5)}` : a.gpsCoordinates,
          restaurantLat: toFiniteNumber(responseData.restaurantLat) ?? a.restaurantLat,
          restaurantLon: toFiniteNumber(responseData.restaurantLon) ?? a.restaurantLon,
          customerLat: toFiniteNumber(responseData.customerLat) ?? a.customerLat,
          customerLon: toFiniteNumber(responseData.customerLon) ?? a.customerLon,
          riderLat: toFiniteNumber(responseData.riderLat) ?? a.riderLat,
          riderLon: toFiniteNumber(responseData.riderLon) ?? a.riderLon,
          pathFM: responseData.pathFM || a.pathFM,
          pathLM1: responseData.pathLM1 || a.pathLM1
        } : a)
      }));
    } catch (err) {
      console.error("Failed to update GPS progress:", err);
    }
  };

  const handleProgressChange = (order, progress) => {
    if (!order?.orderId) return;
    const projectedCoords = getProjectedOrderCoords(order, progress);
    handleUpdateGPS(
      order.orderId,
      progress,
      projectedCoords?.[0] ?? null,
      projectedCoords?.[1] ?? null
    );
  };

  const toggleAutoSimulate = (order, currentProgress = 0) => {
    const orderId = order?.orderId;
    if (!orderId) return;

    if (simulators[orderId]) {
      clearInterval(simulators[orderId]);
      setSimulators(prev => {
        const copy = { ...prev };
        delete copy[orderId];
        return copy;
      });
    } else {
      let prog = currentProgress >= 100 ? 0 : currentProgress;
      const intervalId = setInterval(async () => {
        prog = Math.min(100, prog + 5);
        const projectedCoords = getProjectedOrderCoords(order, prog);
        await handleUpdateGPS(
          orderId,
          prog,
          projectedCoords?.[0] ?? null,
          projectedCoords?.[1] ?? null
        );
        if (prog >= 100) {
          clearInterval(intervalId);
          setSimulators(prev => {
            const copy = { ...prev };
            delete copy[orderId];
            return copy;
          });
        }
      }, 1200);

      setSimulators(prev => ({
        ...prev,
        [orderId]: intervalId
      }));
    }
  };

  const toggleWatchLocation = (order) => {
    const orderId = order?.orderId;
    if (!orderId) return;

    if (watchers[orderId]) {
      navigator.geolocation.clearWatch(watchers[orderId]);
      setWatchers(prev => {
        const copy = { ...prev };
        delete copy[orderId];
        return copy;
      });
    } else {
      if (!navigator.geolocation) {
        showAlert("Geolocation is not supported by your browser or is blocked in insecure contexts.", "error", "Geolocation Blocked/Unsupported");
        return;
      }
      
      // Geolocation API requires a secure context (HTTPS) or localhost
      if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
        showAlert("Real-time device Geolocation API is restricted by modern browsers to Secure Contexts (HTTPS) or localhost.\n\nSince you are accessing via HTTP/IP, please use the 'Auto-Simulation' or manual range slider instead, or run the app on localhost/HTTPS.", "error", "Browser Security Block");
        return;
      }

      if (simulators[orderId]) {
        toggleAutoSimulate(order);
      }
      
      const watchId = navigator.geolocation.watchPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          const progress = calculateOrderProgressFromCoords(order, latitude, longitude, order.gpsProgress || 0);
          handleUpdateGPS(orderId, progress, latitude, longitude);
        },
        (error) => {
          console.error("Geolocation watch error:", error);
          if (error.code === error.PERMISSION_DENIED) {
            showAlert("Please allow location access in your browser settings to track live rider coordinates, or use the 'Auto-Simulation' / manual range slider instead.", "error", "Geolocation Permission Denied");
          } else {
            showAlert("Error retrieving geolocation: " + error.message, "error", "Geolocation Error");
          }
          // Stop watching
          setWatchers(prev => {
            const copy = { ...prev };
            delete copy[orderId];
            return copy;
          });
        },
        { enableHighAccuracy: true, maximumAge: 1000 }
      );
      
      setWatchers(prev => ({
        ...prev,
        [orderId]: watchId
      }));
    }
  };

  useEffect(() => {
    return () => {
      Object.values(simulators).forEach(id => clearInterval(id));
      Object.values(watchers).forEach(id => navigator.geolocation.clearWatch(id));
    };
  }, [simulators, watchers]);

  const fetchDeliveryData = async (isBackground = false) => {
    try {
      const res = await axios.get('/api/delivery');
      setData(res.data);
      if (res.data && res.data.riderStatus) {
        setRiderStatus(res.data.riderStatus);
        updateUser({ ...user, riderStatus: res.data.riderStatus });
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/login?redirect=/delivery');
      return;
    }
    if (user.role !== 'delivery_partner') {
      setLoading(false);
      return;
    }
    fetchDeliveryData(false);
  }, [user, authLoading]);

  const ssePath = window.location.pathname.startsWith('/zingbite') ? '/zingbite/api/stream?topic=rider_orders' : '/api/stream?topic=rider_orders';
  useSSE(user ? ssePath : null, (event) => {
    try {
      const payload = JSON.parse(event.data);
      console.log("[ZingBite SSE] Received real-time rider dashboard update:", payload);
      
      if (payload && (payload.event === 'new_order' || payload.event === 'new_request')) {
        // Play notification sound on new order
        try {
          const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-84.wav');
          audio.volume = 0.5;
          audio.play();
        } catch {
          // Optional notification audio can be blocked by browser autoplay rules.
        }
        fetchDeliveryData(true);
      } else if (payload && payload.orderId) {
        if (payload.event === 'rider_accepted') {
          if (user && payload.riderId === user.userID) {
            fetchDeliveryData(true); // Full reload to initialize maps/VRP paths for the current rider
          } else {
            // Remove from available orders
            setData(prev => ({
              ...prev,
              available: prev.available.filter(o => o.orderId !== payload.orderId)
            }));
          }
        } else {
          // Play subtle sound on update
          try {
            const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2019/2019-84.wav');
            audio.volume = 0.4;
            audio.play();
          } catch {
            // Optional notification audio can be blocked by browser autoplay rules.
          }

          // Update status in active and available list
          setData(prev => ({
            ...prev,
            active: prev.active.map(o => o.orderId === payload.orderId ? { ...o, status: payload.status } : o),
            available: prev.available.map(o => o.orderId === payload.orderId ? { ...o, status: payload.status } : o)
          }));
        }
      }
    } catch (err) {
      console.error("[ZingBite SSE] Error on message:", err);
    }
  }, { enabled: !!user });

  const handleClaimRun = async (orderId) => {
    try {
      setActionLoading(orderId);
      await axios.post('/api/delivery', { action: 'acceptOrder', orderId }, { timeout: 15000 });
      showAlert("Delivery run claimed successfully! It is now in your active runs feed.", "success", "Claim Run Success");
      await fetchDeliveryData();
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to claim delivery run. Please try again.', "error", "Claim Run Failed");
    } finally {
      setActionLoading(null);
    }
  };

  const handleUpdateStatus = async (orderId, nextStatus) => {
    try {
      setActionLoading(orderId);
      await axios.post('/api/delivery', { orderId, status: nextStatus }, { timeout: 15000 });
      await fetchDeliveryData();
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Request failed';
      showAlert('Failed to update status: ' + msg, "error", "Status Update Failed");
    } finally {
      setActionLoading(null);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login?redirect=/delivery');
  };

  const availableRuns = data?.available || [];
  const activeRuns = data?.active || [];
  const completedRuns = data?.completed || [];
  const visibleAvailableRuns = useMemo(() => availableRuns.slice(0, visibleAvailableCount), [availableRuns, visibleAvailableCount]);
  const visibleActiveRuns = useMemo(() => activeRuns.slice(0, visibleActiveCount), [activeRuns, visibleActiveCount]);
  const activeRouteQueue = useMemo(
    () => activeRuns.filter((order) => !['DELIVERED', 'CANCELLED', 'PENDING_PAYMENT'].includes(normalizeDeliveryStatus(order.status))),
    [activeRuns]
  );
  const activeMapOrder = useMemo(() => {
    const routeInProgress = activeRouteQueue.find((order) => ['PICKED_UP', 'OUT_FOR_DELIVERY'].includes(normalizeDeliveryStatus(order.status)));
    return routeInProgress || activeRouteQueue[0] || null;
  }, [activeRouteQueue]);
  const activeMapOrderId = activeMapOrder?.orderId;
  const formatCurrency = (amount) => Number(amount ?? 0).toFixed(2);
  const getBadgeClass = (status) => normalizeDeliveryStatus(status).toLowerCase().replace(/_/g, '-');
  const activeMapStatus = normalizeDeliveryStatus(activeMapOrder?.status);
  const routeProgress = Number(activeMapOrder?.gpsProgress || 0);
  const openPayoutEstimate = availableRuns.length * 45;
  const activeCollectTotal = activeRuns.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const dailyEarningsEntries = Object.entries(data.dailyEarnings || {});
  const weeklyEarningsEntries = Object.entries(data.weeklyEarnings || {});
  const filteredCompletedRuns = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return completedRuns;
    return completedRuns.filter((order) => {
      const idMatch = order.formattedId?.toLowerCase().includes(query) || String(order.orderId).includes(query);
      const restaurantMatch = order.restaurantName?.toLowerCase().includes(query);
      const dateMatch = order.completedAt?.toLowerCase().includes(query);
      return idMatch || restaurantMatch || dateMatch;
    });
  }, [completedRuns, searchTerm]);
  const hasMoreAvailableRuns = visibleAvailableCount < availableRuns.length;
  const hasMoreActiveRuns = visibleActiveCount < activeRuns.length;
  const riderDisplayName = user?.userName || user?.username || 'Delivery Rider';
  const riderFirstName = riderDisplayName.trim().split(/\s+/)[0] || 'Rider';
  const nextActionTitle = activeMapOrder
    ? 'Continue active delivery'
    : availableRuns.length > 0
      ? 'Claim a delivery run'
      : 'Stand by for offers';
  const nextActionCopy = activeMapOrder
    ? `${activeMapOrder.formattedId || `Order #${activeMapOrder.orderId}`} is moving from pickup to ${activeMapOrder.customerName || 'the customer'}.`
    : availableRuns.length > 0
      ? `${availableRuns.length} run${availableRuns.length === 1 ? '' : 's'} waiting on the offer board.`
      : riderStatus === 'Active'
        ? 'You are online. New customer orders will appear here.'
        : 'Go active when you are ready to receive delivery offers.';
  const nextActionHref = activeMapOrder ? '#active-route' : availableRuns.length > 0 ? '#offer-board' : '#availability-control';
  const nextActionLabel = activeMapOrder ? 'Open live route' : availableRuns.length > 0 ? 'Review offers' : 'Check availability';

  const renderRiderStepper = (o) => {
    const getStatusStep = (status) => {
      switch (normalizeDeliveryStatus(status)) {
        case 'PLACED': return 0;
        case 'ACCEPTED': return 0;
        case 'PREPARING': return 1;
        case 'WAITING_TO_DISPATCH': return 2;
        case 'READY_FOR_PICKUP': return 2;
        case 'PICKED_UP': return 3;
        case 'OUT_FOR_DELIVERY': return 4;
        case 'DELIVERED': return 5;
        default: return 0;
      }
    };

    const currentStep = getStatusStep(o.status);

    const steps = [
      { key: 0, label: 'Accepted', detail: 'Run is claimed' },
      { key: 1, label: 'Kitchen Prep', detail: 'Restaurant is preparing' },
      { key: 2, label: 'Pickup Ready', detail: 'Collect from restaurant', targetStatus: 'PICKED_UP', actionLabel: 'Pick Up' },
      { key: 3, label: 'Picked Up', detail: 'Food is with rider', targetStatus: 'OUT_FOR_DELIVERY', actionLabel: 'Start Route' },
      { key: 4, label: 'On The Way', detail: 'Deliver to customer', targetStatus: 'DELIVERED', actionLabel: 'Deliver' },
      { key: 5, label: 'Completed', detail: 'Run closed' }
    ];

    const statusNotes = [
      'Waiting for the kitchen to begin.',
      'Kitchen is preparing this order.',
      'Pickup is ready when the package is collected.',
      'Start the customer route after pickup.',
      'Use the live route board, then mark delivered.',
      'Delivery completed.'
    ];

    return (
      <div className="run-timeline" aria-label={`Delivery progress for order ${o.formattedId || o.orderId}`}>
        <div className="run-timeline-list">
          {steps.map((step, idx) => {
            const isCompleted = currentStep > idx;
            const isActive = currentStep === idx;
            const isPending = currentStep < idx;
            const isActionable = step.actionLabel && currentStep === idx;

            let nodeClass = 'run-timeline-step';
            if (isCompleted) nodeClass += ' completed';
            if (isActive) nodeClass += ' active';
            if (isPending) nodeClass += ' pending';
            if (isActionable) nodeClass += ' actionable';

            return (
              <React.Fragment key={step.key}>
                <div className={nodeClass}>
                  <div className="run-timeline-dot">
                    {isCompleted ? <CheckCircle2 size={14} /> : idx + 1}
                  </div>
                  <div className="run-timeline-copy">
                    <span>{step.label}</span>
                    <small>{step.detail}</small>
                  </div>
                  {isActionable ? (
                    <button
                      disabled={actionLoading === o.orderId}
                      onClick={() => handleUpdateStatus(o.orderId, step.targetStatus)}
                      className="timeline-action-btn"
                      title={step.actionLabel}
                    >
                      {actionLoading === o.orderId ? (
                        <Loader className="spin" size={14} />
                      ) : (
                        <CheckCircle2 size={14} />
                      )}
                      <span>{step.actionLabel}</span>
                    </button>
                  ) : null}
                </div>
                {idx < steps.length - 1 && (
                  <div className={`timeline-arrow ${currentStep > idx ? 'completed' : ''}`}>
                    <ArrowDown size={14} />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
        <p className={`run-status-note step-${currentStep}`}>{statusNotes[currentStep]}</p>
      </div>
    );
  };

  if (authLoading || loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flex: 1, minHeight: '400px' }}>
        <Loader size={36} style={{ animation: 'spin 1s linear infinite', color: 'var(--brand-red)' }} />
      </div>
    );
  }

  if (user && user.role !== 'delivery_partner') {
    return (
      <div style={{ maxWidth: '600px', margin: '80px auto', textAlign: 'center', padding: '32px', background: '#fff', border: '1px solid var(--border-medium)', borderRadius: '12px', boxShadow: 'var(--shadow-md)' }} className="fade-in">
        <AlertTriangle size={48} style={{ color: 'var(--brand-red)', marginBottom: '16px', margin: '0 auto 16px' }} />
        <h3 style={{ fontSize: '1.4rem', fontWeight: 800 }}>Access Restricted</h3>
        <p style={{ color: 'var(--text-secondary)', marginTop: '8px', marginBottom: '24px' }}>
          You do not have permission to access the Delivery Partner Portal. You are currently logged in as a <strong>{user.role}</strong>.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
          <button 
            onClick={() => navigate('/login?redirect=/delivery')} 
            className="action-btn claim" 
            style={{ width: 'auto', marginTop: 0, padding: '10px 20px', borderRadius: '4px' }}
          >
            Switch Account
          </button>
          <button 
            onClick={handleLogout} 
            className="portal-logout-btn"
          >
            Logout
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        .delivery-container {
          max-width: 1200px;
          margin: 32px auto;
          padding: 0 20px;
        }
        .dashboard-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 24px;
        }
        .stats-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
          gap: 20px;
          margin-bottom: 32px;
        }
        .stat-card {
          background: #fff;
          border: 1px solid var(--border-medium);
          border-radius: var(--radius-md);
          padding: 24px;
          display: flex;
          align-items: center;
          gap: 16px;
          box-shadow: var(--shadow-sm);
        }
        .stat-icon {
          width: 48px;
          height: 48px;
          border-radius: var(--radius-sm);
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .stat-icon.blue { background: rgba(54,162,235,0.08); color: #36a2eb; }
        .stat-icon.green { background: rgba(75,192,192,0.08); color: #4bc0c0; }
        .stat-icon.red { background: rgba(247,55,79,0.08); color: var(--brand-red); }
        .stat-number { font-size: 1.8rem; font-weight: 800; line-height: 1.1; margin-top: 4px; }
        .section-title { font-size: 1.3rem; font-weight: 700; margin-bottom: 16px; margin-top: 32px; }
        .orders-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 20px;
          margin-bottom: 32px;
        }
        .delivery-card {
          background: #fff;
          border: 1px solid var(--border-medium);
          border-radius: var(--radius-md);
          padding: 20px;
          box-shadow: var(--shadow-sm);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          position: relative;
        }
        .delivery-card-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 12px;
        }
        .badge {
          padding: 4px 8px;
          border-radius: 4px;
          font-size: 0.72rem;
          font-weight: 700;
          text-transform: uppercase;
        }
        .badge.placed { background: rgba(54,162,235,0.08); color: #36a2eb; }
        .badge.accepted { background: rgba(54,162,235,0.08); color: #36a2eb; }
        .badge.preparing { background: rgba(255,159,64,0.08); color: #ff9f40; }
        .badge.waiting-to-dispatch { background: rgba(255,206,86,0.08); color: #e09f00; }
        .badge.out-for-delivery { background: rgba(153,102,255,0.08); color: #9966ff; }
        .badge.delivered { background: rgba(75,192,192,0.08); color: #4bc0c0; }
        .action-btn {
          width: 100%;
          padding: 12px;
          border: none;
          border-radius: var(--radius-sm);
          font-weight: 700;
          cursor: pointer;
          transition: background 0.2s;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin-top: 16px;
        }
        .action-btn.claim { background: var(--brand-red); color: #fff; }
        .action-btn.claim:hover { background: var(--brand-red-hover); }
        .action-btn.start { background: #ff9f40; color: #fff; }
        .action-btn.start:hover { background: #e08b30; }
        .action-btn.out { background: #9966ff; color: #fff; }
        .action-btn.out:hover { background: #804ce6; }
        .action-btn.deliver { background: #4bc0c0; color: #fff; }
        .action-btn.deliver:hover { background: #38b0b0; }
        .empty-state {
          text-align: center;
          padding: 40px;
          border: 1px dashed var(--border-medium);
          border-radius: var(--radius-md);
          color: var(--text-muted);
          background: #fff;
        }
        .loc-box {
          background: var(--bg-surface);
          padding: 10px 14px;
          border-radius: var(--radius-sm);
          margin-top: 12px;
          font-size: 0.82rem;
          color: var(--text-secondary);
        }
        .portal-logout-btn {
          display: flex;
          align-items: center;
          gap: 6px;
          background: none;
          border: 1px solid var(--border-medium);
          color: var(--text-secondary);
          font-weight: 700;
          padding: 8px 16px;
          border-radius: 20px;
          cursor: pointer;
          transition: all 0.25s ease;
        }
        .portal-logout-btn:hover {
          border-color: var(--danger);
          color: var(--danger);
          background: rgba(226, 55, 68, 0.04);
        }
        @media (max-width: 600px) {
          .dashboard-header {
            flex-direction: column;
            align-items: flex-start;
            gap: 12px;
          }
          .dashboard-header span {
            align-self: flex-start;
          }
        }
        
        .premium-stepper-container {
          width: 100%;
          padding: 16px 8px 0;
          margin-top: 16px;
          border-top: 1px dashed var(--border-medium);
        }
        .premium-stepper {
          display: flex;
          align-items: center;
          justify-content: space-between;
          position: relative;
          width: 100%;
        }
        .stepper-line {
          flex: 1;
          height: 3px;
          background: var(--border-medium);
          margin: 0 -8px;
          transform: translateY(-12px);
          transition: background-color 0.3s ease;
        }
        .stepper-line.active {
          background: var(--success);
        }
        .stepper-node {
          display: flex;
          flex-direction: column;
          align-items: center;
          position: relative;
          z-index: 5;
          min-width: 60px;
        }
        .stepper-circle {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          background: white;
          border: 2px solid var(--border-medium);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.78rem;
          font-weight: 700;
          color: var(--text-muted);
          transition: all 0.3s ease;
        }
        .stepper-node.completed .stepper-circle {
          background: var(--success);
          border-color: var(--success);
          color: white;
        }
        .stepper-node.active .stepper-circle {
          background: white;
          border-color: var(--brand-red);
          color: var(--brand-red);
          box-shadow: 0 0 0 3px rgba(247, 55, 79, 0.15);
          animation: nodePulse 1.5s infinite;
        }
        .stepper-node.pending .stepper-circle {
          background: var(--bg-surface);
          border-color: var(--border-medium);
          color: var(--text-muted);
        }
        .stepper-btn-node {
          display: flex;
          align-items: center;
          gap: 6px;
          background: linear-gradient(135deg, #4bc0c0 0%, #68d8d8 100%);
          color: white;
          border: none;
          padding: 8px 12px;
          border-radius: 20px;
          font-weight: 700;
          font-size: 0.8rem;
          cursor: pointer;
          transform: translateY(-12px);
          box-shadow: 0 4px 10px rgba(75, 192, 192, 0.3);
          transition: all 0.2s ease;
          animation: actionPulseRider 2s infinite;
        }
        .stepper-btn-node:hover {
          transform: translateY(-14px) scale(1.05);
        }
        .stepper-btn-node:disabled {
          background: var(--border-medium);
          box-shadow: none;
          cursor: not-allowed;
        }
        .stepper-btn-label {
          white-space: nowrap;
        }
        .stepper-label {
          font-size: 0.72rem;
          font-weight: 700;
          color: var(--text-muted);
          margin-top: 6px;
          white-space: nowrap;
          text-align: center;
        }
        .stepper-node.completed .stepper-label,
        .stepper-node.active .stepper-label {
          color: var(--text-primary);
        }
        .stepper-node.actionable .stepper-label {
          margin-top: -6px;
          color: var(--text-primary);
        }
        .spin {
          animation: spin 1s linear infinite;
        }
        @keyframes nodePulse {
          0% { box-shadow: 0 0 0 0px rgba(247, 55, 79, 0.3); }
          70% { box-shadow: 0 0 0 6px rgba(247, 55, 79, 0); }
          100% { box-shadow: 0 0 0 0px rgba(247, 55, 79, 0); }
        }
        @keyframes actionPulseRider {
          0% { transform: translateY(-12px) scale(1); }
          50% { transform: translateY(-12px) scale(1.03); box-shadow: 0 6px 14px rgba(75, 192, 192, 0.4); }
          100% { transform: translateY(-12px) scale(1); }
        }
        @keyframes routePreviewPulse {
          0% { box-shadow: 0 0 0 0 rgba(22, 163, 74, 0.36), 0 12px 28px rgba(22, 163, 74, 0.3); }
          70% { box-shadow: 0 0 0 14px rgba(22, 163, 74, 0), 0 12px 28px rgba(22, 163, 74, 0.3); }
          100% { box-shadow: 0 0 0 0 rgba(22, 163, 74, 0), 0 12px 28px rgba(22, 163, 74, 0.3); }
        }

        .badge.waiting-to-dispatch,
        .badge.ready-for-pickup {
          background: rgba(255, 206, 86, 0.12);
          color: #b7791f;
        }
        .badge.picked-up {
          background: rgba(6, 182, 212, 0.1);
          color: #0e7490;
        }

        .section-kicker {
          display: block;
          color: var(--brand-red);
          font-size: 0.72rem;
          font-weight: 800;
          letter-spacing: 0;
          text-transform: uppercase;
          margin-bottom: 4px;
        }
        .section-title.compact {
          margin: 0;
        }
        .active-route-board {
          background: #fff;
          border: 1px solid var(--border-medium);
          border-radius: 8px;
          box-shadow: var(--shadow-sm);
          padding: 18px;
          margin: 30px 0;
        }
        .route-board-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          margin-bottom: 14px;
        }
        .route-board-summary {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
          margin-bottom: 10px;
        }
        .route-board-summary > div {
          background: #f8fafc;
          border: 1px solid var(--border-light);
          border-radius: 8px;
          padding: 10px 12px;
          min-width: 0;
        }
        .route-board-summary span {
          display: block;
          color: var(--text-muted);
          font-size: 0.72rem;
          font-weight: 700;
          margin-bottom: 4px;
        }
        .route-board-summary strong {
          display: block;
          color: var(--text-primary);
          font-size: 0.9rem;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .active-route-board .map-wrapper {
          min-height: 360px;
        }
        .map-wrapper .leaflet-container {
          height: 100%;
          width: 100%;
        }
        .fallback-route-map {
          background:
            linear-gradient(90deg, rgba(148, 163, 184, 0.16) 1px, transparent 1px),
            linear-gradient(0deg, rgba(148, 163, 184, 0.16) 1px, transparent 1px),
            radial-gradient(circle at 20% 25%, rgba(239, 68, 68, 0.14), transparent 26%),
            radial-gradient(circle at 80% 75%, rgba(14, 165, 233, 0.18), transparent 28%),
            #eef2f7;
          background-size: 34px 34px, 34px 34px, 100% 100%, 100% 100%, 100% 100%;
          height: 100%;
          inset: 0;
          min-height: 320px;
          overflow: hidden;
          position: absolute;
          width: 100%;
          z-index: 4;
        }
        .fallback-map-grid {
          background:
            linear-gradient(35deg, transparent 0 44%, rgba(100, 116, 139, 0.26) 45% 47%, transparent 48% 100%),
            linear-gradient(145deg, transparent 0 46%, rgba(100, 116, 139, 0.18) 47% 49%, transparent 50% 100%);
          inset: 0;
          position: absolute;
        }
        .fallback-route-line {
          background: linear-gradient(90deg, #ef4444, #8b5cf6, #0ea5e9);
          border-radius: 999px;
          box-shadow: 0 0 0 5px rgba(255, 255, 255, 0.56), 0 12px 28px rgba(15, 23, 42, 0.22);
          height: 8px;
          left: 16%;
          position: absolute;
          top: 54%;
          transform: rotate(-19deg);
          transform-origin: left center;
          width: 70%;
        }
        .fallback-route-pulse {
          animation: routePreviewPulse 2s ease-in-out infinite;
          background: #16a34a;
          border: 3px solid #fff;
          border-radius: 50%;
          height: 22px;
          left: 52%;
          position: absolute;
          top: 43%;
          width: 22px;
        }
        .fallback-pin {
          align-items: center;
          display: flex;
          flex-direction: column;
          gap: 6px;
          position: absolute;
          text-align: center;
        }
        .fallback-pin span {
          align-items: center;
          border: 3px solid #fff;
          border-radius: 50%;
          box-shadow: 0 14px 28px rgba(15, 23, 42, 0.22);
          color: #fff;
          display: inline-flex;
          font-size: 0.8rem;
          font-weight: 900;
          height: 34px;
          justify-content: center;
          width: 34px;
        }
        .fallback-pin strong {
          background: rgba(255, 255, 255, 0.92);
          border: 1px solid rgba(203, 213, 225, 0.8);
          border-radius: 999px;
          color: #111827;
          font-size: 0.72rem;
          max-width: 160px;
          overflow: hidden;
          padding: 5px 8px;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .fallback-pin-kitchen {
          left: 11%;
          top: 58%;
        }
        .fallback-pin-kitchen span {
          background: #ef4444;
        }
        .fallback-pin-rider {
          left: 48%;
          top: 36%;
        }
        .fallback-pin-rider span {
          background: #16a34a;
        }
        .fallback-pin-customer {
          right: 9%;
          top: 24%;
        }
        .fallback-pin-customer span {
          background: #0ea5e9;
        }
        .fallback-map-note {
          background: rgba(17, 24, 39, 0.88);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 8px;
          bottom: 12px;
          color: #fff;
          left: 12px;
          padding: 10px 12px;
          position: absolute;
        }
        .fallback-map-note strong,
        .fallback-map-note span {
          display: block;
        }
        .fallback-map-note strong {
          font-size: 0.82rem;
        }
        .fallback-map-note span {
          color: rgba(255, 255, 255, 0.72);
          font-size: 0.72rem;
          font-weight: 700;
          margin-top: 2px;
        }
        .delivery-map-pin {
          width: 30px;
          height: 30px;
          border-radius: 50%;
          display: grid;
          place-items: center;
          border: 2px solid #fff;
          color: #fff;
          font-size: 0.74rem;
          font-weight: 900;
          box-shadow: 0 8px 18px rgba(15, 23, 42, 0.22);
        }
        .delivery-map-pin.kitchen {
          background: #ef4444;
        }
        .delivery-map-pin.customer {
          background: #0ea5e9;
        }
        .delivery-map-pin.rider {
          width: 34px;
          height: 34px;
          background: #16a34a;
        }
        .route-controls {
          margin-top: 14px;
          background: #f8fafc;
          border: 1px solid var(--border-light);
          border-radius: 8px;
          padding: 14px;
        }
        .route-controls-header {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
          justify-content: space-between;
          margin-bottom: 12px;
        }
        .route-controls-header div {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .route-controls-header strong {
          color: var(--text-primary);
          font-size: 0.92rem;
        }
        .route-controls-header span,
        .route-coordinates {
          color: var(--text-secondary);
          font-size: 0.78rem;
          font-weight: 700;
        }
        .route-coordinates {
          font-family: monospace;
          margin: 0 0 10px;
        }
        .live-pill,
        .simulate-pill {
          border-radius: 999px;
          padding: 4px 8px;
          font-size: 0.7rem;
          font-weight: 800;
        }
        .live-pill {
          background: rgba(22, 163, 74, 0.12);
          color: #15803d;
        }
        .simulate-pill {
          background: rgba(245, 158, 11, 0.13);
          color: #b45309;
        }
        .route-progress-input {
          width: 100%;
          accent-color: var(--brand-red);
          cursor: pointer;
          margin-bottom: 12px;
        }
        .route-control-actions {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }
        .route-control-btn {
          min-height: 40px;
          border: none;
          border-radius: 6px;
          color: #fff;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          font-size: 0.82rem;
          font-weight: 800;
        }
        .route-control-btn.primary {
          background: #8b5cf6;
        }
        .route-control-btn.warning {
          background: #f59e0b;
        }
        .route-control-btn.success {
          background: #16a34a;
        }
        .route-control-btn.danger {
          background: #dc2626;
        }
        .route-control-btn:disabled {
          cursor: not-allowed;
          opacity: 0.55;
        }
        .route-empty {
          margin: 0;
        }
        .active-runs-flow {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .active-run-card {
          padding-left: 72px;
          min-height: 150px;
          border-left: 4px solid #cbd5e1;
        }
        .active-run-card.focused {
          border-color: #8b5cf6;
          box-shadow: 0 14px 30px rgba(139, 92, 246, 0.12);
        }
        .active-run-rail {
          position: absolute;
          top: 18px;
          bottom: 18px;
          left: 20px;
          width: 30px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 10px;
          color: #8b5cf6;
        }
        .active-run-rail::before {
          content: "";
          position: absolute;
          top: 30px;
          bottom: 20px;
          left: 50%;
          width: 2px;
          transform: translateX(-50%);
          background: linear-gradient(180deg, rgba(139, 92, 246, 0.4), rgba(14, 165, 233, 0.14));
          z-index: 0;
        }
        .active-run-rail span,
        .active-run-rail svg {
          position: relative;
          z-index: 1;
        }
        .active-run-rail span {
          width: 30px;
          height: 30px;
          border-radius: 50%;
          display: grid;
          place-items: center;
          background: #fff;
          border: 2px solid #8b5cf6;
          color: #5b21b6;
          font-size: 0.78rem;
          font-weight: 900;
        }
        .run-timeline {
          border-top: 1px dashed var(--border-medium);
          margin-top: 16px;
          padding-top: 14px;
        }
        .run-timeline-list {
          display: flex;
          flex-direction: column;
          gap: 0;
        }
        .run-timeline-step {
          display: grid;
          grid-template-columns: 32px minmax(0, 1fr) auto;
          align-items: center;
          gap: 10px;
          min-height: 36px;
        }
        .run-timeline-dot {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          display: grid;
          place-items: center;
          border: 2px solid var(--border-medium);
          background: #fff;
          color: var(--text-muted);
          font-size: 0.76rem;
          font-weight: 800;
        }
        .run-timeline-step.completed .run-timeline-dot {
          background: #16a34a;
          border-color: #16a34a;
          color: #fff;
        }
        .run-timeline-step.active .run-timeline-dot {
          border-color: var(--brand-red);
          color: var(--brand-red);
          box-shadow: 0 0 0 4px rgba(247, 55, 79, 0.12);
        }
        .run-timeline-copy {
          min-width: 0;
        }
        .run-timeline-copy span {
          display: block;
          color: var(--text-primary);
          font-size: 0.86rem;
          font-weight: 800;
        }
        .run-timeline-copy small {
          color: var(--text-secondary);
          display: block;
          font-size: 0.74rem;
          font-weight: 600;
        }
        .timeline-arrow {
          width: 32px;
          display: flex;
          justify-content: center;
          color: #cbd5e1;
          margin: 2px 0;
        }
        .timeline-arrow.completed {
          color: #16a34a;
        }
        .timeline-action-btn {
          min-height: 32px;
          border: none;
          border-radius: 6px;
          background: var(--brand-red);
          color: #fff;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 10px;
          font-size: 0.76rem;
          font-weight: 800;
          white-space: nowrap;
        }
        .timeline-action-btn:disabled {
          background: var(--border-medium);
          cursor: not-allowed;
        }
        .run-status-note {
          border-radius: 8px;
          margin: 12px 0 0;
          padding: 9px 11px;
          background: #f8fafc;
          color: var(--text-secondary);
          font-size: 0.78rem;
          font-weight: 700;
        }

        @media (max-width: 640px) {
          .route-board-header {
            align-items: flex-start;
            flex-direction: column;
          }
          .route-board-summary,
          .route-control-actions {
            grid-template-columns: 1fr;
          }
          .active-route-board {
            padding: 14px;
          }
          .active-route-board .map-wrapper {
            min-height: 300px;
          }
          .active-run-card {
            padding-left: 58px;
          }
          .active-run-rail {
            left: 14px;
          }
          .run-timeline-step {
            grid-template-columns: 32px minmax(0, 1fr);
          }
          .timeline-action-btn {
            grid-column: 1 / -1;
            justify-self: start;
            margin-left: 42px;
          }
          .premium-stepper-container {
            padding: 12px 0 0;
          }
          .premium-stepper {
            flex-direction: column;
            align-items: flex-start;
            gap: 12px;
          }
          .stepper-line {
            width: 3px !important;
            height: 16px !important;
            margin: 4px 0 4px 12px !important;
            transform: none !important;
            flex: none !important;
          }
          .stepper-node {
            flex-direction: row !important;
            align-items: center !important;
            gap: 12px !important;
            min-width: 0 !important;
          }
          .stepper-btn-node {
            transform: none !important;
            margin: 0 !important;
            animation: none !important;
          }
          .stepper-btn-node:hover {
            transform: scale(1.05) !important;
          }
          .stepper-label {
            margin: 0 !important;
            text-align: left !important;
            font-size: 0.8rem !important;
            display: block !important;
          }
        }
        @media (max-width: 480px) {
          .stepper-circle {
            width: 24px !important;
            height: 24px !important;
            font-size: 0.7rem !important;
          }
          .stepper-line {
            margin: 2px 0 2px 10px !important;
          }
          .stepper-btn-node {
            padding: 6px 10px !important;
            font-size: 0.72rem !important;
          }
        }

        .delivery-container.delivery-premium-shell {
          max-width: 1440px;
          margin: 0 auto;
          padding: 24px;
          color: #18202f;
        }
        .premium-command-header {
          background:
            linear-gradient(135deg, rgba(25, 27, 38, 0.98), rgba(99, 24, 35, 0.96)),
            #1b1d29;
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 8px;
          color: #fff;
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 24px;
          padding: 28px;
          box-shadow: 0 20px 44px rgba(31, 41, 55, 0.18);
          margin-bottom: 18px;
        }
        .premium-eyebrow {
          align-items: center;
          color: rgba(255, 255, 255, 0.74);
          display: inline-flex;
          font-size: 0.78rem;
          font-weight: 800;
          gap: 8px;
          letter-spacing: 0;
          text-transform: uppercase;
        }
        .premium-command-header h1 {
          font-size: clamp(2rem, 4vw, 3.3rem);
          line-height: 1;
          margin: 10px 0 10px;
          letter-spacing: 0;
        }
        .premium-command-header p {
          color: rgba(255, 255, 255, 0.72);
          font-size: 0.98rem;
          margin: 0;
          max-width: 680px;
        }
        .premium-header-actions {
          align-items: flex-end;
          display: flex;
          flex-direction: column;
          gap: 12px;
          justify-content: space-between;
        }
        .premium-status-card {
          align-items: center;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 8px;
          display: flex;
          gap: 12px;
          min-width: 230px;
          padding: 12px;
        }
        .premium-status-dot {
          background: #cbd5e1;
          border-radius: 50%;
          box-shadow: 0 0 0 6px rgba(203, 213, 225, 0.12);
          height: 10px;
          width: 10px;
        }
        .premium-status-dot.active {
          background: #22c55e;
          box-shadow: 0 0 0 6px rgba(34, 197, 94, 0.14);
        }
        .premium-status-card span {
          color: rgba(255, 255, 255, 0.68);
          display: block;
          font-size: 0.72rem;
          font-weight: 800;
          text-transform: uppercase;
        }
        .premium-status-card strong {
          display: block;
          font-size: 1.03rem;
          margin-top: 2px;
        }
        .premium-action-row {
          display: flex;
          gap: 10px;
          justify-content: flex-end;
        }
        .premium-availability-btn,
        .premium-logout-btn {
          align-items: center;
          border-radius: 8px;
          cursor: pointer;
          display: inline-flex;
          font-size: 0.84rem;
          font-weight: 900;
          gap: 8px;
          min-height: 42px;
          padding: 0 14px;
        }
        .premium-availability-btn {
          background: #fff;
          border: 1px solid transparent;
          color: #991b1b;
        }
        .premium-availability-btn.active {
          color: #166534;
        }
        .premium-availability-btn:disabled {
          cursor: not-allowed;
          opacity: 0.72;
        }
        .premium-logout-btn {
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.16);
          color: #fff;
        }
        .premium-kpi-grid {
          display: grid;
          gap: 14px;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          margin-bottom: 18px;
        }
        .premium-kpi-card {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          box-shadow: 0 12px 28px rgba(15, 23, 42, 0.07);
          display: grid;
          gap: 12px;
          grid-template-columns: 44px minmax(0, 1fr);
          min-height: 112px;
          padding: 18px;
        }
        .premium-kpi-icon {
          align-items: center;
          border-radius: 8px;
          display: inline-flex;
          height: 44px;
          justify-content: center;
          width: 44px;
        }
        .premium-kpi-icon.money { background: rgba(34, 197, 94, 0.1); color: #15803d; }
        .premium-kpi-icon.done { background: rgba(14, 165, 233, 0.1); color: #0369a1; }
        .premium-kpi-icon.live { background: rgba(247, 55, 79, 0.1); color: var(--brand-red); }
        .premium-kpi-icon.offer { background: rgba(245, 158, 11, 0.12); color: #b45309; }
        .premium-kpi-card span {
          color: #64748b;
          display: block;
          font-size: 0.76rem;
          font-weight: 800;
          text-transform: uppercase;
        }
        .premium-kpi-card strong {
          color: #111827;
          display: block;
          font-size: 1.55rem;
          line-height: 1.1;
          margin-top: 5px;
        }
        .premium-kpi-card small {
          color: #64748b;
          display: block;
          font-size: 0.78rem;
          font-weight: 700;
          margin-top: 5px;
        }
        .premium-tabs {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          box-shadow: 0 10px 26px rgba(15, 23, 42, 0.05);
          display: inline-flex;
          gap: 6px;
          margin-bottom: 18px;
          padding: 6px;
        }
        .premium-tab-btn {
          align-items: center;
          background: transparent;
          border: 0;
          border-radius: 6px;
          color: #64748b;
          cursor: pointer;
          display: inline-flex;
          font-size: 0.9rem;
          font-weight: 900;
          gap: 8px;
          min-height: 40px;
          padding: 0 16px;
        }
        .premium-tab-btn.active {
          background: #111827;
          color: #fff;
        }
        .premium-task-grid {
          display: grid;
          gap: 18px;
          grid-template-columns: minmax(0, 1.35fr) minmax(340px, 0.8fr);
          margin-bottom: 18px;
        }
        .premium-panel,
        .premium-route-console,
        .premium-queue-panel {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          box-shadow: 0 18px 42px rgba(15, 23, 42, 0.08);
        }
        .premium-route-console,
        .premium-queue-panel,
        .premium-panel {
          padding: 18px;
        }
        .premium-panel-header {
          align-items: flex-start;
          display: flex;
          gap: 14px;
          justify-content: space-between;
          margin-bottom: 16px;
        }
        .premium-panel-header h2,
        .premium-panel-header h3 {
          color: #111827;
          font-size: 1.15rem;
          line-height: 1.15;
          margin: 0;
        }
        .premium-panel-header p {
          color: #64748b;
          font-size: 0.84rem;
          font-weight: 650;
          margin: 5px 0 0;
        }
        .premium-chip {
          align-items: center;
          background: #f8fafc;
          border: 1px solid #e5e7eb;
          border-radius: 999px;
          color: #334155;
          display: inline-flex;
          font-size: 0.75rem;
          font-weight: 900;
          gap: 6px;
          padding: 6px 10px;
          white-space: nowrap;
        }
        .premium-route-strip {
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          display: grid;
          gap: 0;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          margin-bottom: 12px;
          overflow: hidden;
        }
        .premium-route-strip div {
          border-right: 1px solid #e5e7eb;
          min-width: 0;
          padding: 12px;
        }
        .premium-route-strip div:last-child {
          border-right: 0;
        }
        .premium-route-strip span {
          color: #64748b;
          display: block;
          font-size: 0.72rem;
          font-weight: 900;
          text-transform: uppercase;
        }
        .premium-route-strip strong {
          color: #111827;
          display: block;
          font-size: 0.9rem;
          margin-top: 5px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .premium-map-shell {
          background: #f8fafc;
          border-radius: 8px;
          overflow: hidden;
        }
        .premium-route-console .map-wrapper {
          min-height: 430px;
        }
        .premium-route-console .map-overlay-text {
          color: #991b1b !important;
        }
        .premium-empty {
          align-items: center;
          background: #f8fafc;
          border: 1px dashed #cbd5e1;
          border-radius: 8px;
          color: #64748b;
          display: grid;
          justify-items: center;
          min-height: 220px;
          padding: 30px;
          text-align: center;
        }
        .premium-empty strong {
          color: #111827;
          display: block;
          margin-bottom: 5px;
        }
        .premium-route-controls {
          background: #111827;
          border-radius: 8px;
          color: #fff;
          margin-top: 12px;
          padding: 14px;
        }
        .premium-route-controls-head {
          align-items: center;
          display: flex;
          gap: 12px;
          justify-content: space-between;
          margin-bottom: 12px;
        }
        .premium-route-controls-head strong {
          display: block;
          font-size: 0.92rem;
        }
        .premium-route-controls-head span,
        .premium-route-controls small {
          color: rgba(255, 255, 255, 0.68);
          display: block;
          font-size: 0.76rem;
          font-weight: 750;
        }
        .premium-route-progress {
          width: 100%;
          accent-color: #ef4444;
          margin: 4px 0 12px;
        }
        .premium-control-actions {
          display: grid;
          gap: 10px;
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .premium-control-btn {
          align-items: center;
          border: 0;
          border-radius: 6px;
          color: #fff;
          cursor: pointer;
          display: inline-flex;
          font-size: 0.8rem;
          font-weight: 900;
          gap: 8px;
          justify-content: center;
          min-height: 40px;
          padding: 0 12px;
        }
        .premium-control-btn.primary { background: #ef4444; }
        .premium-control-btn.warning { background: #f59e0b; }
        .premium-control-btn.success { background: #16a34a; }
        .premium-control-btn.danger { background: #dc2626; }
        .premium-control-btn:disabled {
          cursor: not-allowed;
          opacity: 0.55;
        }
        .premium-queue-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .premium-queue-card {
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          display: grid;
          gap: 12px;
          grid-template-columns: 36px minmax(0, 1fr);
          padding: 14px;
          position: relative;
        }
        .premium-queue-card.focused {
          border-color: rgba(247, 55, 79, 0.55);
          box-shadow: 0 12px 26px rgba(247, 55, 79, 0.09);
        }
        .premium-queue-rail {
          align-items: center;
          color: var(--brand-red);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .premium-queue-rail span {
          align-items: center;
          background: #fff1f2;
          border: 1px solid rgba(247, 55, 79, 0.24);
          border-radius: 50%;
          color: #991b1b;
          display: inline-flex;
          font-size: 0.8rem;
          font-weight: 900;
          height: 30px;
          justify-content: center;
          width: 30px;
        }
        .premium-queue-main {
          min-width: 0;
        }
        .premium-queue-top,
        .premium-offer-top {
          align-items: center;
          display: flex;
          gap: 10px;
          justify-content: space-between;
          margin-bottom: 10px;
        }
        .premium-order-id {
          color: #475569;
          font-size: 0.78rem;
          font-weight: 900;
        }
        .premium-queue-main h3,
        .premium-offer-card h3 {
          color: #111827;
          font-size: 1rem;
          margin: 0 0 10px;
        }
        .premium-address-box {
          background: #f8fafc;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          display: grid;
          gap: 8px;
          padding: 10px;
        }
        .premium-address-line {
          align-items: flex-start;
          color: #475569;
          display: flex;
          font-size: 0.82rem;
          font-weight: 700;
          gap: 7px;
          line-height: 1.35;
        }
        .premium-chat-btn {
          align-items: center;
          background: #fff;
          border: 1px solid #fecdd3;
          border-radius: 6px;
          color: var(--brand-red);
          cursor: pointer;
          display: inline-flex;
          font-size: 0.76rem;
          font-weight: 900;
          gap: 5px;
          padding: 6px 8px;
        }
        .premium-run-meta {
          align-items: center;
          color: #64748b;
          display: flex;
          flex-wrap: wrap;
          font-size: 0.8rem;
          font-weight: 800;
          gap: 12px;
          margin-top: 10px;
        }
        .premium-run-meta span {
          align-items: center;
          display: inline-flex;
          gap: 5px;
        }
        .premium-offer-grid {
          display: grid;
          gap: 14px;
          grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        }
        .premium-offer-card {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          box-shadow: 0 10px 24px rgba(15, 23, 42, 0.05);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          min-height: 210px;
          padding: 16px;
        }
        .premium-offer-card .action-btn {
          border-radius: 6px;
          margin-top: 14px;
        }
        .premium-load-more {
          display: flex;
          justify-content: center;
          margin-top: 16px;
        }
        .premium-earnings-view {
          display: grid;
          gap: 18px;
        }
        .premium-earnings-grid {
          display: grid;
          gap: 14px;
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
        .premium-earnings-card {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          box-shadow: 0 12px 28px rgba(15, 23, 42, 0.06);
          padding: 18px;
        }
        .premium-earnings-card h3 {
          align-items: center;
          color: #111827;
          display: flex;
          font-size: 1rem;
          gap: 8px;
          margin: 0 0 14px;
        }
        .premium-payout-list {
          display: grid;
          gap: 10px;
          max-height: 220px;
          overflow: auto;
          padding-right: 4px;
        }
        .premium-payout-row {
          align-items: center;
          border-bottom: 1px solid #e5e7eb;
          display: flex;
          justify-content: space-between;
          padding-bottom: 9px;
        }
        .premium-payout-row span {
          color: #64748b;
          font-size: 0.86rem;
          font-weight: 750;
        }
        .premium-payout-row strong {
          color: #15803d;
        }
        .premium-history-head {
          align-items: center;
          display: flex;
          gap: 14px;
          justify-content: space-between;
          margin-bottom: 16px;
        }
        .premium-search {
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          color: #111827;
          font-size: 0.88rem;
          min-height: 42px;
          outline: none;
          padding: 0 14px;
          width: min(320px, 100%);
        }
        .premium-table-wrap {
          overflow: auto;
        }
        .premium-history-table {
          border-collapse: collapse;
          min-width: 780px;
          width: 100%;
        }
        .premium-history-table th {
          background: #f8fafc;
          color: #64748b;
          font-size: 0.74rem;
          font-weight: 900;
          padding: 12px;
          text-align: left;
          text-transform: uppercase;
        }
        .premium-history-table td {
          border-bottom: 1px solid #e5e7eb;
          color: #334155;
          font-size: 0.88rem;
          padding: 12px;
        }
        .premium-breakdown-btn {
          background: #fff;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          color: #334155;
          cursor: pointer;
          font-size: 0.78rem;
          font-weight: 900;
          padding: 7px 10px;
        }
        .premium-breakdown-row {
          background: #f8fafc;
        }
        .premium-breakdown-grid {
          display: grid;
          gap: 12px;
          grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
        }
        .premium-breakdown-grid span {
          color: #64748b;
          display: block;
          font-size: 0.78rem;
          font-weight: 800;
        }
        .premium-breakdown-grid strong {
          color: #111827;
          display: block;
          margin-top: 4px;
        }

        @media (max-width: 1120px) {
          .premium-kpi-grid,
          .premium-earnings-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .premium-task-grid {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 760px) {
          .delivery-container.delivery-premium-shell {
            padding: 14px;
          }
          .premium-command-header {
            grid-template-columns: 1fr;
            padding: 20px;
          }
          .premium-header-actions {
            align-items: stretch;
          }
          .premium-action-row,
          .premium-status-card,
          .premium-tabs,
          .premium-history-head {
            width: 100%;
          }
          .premium-action-row,
          .premium-history-head {
            flex-direction: column;
          }
          .premium-availability-btn,
          .premium-logout-btn,
          .premium-tab-btn {
            justify-content: center;
            width: 100%;
          }
          .premium-tabs,
          .premium-kpi-grid,
          .premium-route-strip,
          .premium-control-actions,
          .premium-earnings-grid {
            grid-template-columns: 1fr;
          }
          .premium-tabs {
            display: grid;
          }
          .premium-route-console .map-wrapper {
            min-height: 320px;
          }
        }

        .delivery-container.rider-console-shell {
          color: #172033;
          margin: 0 auto;
          max-width: 1180px;
          padding: 16px;
        }
        .rider-shift-header {
          background:
            linear-gradient(135deg, #111827 0%, #1f2937 54%, #7f1d1d 100%),
            #111827;
          border-radius: 8px;
          box-shadow: 0 18px 42px rgba(15, 23, 42, 0.16);
          color: #fff;
          display: grid;
          gap: 18px;
          grid-template-columns: minmax(0, 1fr) auto;
          padding: 20px;
        }
        .rider-kicker {
          align-items: center;
          color: #991b1b;
          display: inline-flex;
          font-size: 0.76rem;
          font-weight: 900;
          gap: 8px;
          letter-spacing: 0;
          text-transform: uppercase;
        }
        .rider-shift-header .rider-kicker {
          color: rgba(255, 255, 255, 0.76);
        }
        .rider-shift-header h1 {
          font-size: clamp(1.85rem, 3vw, 2.7rem);
          line-height: 1;
          margin: 8px 0;
        }
        .rider-shift-header p {
          color: rgba(255, 255, 255, 0.74);
          margin: 0;
          max-width: 620px;
        }
        .rider-status-actions {
          align-items: stretch;
          display: flex;
          gap: 10px;
          justify-content: flex-end;
        }
        .rider-status-pill {
          align-items: center;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 8px;
          display: flex;
          gap: 10px;
          min-width: 190px;
          padding: 10px 12px;
        }
        .rider-status-pill span:not(.rider-live-dot) {
          color: rgba(255, 255, 255, 0.68);
          display: block;
          font-size: 0.72rem;
          font-weight: 900;
          text-transform: uppercase;
        }
        .rider-status-pill strong {
          display: block;
          font-size: 0.98rem;
          margin-top: 2px;
        }
        .rider-live-dot {
          background: #cbd5e1;
          border-radius: 50%;
          height: 10px;
          width: 10px;
        }
        .rider-live-dot.active {
          background: #22c55e;
          box-shadow: 0 0 0 6px rgba(34, 197, 94, 0.16);
        }
        .rider-primary-action,
        .rider-icon-action,
        .rider-chat-action,
        .rider-accept-run,
        .rider-route-button,
        .rider-breakdown-btn {
          align-items: center;
          border-radius: 8px;
          cursor: pointer;
          display: inline-flex;
          font-weight: 900;
          gap: 8px;
          justify-content: center;
          min-height: 44px;
          padding: 0 14px;
        }
        .rider-primary-action {
          background: #fff;
          border: 1px solid transparent;
          color: #991b1b;
        }
        .rider-primary-action.online {
          color: #166534;
        }
        .rider-primary-action:disabled,
        .rider-route-button:disabled,
        .rider-accept-run:disabled {
          cursor: not-allowed;
          opacity: 0.62;
        }
        .rider-icon-action {
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.16);
          color: #fff;
          min-width: 44px;
        }
        .rider-shift-metrics {
          display: grid;
          gap: 10px;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          margin: 12px 0;
        }
        .rider-shift-metrics article,
        .rider-next-action-panel,
        .rider-panel,
        .rider-route-panel,
        .rider-run-card,
        .rider-offer-card,
        .rider-earnings-card {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          box-shadow: 0 10px 24px rgba(15, 23, 42, 0.06);
        }
        .rider-shift-metrics article {
          min-width: 0;
          padding: 14px;
        }
        .rider-shift-metrics span,
        .rider-route-facts span,
        .rider-payout-row span,
        .rider-trip-table th {
          color: #64748b;
          display: block;
          font-size: 0.74rem;
          font-weight: 900;
          text-transform: uppercase;
        }
        .rider-shift-metrics strong {
          color: #111827;
          display: block;
          font-size: 1.35rem;
          margin-top: 4px;
        }
        .rider-segmented-tabs {
          background: #fff;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          display: grid;
          gap: 6px;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          margin-bottom: 14px;
          padding: 6px;
          position: sticky;
          top: 8px;
          z-index: 8;
        }
        .rider-segmented-tabs button {
          align-items: center;
          background: transparent;
          border: 0;
          border-radius: 6px;
          color: #64748b;
          cursor: pointer;
          display: inline-flex;
          font-weight: 900;
          gap: 8px;
          justify-content: center;
          min-height: 44px;
        }
        .rider-segmented-tabs button.active {
          background: #111827;
          color: #fff;
        }
        .rider-task-view,
        .rider-earnings-view {
          display: grid;
          gap: 14px;
        }
        .rider-task-grid {
          display: grid;
          gap: 14px;
          grid-template-columns: minmax(0, 1.2fr) minmax(320px, 0.8fr);
        }
        .rider-next-action-panel,
        .rider-panel,
        .rider-route-panel,
        .rider-earnings-card {
          padding: 16px;
        }
        .rider-panel-head,
        .rider-card-top,
        .rider-history-head {
          align-items: flex-start;
          display: flex;
          gap: 12px;
          justify-content: space-between;
        }
        .rider-panel h2,
        .rider-route-panel h2,
        .rider-next-action-panel h2,
        .rider-earnings-card h3 {
          color: #111827;
          line-height: 1.15;
          margin: 6px 0 0;
        }
        .rider-panel p,
        .rider-route-panel p,
        .rider-next-action-panel p {
          color: #64748b;
          font-size: 0.88rem;
          font-weight: 700;
          line-height: 1.45;
          margin: 6px 0 0;
        }
        .rider-status-badge,
        .rider-chip {
          align-items: center;
          border-radius: 999px;
          display: inline-flex;
          font-size: 0.72rem;
          font-weight: 900;
          gap: 6px;
          padding: 6px 10px;
          text-transform: uppercase;
          white-space: nowrap;
        }
        .rider-status-badge {
          background: #fff1f2;
          color: #991b1b;
        }
        .rider-chip {
          background: #f8fafc;
          border: 1px solid #e5e7eb;
          color: #334155;
        }
        .rider-route-facts {
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          margin: 14px 0;
          overflow: hidden;
        }
        .rider-route-facts div {
          border-right: 1px solid #e5e7eb;
          min-width: 0;
          padding: 12px;
        }
        .rider-route-facts div:last-child {
          border-right: 0;
        }
        .rider-route-facts strong {
          color: #111827;
          display: block;
          font-size: 0.9rem;
          margin-top: 5px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .rider-map-shell {
          background: #f8fafc;
          border-radius: 8px;
          overflow: hidden;
        }
        .rider-map-shell .map-wrapper {
          min-height: 390px;
        }
        .rider-route-controls {
          background: #111827;
          border-radius: 8px;
          color: #fff;
          display: grid;
          gap: 12px;
          margin-top: 12px;
          padding: 14px;
        }
        .rider-route-controls-head {
          align-items: flex-start;
          display: flex;
          gap: 12px;
          justify-content: space-between;
        }
        .rider-route-controls small,
        .rider-route-controls-head span {
          color: rgba(255, 255, 255, 0.68);
          display: block;
          font-size: 0.76rem;
          font-weight: 750;
        }
        .rider-route-progress {
          accent-color: #ef4444;
          width: 100%;
        }
        .rider-route-actions {
          display: grid;
          gap: 10px;
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .rider-route-button {
          border: 0;
          color: #fff;
        }
        .rider-route-button.primary { background: #ef4444; }
        .rider-route-button.warning { background: #f59e0b; }
        .rider-route-button.success { background: #16a34a; }
        .rider-route-button.danger { background: #dc2626; }
        .rider-run-stack,
        .rider-offer-grid,
        .rider-payout-list {
          display: grid;
          gap: 12px;
        }
        .rider-run-card {
          display: grid;
          gap: 12px;
          grid-template-columns: 34px minmax(0, 1fr);
          padding: 14px;
        }
        .rider-run-card.focused {
          border-color: rgba(247, 55, 79, 0.5);
          box-shadow: 0 12px 26px rgba(247, 55, 79, 0.09);
        }
        .rider-run-rail {
          align-items: center;
          color: var(--brand-red);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .rider-run-rail span {
          align-items: center;
          background: #fff1f2;
          border: 1px solid rgba(247, 55, 79, 0.24);
          border-radius: 50%;
          color: #991b1b;
          display: inline-flex;
          font-size: 0.8rem;
          font-weight: 900;
          height: 30px;
          justify-content: center;
          width: 30px;
        }
        .rider-card-main {
          min-width: 0;
        }
        .rider-card-top {
          align-items: center;
          margin-bottom: 8px;
        }
        .rider-order-id {
          color: #475569;
          font-size: 0.78rem;
          font-weight: 900;
        }
        .rider-run-card h3,
        .rider-offer-card h3 {
          color: #111827;
          font-size: 1rem;
          margin: 0 0 10px;
        }
        .rider-address-box {
          background: #f8fafc;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          display: grid;
          gap: 8px;
          padding: 10px;
        }
        .rider-address-line,
        .rider-run-meta {
          align-items: flex-start;
          color: #475569;
          display: flex;
          flex-wrap: wrap;
          font-size: 0.82rem;
          font-weight: 750;
          gap: 7px;
          line-height: 1.35;
        }
        .rider-run-meta {
          color: #64748b;
          gap: 12px;
          margin-top: 10px;
        }
        .rider-chat-action {
          background: #fff;
          border: 1px solid #fecdd3;
          color: var(--brand-red);
          margin-top: 8px;
          width: 100%;
        }
        .rider-offer-grid {
          grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        }
        .rider-offer-card {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          min-height: 210px;
          padding: 16px;
        }
        .rider-accept-run {
          background: var(--brand-red);
          border: 0;
          color: #fff;
          margin-top: 14px;
          width: 100%;
        }
        .rider-empty {
          align-items: center;
          background: #f8fafc;
          border: 1px dashed #cbd5e1;
          border-radius: 8px;
          color: #64748b;
          display: grid;
          justify-items: center;
          min-height: 180px;
          padding: 24px;
          text-align: center;
        }
        .rider-empty strong {
          color: #111827;
          display: block;
          margin-bottom: 5px;
        }
        .rider-load-more {
          display: flex;
          justify-content: center;
          margin-top: 14px;
        }
        .rider-earnings-grid {
          display: grid;
          gap: 14px;
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
        .rider-payout-list {
          max-height: 220px;
          overflow: auto;
        }
        .rider-payout-row {
          align-items: center;
          border-bottom: 1px solid #e5e7eb;
          display: flex;
          justify-content: space-between;
          padding-bottom: 9px;
        }
        .rider-payout-row strong {
          color: #15803d;
        }
        .rider-search {
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          color: #111827;
          font-size: 0.88rem;
          min-height: 44px;
          outline: none;
          padding: 0 14px;
          width: min(340px, 100%);
        }
        .rider-table-wrap {
          overflow: auto;
        }
        .rider-trip-table {
          border-collapse: collapse;
          min-width: 760px;
          width: 100%;
        }
        .rider-trip-table th {
          background: #f8fafc;
          padding: 12px;
          text-align: left;
        }
        .rider-trip-table td {
          border-bottom: 1px solid #e5e7eb;
          color: #334155;
          font-size: 0.88rem;
          padding: 12px;
        }
        .rider-breakdown-btn {
          background: #fff;
          border: 1px solid #cbd5e1;
          color: #334155;
          font-size: 0.78rem;
          min-height: 38px;
          padding: 0 10px;
        }
        .rider-breakdown-row {
          background: #f8fafc;
        }
        .rider-breakdown-grid {
          display: grid;
          gap: 12px;
          grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
        }
        .rider-breakdown-grid span {
          color: #64748b;
          display: block;
          font-size: 0.78rem;
          font-weight: 800;
        }
        .rider-breakdown-grid strong {
          color: #111827;
          display: block;
          margin-top: 4px;
        }
        @media (max-width: 920px) {
          .rider-shift-header,
          .rider-task-grid,
          .rider-route-facts,
          .rider-route-actions,
          .rider-earnings-grid {
            grid-template-columns: 1fr;
          }
          .rider-status-actions {
            display: grid;
            grid-template-columns: 1fr auto;
          }
          .rider-status-pill {
            grid-column: 1 / -1;
          }
          .rider-shift-metrics {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .rider-route-facts div {
            border-bottom: 1px solid #e5e7eb;
            border-right: 0;
          }
          .rider-route-facts div:last-child {
            border-bottom: 0;
          }
          .rider-history-head {
            flex-direction: column;
          }
          .rider-search {
            width: 100%;
          }
        }
        @media (max-width: 560px) {
          .delivery-container.rider-console-shell {
            padding: 12px;
          }
          .rider-shift-header {
            padding: 16px;
          }
          .rider-run-card {
            grid-template-columns: 1fr;
          }
          .rider-run-rail {
            align-items: flex-start;
            flex-direction: row;
          }
        }
      `}</style>

      <div id="rider-ops" className="delivery-container rider-console-shell delivery-ops-shell fade-in page-enter">
        <header className="rider-shift-header">
          <div className="rider-hero-brand">
            <div className="rider-brand-mark" aria-hidden="true">
              <Bike size={23} />
            </div>
            <div>
              <strong>ZingBite</strong>
              <span>Delivery partner</span>
            </div>
          </div>

          <div className="rider-hero-main">
            <div className="rider-identity">
              <span className="rider-kicker"><Sparkles size={15} /> Your shift cockpit</span>
              <h1>Good to see you, <span>{riderFirstName}</span>.</h1>
              <p>Everything you need for the next pickup, customer hand-off, and payout&mdash;kept in one calm view.</p>
            </div>

            <div className="rider-status-actions" id="availability-control">
              <div className="rider-status-pill" aria-live="polite">
                <span className={`rider-live-dot ${riderStatus === 'Active' ? 'active' : ''}`} />
                <div>
                  <span>Current status</span>
                  <strong>{riderStatus === 'Active' ? 'Online & accepting runs' : 'You are offline'}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleAvailability}
                disabled={toggleLoading}
                className={`rider-primary-action ${riderStatus === 'Active' ? 'online' : ''}`}
              >
                {toggleLoading ? <Loader size={17} className="spin" /> : <Bike size={17} />}
                {riderStatus === 'Active' ? 'Go offline' : 'Go active'}
              </button>
              <button type="button" onClick={handleLogout} className="rider-icon-action" aria-label="Logout">
                <LogOut size={18} />
              </button>
            </div>
          </div>

          <div className="rider-route-motif" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </header>

        <section className="rider-shift-metrics" aria-label="Shift summary">
          <article className="earnings">
            <div className="rider-metric-icon"><CircleDollarSign size={21} /></div>
            <div className="rider-metric-copy">
              <span>Total earnings</span>
              <strong>&#8377;{formatCurrency(data?.totalEarnings)}</strong>
              <small>Lifetime rider payout</small>
            </div>
            <TrendingUp className="rider-metric-trend" size={18} />
          </article>
          <article className="completed">
            <div className="rider-metric-icon"><PackageCheck size={21} /></div>
            <div className="rider-metric-copy">
              <span>Completed</span>
              <strong>{data?.completedCount ?? 0}</strong>
              <small>Successful hand-offs</small>
            </div>
          </article>
          <article className="active-runs">
            <div className="rider-metric-icon"><Navigation size={21} /></div>
            <div className="rider-metric-copy">
              <span>Active runs</span>
              <strong>{activeRuns.length}</strong>
              <small>&#8377;{formatCurrency(activeCollectTotal)} to collect</small>
            </div>
          </article>
          <article className="offers">
            <div className="rider-metric-icon"><Radio size={21} /></div>
            <div className="rider-metric-copy">
              <span>Open offers</span>
              <strong>{availableRuns.length}</strong>
              <small>&#8377;{formatCurrency(openPayoutEstimate)} potential payout</small>
            </div>
          </article>
        </section>

        <nav className="rider-segmented-tabs" aria-label="Delivery portal sections">
          <button
            type="button"
            aria-label="Open runs tab"
            aria-pressed={activeTab === 'tasks'}
            className={activeTab === 'tasks' ? 'active' : ''}
            onClick={() => setActiveTab('tasks')}
          >
            <span className="rider-tab-icon"><Route size={18} /></span>
            <span className="rider-tab-copy">
              <strong>Deliveries</strong>
              <small>Routes, active runs &amp; offers</small>
            </span>
            <span className="rider-tab-count">{activeRuns.length + availableRuns.length}</span>
          </button>
          <button
            type="button"
            aria-label="Open earnings tab"
            aria-pressed={activeTab === 'earnings'}
            className={activeTab === 'earnings' ? 'active' : ''}
            onClick={() => setActiveTab('earnings')}
          >
            <span className="rider-tab-icon"><WalletCards size={18} /></span>
            <span className="rider-tab-copy">
              <strong>Earnings</strong>
              <small>Payouts &amp; trip history</small>
            </span>
            <span className="rider-tab-count">{completedRuns.length}</span>
          </button>
        </nav>

        {activeTab === 'tasks' && (
          <div className="rider-task-view">
            <section className="rider-next-action-panel" aria-labelledby="next-best-action-title">
              <div className="rider-next-icon" aria-hidden="true"><Sparkles size={23} /></div>
              <div className="rider-next-copy">
                <span className="rider-kicker">Next best action</span>
                <h2 id="next-best-action-title">{nextActionTitle}</h2>
                <p>{nextActionCopy}</p>
              </div>
              <a className="rider-next-link" href={nextActionHref}>
                {nextActionLabel} <ArrowUpRight size={17} />
              </a>
            </section>

            <div className="rider-task-grid">
              <section className="rider-route-panel" id="active-route">
                <div className="rider-panel-head">
                  <div>
                    <span className="rider-kicker"><Route size={15} /> Route focus</span>
                    <h2>{activeMapOrder ? 'Live delivery route' : 'Route standby'}</h2>
                    <p>{activeMapOrder ? 'One accepted run stays in focus for map and GPS controls.' : 'Claim a run to open map guidance and delivery controls.'}</p>
                  </div>
                  {activeMapOrder && (
                    <span className={`rider-status-badge ${getBadgeClass(activeMapOrder.status)}`}>
                      <span className="rider-badge-dot" />
                      {formatDeliveryStatus(activeMapOrder.status)}
                    </span>
                  )}
                </div>

                {activeMapOrder ? (
                  <>
                    <div className="rider-route-facts">
                      <div>
                        <span className="rider-fact-icon"><ClipboardCheck size={16} /></span>
                        <span>Trip</span>
                        <strong>{activeMapOrder.formattedId || `#${activeMapOrder.orderId}`}</strong>
                      </div>
                      <div>
                        <span className="rider-fact-icon"><Store size={16} /></span>
                        <span>Pickup</span>
                        <strong>{activeMapOrder.restaurantName || 'Restaurant'}</strong>
                      </div>
                      <div>
                        <span className="rider-fact-icon"><MapPin size={16} /></span>
                        <span>Customer</span>
                        <strong>{activeMapOrder.customerName || 'Accepted customer'}</strong>
                      </div>
                      <div>
                        <span className="rider-fact-icon"><WalletCards size={16} /></span>
                        <span>Collect</span>
                        <strong>&#8377;{formatCurrency(activeMapOrder.total)}</strong>
                      </div>
                    </div>

                    <div className="rider-map-shell">
                      <ActiveDeliveryMap order={activeMapOrder} />
                    </div>

                    {activeMapStatus === 'OUT_FOR_DELIVERY' && (
                      <div className="rider-route-controls">
                        <div className="rider-route-controls-head">
                          <div>
                            <strong>Live GPS telemetry</strong>
                            <span>{routeProgress.toFixed(0)}% route progress</span>
                          </div>
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            {watchers[activeMapOrder.orderId] && <span className="rider-chip">Live GPS</span>}
                            {simulators[activeMapOrder.orderId] && <span className="rider-chip">Simulating</span>}
                          </div>
                        </div>

                        {activeMapOrder.gpsCoordinates && (
                          <small>Coords: {activeMapOrder.gpsCoordinates}</small>
                        )}

                        <input
                          aria-label={`Route progress for ${activeMapOrder.formattedId || activeMapOrder.orderId}`}
                          type="range"
                          min="0"
                          max="100"
                          step="1"
                          value={routeProgress}
                          onChange={(e) => handleProgressChange(activeMapOrder, parseFloat(e.target.value))}
                          className="rider-route-progress"
                          disabled={!!simulators[activeMapOrder.orderId] || !!watchers[activeMapOrder.orderId]}
                        />

                        <div className="rider-route-actions">
                          <button
                            type="button"
                            onClick={() => toggleAutoSimulate(activeMapOrder, routeProgress)}
                            className={`rider-route-button ${simulators[activeMapOrder.orderId] ? 'warning' : 'primary'}`}
                            disabled={!!watchers[activeMapOrder.orderId]}
                          >
                            <Activity size={14} />
                            {simulators[activeMapOrder.orderId] ? 'Stop simulation' : 'Start simulation'}
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleWatchLocation(activeMapOrder)}
                            className={`rider-route-button ${watchers[activeMapOrder.orderId] ? 'danger' : 'success'}`}
                          >
                            <Navigation size={14} className={watchers[activeMapOrder.orderId] ? 'animate-pulse' : ''} />
                            {watchers[activeMapOrder.orderId] ? 'Stop real location' : 'Use real location'}
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rider-empty">
                    <Route size={34} />
                    <div>
                      <strong>No accepted route yet</strong>
                      <span>Available offers will move here after you accept them.</span>
                    </div>
                  </div>
                )}
              </section>

              <aside className="rider-panel">
                <div className="rider-panel-head">
                  <div>
                    <span className="rider-kicker"><Radio size={15} /> Active stack</span>
                    <h2>Your active runs</h2>
                    <p>{activeRuns.length} accepted run{activeRuns.length === 1 ? '' : 's'} in motion</p>
                  </div>
                  <span className="rider-chip">{activeRuns.length} active</span>
                </div>

                {activeRuns.length === 0 ? (
                  <div className="rider-empty">
                    <Bike size={32} />
                    <div>
                      <strong>No active runs</strong>
                      <span>Accepted orders will stack here with the next status action.</span>
                    </div>
                  </div>
                ) : (
                  <div className="rider-run-stack">
                    {visibleActiveRuns.map((o, index) => (
                      <article key={o.orderId} className={`rider-run-card ${o.orderId === activeMapOrderId ? 'focused' : ''}`}>
                        <div className="rider-run-rail" aria-hidden="true">
                          <span>{index + 1}</span>
                          {index < visibleActiveRuns.length - 1 && <ArrowDown size={16} />}
                        </div>
                        <div className="rider-card-main">
                          <div className="rider-card-top">
                            <span className="rider-order-id">{o.formattedId || `Order #${o.orderId}`}</span>
                            <span className={`rider-status-badge ${getBadgeClass(o.status)}`}>
                              <span className="rider-badge-dot" />
                              {formatDeliveryStatus(o.status)}
                            </span>
                          </div>
                          <h3><Store size={17} /> {o.restaurantName}</h3>
                          <div className="rider-address-box">
                            <div className="rider-address-line">
                              <ShieldCheck size={14} /> Customer: {o.customerName || 'Accepted customer'}
                            </div>
                            <div className="rider-address-line">
                              <MapPin size={14} /> {o.customerAddress || 'Address synced after acceptance'}
                            </div>
                          </div>
                          <div className="rider-run-meta">
                            <span><WalletCards size={14} /> &#8377;{formatCurrency(o.total)}</span>
                            <span>{o.payment || 'Payment synced'}</span>
                          </div>
                          <button
                            type="button"
                            className="rider-chat-action"
                            aria-label={`Chat with customer for ${o.formattedId || o.orderId}`}
                            onClick={() => setActiveChatOrderId(o.orderId)}
                          >
                            <MessageSquare size={16} /> Message customer
                          </button>
                          {renderRiderStepper(o)}
                        </div>
                      </article>
                    ))}
                    {hasMoreActiveRuns && (
                      <div className="rider-load-more">
                        <button
                          type="button"
                          className="load-more-btn"
                          onClick={() => setVisibleActiveCount(count => count + DELIVERY_LIST_PAGE_SIZE)}
                        >
                          Load more active tasks ({activeRuns.length - visibleActiveCount} left) <ChevronRight className="load-more-icon" size={16} />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </aside>
            </div>

            <section className="rider-panel" id="offer-board">
              <div className="rider-panel-head">
                <div>
                  <span className="rider-kicker"><ClipboardCheck size={15} /> Offer board</span>
                  <h2>Available runs</h2>
                  <p>{availableRuns.length} claimable offer{availableRuns.length === 1 ? '' : 's'} waiting for a rider</p>
                </div>
                <span className="rider-chip">&#8377;{formatCurrency(openPayoutEstimate)} estimate</span>
              </div>

              {availableRuns.length === 0 ? (
                <div className="rider-empty">
                  <AlertTriangle size={32} />
                  <div>
                    <strong>No open offers</strong>
                    <span>New customer orders will appear here.</span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="rider-offer-grid">
                    {visibleAvailableRuns.map((o) => (
                      <article key={o.orderId} className="rider-offer-card">
                        <div>
                          <div className="rider-card-top">
                            <span className="rider-order-id">{o.formattedId || `Order #${o.orderId}`}</span>
                            <span className="rider-status-badge offer"><span className="rider-badge-dot" /> New offer</span>
                          </div>
                          <div className="rider-offer-heading">
                            <div>
                              <span>Pickup from</span>
                              <h3>{o.restaurantName}</h3>
                            </div>
                            <div className="rider-offer-payout">
                              <span>Earn</span>
                              <strong>&#8377;45</strong>
                            </div>
                          </div>
                          <div className="rider-address-box">
                            <div className="rider-address-line">
                              <MapPin size={14} /> Customer details unlock after acceptance
                            </div>
                            <div className="rider-address-line">
                              <Clock size={14} /> Ready to claim now
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={actionLoading === o.orderId}
                          onClick={() => handleClaimRun(o.orderId)}
                          className="rider-accept-run"
                          aria-label={`Accept run ${o.formattedId || o.orderId}`}
                        >
                          {actionLoading === o.orderId ? (
                            <Loader size={16} className="spin" />
                          ) : (
                            <><ClipboardCheck size={16} /> Accept run <ArrowUpRight size={16} /></>
                          )}
                        </button>
                      </article>
                    ))}
                  </div>
                  {hasMoreAvailableRuns && (
                    <div className="rider-load-more">
                      <button
                        type="button"
                        className="load-more-btn"
                        onClick={() => setVisibleAvailableCount(count => count + DELIVERY_LIST_PAGE_SIZE)}
                      >
                        Load more available runs ({availableRuns.length - visibleAvailableCount} left) <ChevronRight className="load-more-icon" size={16} />
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {activeTab === 'earnings' && (
          <div className="rider-earnings-view fade-in">
            <section className="rider-earnings-hero" aria-labelledby="earnings-overview-title">
              <div>
                <span className="rider-kicker"><TrendingUp size={15} /> Payout overview</span>
                <h2 id="earnings-overview-title">&#8377;{formatCurrency(data?.totalEarnings)}</h2>
                <p>Total earnings across {data?.completedCount ?? 0} completed deliver{(data?.completedCount ?? 0) === 1 ? 'y' : 'ies'}.</p>
              </div>
              <div className="rider-earnings-hero-stats">
                <div>
                  <span>Today</span>
                  <strong>&#8377;{formatCurrency(dailyEarningsEntries[0]?.[1])}</strong>
                </div>
                <div>
                  <span>Open potential</span>
                  <strong>&#8377;{formatCurrency(openPayoutEstimate)}</strong>
                </div>
              </div>
            </section>

            <section className="rider-earnings-grid">
              <article className="rider-earnings-card">
                <div className="rider-earnings-card-head">
                  <span><CalendarDays size={19} /></span>
                  <div><small>Recent activity</small><h3>Daily payouts</h3></div>
                </div>
                {dailyEarningsEntries.length > 0 ? (
                  <div className="rider-payout-list">
                    {dailyEarningsEntries.map(([date, amt]) => (
                      <div key={date} className="rider-payout-row">
                        <span>{date}</span>
                        <strong>&#8377;{formatCurrency(amt)}</strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rider-empty">
                    <strong>No daily payouts</strong>
                    <span>Completed trip earnings will appear here.</span>
                  </div>
                )}
              </article>

              <article className="rider-earnings-card">
                <div className="rider-earnings-card-head">
                  <span><WalletCards size={19} /></span>
                  <div><small>Settlement view</small><h3>Weekly payouts</h3></div>
                </div>
                {weeklyEarningsEntries.length > 0 ? (
                  <div className="rider-payout-list">
                    {weeklyEarningsEntries.map(([week, amt]) => (
                      <div key={week} className="rider-payout-row">
                        <span>Week #{String(week).substring(6)} ({String(week).substring(0, 4)})</span>
                        <strong>&#8377;{formatCurrency(amt)}</strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rider-empty">
                    <strong>No weekly payouts</strong>
                    <span>Weekly settlement history will appear here.</span>
                  </div>
                )}
              </article>

              <article className="rider-earnings-card">
                <div className="rider-earnings-card-head">
                  <span><PackageCheck size={19} /></span>
                  <div><small>At a glance</small><h3>Delivery summary</h3></div>
                </div>
                <div className="rider-payout-list">
                  <div className="rider-payout-row">
                    <span>Completed trips</span>
                    <strong>{data?.completedCount ?? 0}</strong>
                  </div>
                  <div className="rider-payout-row">
                    <span>Total earnings</span>
                    <strong>&#8377;{formatCurrency(data?.totalEarnings)}</strong>
                  </div>
                  <div className="rider-payout-row">
                    <span>Open offer estimate</span>
                    <strong>&#8377;{formatCurrency(openPayoutEstimate)}</strong>
                  </div>
                </div>
              </article>
            </section>

            <section className="rider-panel">
              <div className="rider-history-head">
                <div>
                  <span className="rider-kicker"><ShieldCheck size={15} /> Rider earnings</span>
                  <h2>Payout center</h2>
                </div>
                <label className="rider-search-wrap">
                  <Search size={17} aria-hidden="true" />
                  <span className="sr-only">Search completed trips</span>
                  <input
                    type="text"
                    placeholder="Search completed trips..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="rider-search"
                  />
                </label>
              </div>

              {completedRuns.length === 0 ? (
                <div className="rider-empty">
                  <PackageCheck size={32} />
                  <div>
                    <strong>No completed trips yet</strong>
                    <span>Your completed delivery logs will show up here.</span>
                  </div>
                </div>
              ) : filteredCompletedRuns.length === 0 ? (
                <div className="rider-empty">
                  <AlertTriangle size={32} />
                  <div>
                    <strong>No matching trips</strong>
                    <span>Try another trip ID, restaurant, or date.</span>
                  </div>
                </div>
              ) : (
                <div className="rider-table-wrap">
                  <table className="rider-trip-table">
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
                      {filteredCompletedRuns.map((o) => (
                        <React.Fragment key={o.orderId}>
                          <tr>
                            <td style={{ fontWeight: 900 }}>{o.formattedId}</td>
                            <td>{o.completedAt || 'N/A'}</td>
                            <td>{o.restaurantName}</td>
                            <td>{o.customerAddress}</td>
                            <td style={{ fontWeight: 900, color: '#15803d' }}>&#8377;{formatCurrency((o.payoutBreakdown?.totalCommission) ?? 45.00)}</td>
                            <td>
                              <button
                                type="button"
                                onClick={() => setExpandedOrders(prev => ({ ...prev, [o.orderId]: !prev[o.orderId] }))}
                                className="rider-breakdown-btn"
                              >
                                {expandedOrders[o.orderId] ? 'Hide breakdown' : 'View breakdown'}
                              </button>
                            </td>
                          </tr>
                          {expandedOrders[o.orderId] && (
                            <tr className="rider-breakdown-row">
                              <td colSpan="6">
                                <div className="rider-breakdown-grid">
                                  <div>
                                    <span>Base payout fare</span>
                                    <strong>&#8377;{formatCurrency((o.payoutBreakdown?.baseFare) ?? 30.00)}</strong>
                                  </div>
                                  <div>
                                    <span>Distance incentive</span>
                                    <strong>&#8377;{formatCurrency((o.payoutBreakdown?.distanceIncentive) ?? 10.00)}</strong>
                                  </div>
                                  <div>
                                    <span>Peak hours surge</span>
                                    <strong>&#8377;{formatCurrency((o.payoutBreakdown?.surgeIncentive) ?? 5.00)}</strong>
                                  </div>
                                  <div>
                                    <span>Total earnings</span>
                                    <strong>&#8377;{formatCurrency((o.payoutBreakdown?.totalCommission) ?? 45.00)}</strong>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {activeChatOrderId && (
        <ChatWidget
          key={activeChatOrderId}
          type="order"
          targetId={activeChatOrderId}
          userId={user?.userID || user?.userId}
          userName={user?.userName || user?.username}
          receiverId={activeRuns.find(a => a.orderId === activeChatOrderId)?.customerId || 0}
          initialOpen={true}
          onClose={() => setActiveChatOrderId(null)}
        />
      )}
    </>
  );
};

export default DeliveryDashboard;
