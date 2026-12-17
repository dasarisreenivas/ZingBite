import { useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import ZingBiteInlineLoader from '../components/loader/ZingBiteInlineLoader';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  Check,
  CheckCircle,
  ChevronRight,
  Clock3,
  Database,
  FileCheck2,
  FileText,
  Gauge,
  IndianRupee,
  Loader,
  LogOut,
  MessageSquare,
  Network,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Store,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import ChatWidget from '../components/ChatWidget';
import RiderApplicationRow from '../components/RiderApplicationRow';
import SortDropdown from '../components/SortDropdown';
import Pagination6 from '../components/ui/Pagination6';
import { AnimatedSearchBar } from '../components/ui/AnimatedSearchBar';
import { Avatar } from '../components/ui';
import { AuthContext } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import useSSE from '../hooks/useSSE';
import '../styles/admin-portal.css';

const ADMIN_LIST_PAGE_SIZE = 6;

const POPULAR_SEARCH_COLORS = [
  'var(--search-ring-1)',
  'var(--search-ring-2)',
  'var(--search-ring-3)',
  'var(--search-ring-4)',
  'var(--search-ring-5)',
  'var(--search-ring-6)',
  'var(--search-ring-7)',
  'var(--search-ring-8)',
  'var(--search-ring-9)',
  'var(--search-ring-10)'
];

const ADMIN_TABS = [
  { id: 'metrics', label: 'Overview', icon: Gauge },
  { id: 'requests', label: 'Restaurants', icon: Store },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'applications', label: 'Hiring', icon: Briefcase },
  { id: 'ai-security', label: 'Security', icon: Shield }
];

const ROLE_OPTIONS = [
  { value: 'customer', label: 'Customer', description: 'Standard ordering account', icon: Users },
  { value: 'delivery_partner', label: 'Delivery Partner', description: 'Rider and delivery access', icon: UserCheck },
  { value: 'restaurant_admin', label: 'Restaurant Admin', description: 'Restaurant management access', icon: Store },
  { value: 'super_admin', label: 'Super Admin', description: 'Full system access', icon: Shield }
];

const APPLICATION_STATUS_OPTIONS = [
  { value: 'Applied', label: 'Applied', description: 'Application received', icon: FileText },
  { value: 'Interview Scheduled', label: 'Interview Scheduled', description: 'Interview is arranged', icon: Clock3 },
  { value: 'Offer Extended', label: 'Offer Extended', description: 'Offer sent to candidate', icon: CheckCircle },
  { value: 'Rejected', label: 'Rejected', description: 'Application declined', icon: X }
];

const normalizeText = (value) => String(value ?? '').toLowerCase();

const statusClassName = (value) => (
  normalizeText(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'unknown'
);

const asNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatNumber = (value) => new Intl.NumberFormat('en-IN').format(asNumber(value));

const formatCurrency = (value) => (
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2
  }).format(asNumber(value))
);

const formatCompactCurrency = (value) => (
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    notation: 'compact',
    maximumFractionDigits: 2
  }).format(asNumber(value))
);

const formatPercentage = (value) => `${new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 1
}).format(value)}%`;

export const buildPopularSearchRingData = (items = []) => {
  const normalizedItems = (Array.isArray(items) ? items : []).map((item, index) => ({
    query: String(item?.query ?? '').trim() || 'Unknown search',
    value: Math.max(0, asNumber(item?.count)),
    color: POPULAR_SEARCH_COLORS[index % POPULAR_SEARCH_COLORS.length]
  }));
  const total = normalizedItems.reduce((sum, item) => sum + item.value, 0);
  let offset = 0;

  return normalizedItems.map((item) => {
    const percentage = total > 0 ? (item.value / total) * 100 : 0;
    const ringItem = { ...item, percentage, offset };
    offset += percentage;
    return ringItem;
  });
};

const percentWidth = (value) => `${Math.max(0, Math.min(asNumber(value), 100))}%`;

const getUserId = (targetUser) => targetUser?.userID ?? targetUser?.userId ?? targetUser?.id;

function StatusBadge({ value, children }) {
  const label = children ?? value ?? 'Unknown';
  return (
    <span className={`status-badge status-${statusClassName(label)}`}>
      {label}
    </span>
  );
}

function EmptyState({ icon: Icon = CheckCircle, title, message }) {
  return (
    <div className="admin-empty-state">
      <Icon size={28} aria-hidden="true" />
      <h3>{title}</h3>
      <p>{message}</p>
    </div>
  );
}

function LoadMoreButton({ children, onClick }) {
  return (
    <div className="admin-load-more">
      <button type="button" className="admin-secondary-button" onClick={onClick}>
        {children}
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

function SectionHeader({ eyebrow, title, description, action }) {
  return (
    <div className="admin-section-header">
      <div>
        {eyebrow && <span className="admin-eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

function AdminField({ id, label, children }) {
  return (
    <div className="admin-field">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

function PopularSearchesRing({ searches }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const ringData = useMemo(() => buildPopularSearchRingData(searches), [searches]);
  const total = ringData.reduce((sum, item) => sum + item.value, 0);
  const activeItem = hoveredIndex === null ? null : ringData[hoveredIndex];

  return (
    <div className="admin-popular-searches">
      <figure
        className="admin-search-ring-figure"
        onMouseLeave={() => setHoveredIndex(null)}
      >
        <svg
          className="admin-search-ring"
          viewBox="0 0 180 180"
          role="img"
          aria-labelledby="popular-search-ring-title popular-search-ring-description"
        >
          <title id="popular-search-ring-title">Popular search distribution</title>
          <desc id="popular-search-ring-description">
            Search volume split across the most popular customer queries.
          </desc>
          <circle className="admin-search-ring-track" cx="90" cy="90" r="64" pathLength="100" />
          {ringData.map((item, index) => {
            const gap = Math.min(1.4, item.percentage * 0.2);
            const segmentLength = Math.max(0, item.percentage - gap);
            const isActive = hoveredIndex === index;
            const isMuted = hoveredIndex !== null && !isActive;

            return (
              <circle
                className={`admin-search-ring-segment${isActive ? ' is-active' : ''}${isMuted ? ' is-muted' : ''}`}
                key={`${item.query}-${index}`}
                cx="90"
                cy="90"
                r="64"
                pathLength="100"
                stroke={item.color}
                strokeDashoffset={-item.offset}
                strokeDasharray={`${segmentLength} ${100 - segmentLength}`}
                style={{ '--segment-delay': `${index * 35}ms` }}
                onMouseEnter={() => setHoveredIndex(index)}
                onClick={() => setHoveredIndex(index)}
              />
            );
          })}
        </svg>
        <div className="admin-search-ring-center" aria-hidden="true">
          <strong>{formatNumber(activeItem?.value ?? total)}</strong>
          <span title={activeItem?.query}>{activeItem?.query ?? 'Searches'}</span>
          <small>
            {activeItem ? formatPercentage(activeItem.percentage) : `${ringData.length} ranked terms`}
          </small>
        </div>
      </figure>

      <ol className="admin-search-legend" aria-label="Popular search terms">
        {ringData.map((item, index) => {
          const isActive = hoveredIndex === index;
          const isMuted = hoveredIndex !== null && !isActive;

          return (
            <li
              key={`${item.query}-${index}`}
              style={{ '--legend-delay': `${80 + index * 30}ms` }}
            >
              <button
                type="button"
                className={`admin-search-legend-item${isActive ? ' is-active' : ''}${isMuted ? ' is-muted' : ''}`}
                style={{ '--ring-color': item.color }}
                aria-pressed={isActive}
                onMouseEnter={() => setHoveredIndex(index)}
                onMouseLeave={(event) => {
                  if (event.currentTarget !== document.activeElement) setHoveredIndex(null);
                }}
                onFocus={() => setHoveredIndex(index)}
                onBlur={() => setHoveredIndex(null)}
                onClick={() => setHoveredIndex(index)}
              >
                <span className="admin-search-legend-marker" aria-hidden="true" />
                <span className="admin-search-legend-label" title={item.query}>{item.query}</span>
                <span className="admin-search-legend-value">
                  <strong>{formatNumber(item.value)}</strong>
                  <small>{formatPercentage(item.percentage)}</small>
                </span>
                <span className="admin-search-legend-progress" aria-hidden="true">
                  <span
                    style={{
                      '--progress-scale': item.percentage / 100,
                      '--progress-delay': `${120 + index * 35}ms`
                    }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const SuperAdminDashboard = () => {
  const { user, logout, loading: authLoading } = useContext(AuthContext);
  const navigate = useNavigate();
  const { showAlert } = useModal();

  const [activeTab, setActiveTab] = useState('metrics');
  const [data, setData] = useState({
    userCount: 0,
    restaurantCount: 0,
    orderCount: 0,
    totalRevenue: 0,
    users: [],
    applications: [],
    restaurantRequests: [],
    jobs: []
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [anomalies, setAnomalies] = useState([]);
  const [anomaliesLoading, setAnomaliesLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);
  const [activeChatAppId, setActiveChatAppId] = useState(null);
  const [visiblePendingCount, setVisiblePendingCount] = useState(ADMIN_LIST_PAGE_SIZE);
  const [reviewedPage, setReviewedPage] = useState(1);
  const [userPage, setUserPage] = useState(1);
  const [riderAppPage, setRiderAppPage] = useState(1);
  const [generalAppPage, setGeneralAppPage] = useState(1);
  const [jobPage, setJobPage] = useState(1);
  const [reviewedSearch, setReviewedSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [riderSearch, setRiderSearch] = useState('');
  const [generalSearch, setGeneralSearch] = useState('');
  const [jobSearch, setJobSearch] = useState('');
  const [restaurantForm, setRestaurantForm] = useState({
    name: '',
    cuisine: '',
    address: '',
    deliveryTime: '',
    imagePath: ''
  });
  const [jobForm, setJobForm] = useState({
    title: '',
    department: '',
    location: '',
    description: ''
  });
  const [submittingRest, setSubmittingRest] = useState(false);
  const [submittingJob, setSubmittingJob] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [showForms, setShowForms] = useState(false);

  useEffect(() => {
    setReviewedPage(1);
  }, [reviewedSearch]);

  useEffect(() => {
    setUserPage(1);
  }, [userSearch]);

  useEffect(() => {
    setRiderAppPage(1);
  }, [riderSearch]);

  useEffect(() => {
    setGeneralAppPage(1);
  }, [generalSearch]);

  useEffect(() => {
    setJobPage(1);
  }, [jobSearch]);

  const fetchAnalyticsData = async () => {
    try {
      setAnalyticsLoading(true);
      const res = await axios.get('/api/analytics');
      setAnalytics(res.data);
    } catch (err) {
      console.error('Failed to fetch analytics', err);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const fetchAdminData = async (isBackground = false) => {
    try {
      const res = await axios.get('/api/super-admin');
      setData(res.data);
      if (!isBackground) setError(null);
    } catch (err) {
      console.error(err);
      if (!isBackground) {
        setError(err.response?.data?.error || 'Access denied or failed to load super admin stats.');
      }
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  const fetchAnomalies = async () => {
    try {
      setAnomaliesLoading(true);
      const res = await axios.get('/api/ai/super-admin/anomaly');
      setAnomalies(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to load anomalies:', err);
    } finally {
      setAnomaliesLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/login?redirect=/admin');
      return;
    }
    fetchAdminData(false);
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (activeTab === 'metrics') {
      fetchAnalyticsData();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'ai-security') {
      fetchAnomalies();
    }
  }, [activeTab]);

  useEffect(() => {
    setUserPage(1);
  }, [userSearch]);

  const ssePath = window.location.pathname.startsWith('/zingbite')
    ? '/zingbite/api/stream?topic=admin_requests'
    : '/api/stream?topic=admin_requests';

  useSSE(user ? ssePath : null, (event) => {
    try {
      const payload = JSON.parse(event.data);

      if (payload && payload.event === 'new_request') {
        try {
          const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-84.wav');
          audio.volume = 0.5;
          Promise.resolve(audio.play()).catch((audioErr) => {
            console.info('Admin notification audio could not play.', audioErr);
          });
        } catch (audioErr) {
          console.info('Admin notification audio could not play.', audioErr);
        }
      }

      fetchAdminData(true);
    } catch (err) {
      console.error('[ZingBite SSE] Error on admin stream message:', err);
    }
  }, { enabled: !!user });

  const pendingRequests = useMemo(
    () => (data.restaurantRequests || []).filter((request) => request.status === 'Pending'),
    [data.restaurantRequests]
  );
  const reviewedRequests = useMemo(
    () => (data.restaurantRequests || []).filter((request) => request.status !== 'Pending'),
    [data.restaurantRequests]
  );
  const riderApps = useMemo(
    () => (data.applications || []).filter((app) => app.jobTitle === 'Delivery Rider'),
    [data.applications]
  );
  const generalApps = useMemo(
    () => (data.applications || []).filter((app) => app.jobTitle !== 'Delivery Rider'),
    [data.applications]
  );

  const filteredReviewedRequests = useMemo(() => {
    const query = normalizeText(reviewedSearch).trim();
    if (!query) return reviewedRequests;
    return reviewedRequests.filter((req) => (
      [req.restaurantName, req.ownerName, req.contactPhone, req.contactEmail, req.city, req.address, req.cuisineType, req.status]
        .some((val) => normalizeText(val).includes(query))
    ));
  }, [reviewedRequests, reviewedSearch]);

  const filteredUsers = useMemo(() => {
    const query = normalizeText(userSearch).trim();
    if (!query) return data.users || [];
    return (data.users || []).filter((targetUser) => {
      const values = [
        getUserId(targetUser),
        targetUser.userName,
        targetUser.username,
        targetUser.email,
        targetUser.phoneNumber,
        targetUser.role,
        targetUser.riderStatus
      ];
      return values.some((value) => normalizeText(value).includes(query));
    });
  }, [data.users, userSearch]);

  const filteredRiderApps = useMemo(() => {
    const query = normalizeText(riderSearch).trim();
    if (!query) return riderApps;
    return riderApps.filter((app) => (
      [app.candidateName, app.email, app.phone, app.status, app.riderStatus]
        .some((value) => normalizeText(value).includes(query))
    ));
  }, [riderSearch, riderApps]);

  const filteredGeneralApps = useMemo(() => {
    const query = normalizeText(generalSearch).trim();
    if (!query) return generalApps;
    return generalApps.filter((app) => (
      [app.candidateName, app.email, app.phone, app.jobTitle, app.status]
        .some((value) => normalizeText(value).includes(query))
    ));
  }, [generalSearch, generalApps]);

  const jobsList = data?.jobs || [];
  const filteredJobs = useMemo(() => {
    const query = normalizeText(jobSearch).trim();
    if (!query) return jobsList;
    return jobsList.filter((job) => (
      [job.title, job.department, job.location, job.closed ? 'Closed' : 'Open']
        .some((val) => normalizeText(val).includes(query))
    ));
  }, [jobsList, jobSearch]);

  const reviewedTotalPages = Math.ceil(filteredReviewedRequests.length / ADMIN_LIST_PAGE_SIZE) || 1;
  const userTotalPages = Math.ceil(filteredUsers.length / ADMIN_LIST_PAGE_SIZE) || 1;
  const riderAppTotalPages = Math.ceil(filteredRiderApps.length / ADMIN_LIST_PAGE_SIZE) || 1;
  const generalAppTotalPages = Math.ceil(filteredGeneralApps.length / ADMIN_LIST_PAGE_SIZE) || 1;
  const jobTotalPages = Math.ceil(filteredJobs.length / ADMIN_LIST_PAGE_SIZE) || 1;

  const visiblePendingRequests = useMemo(
    () => pendingRequests.slice(0, visiblePendingCount),
    [pendingRequests, visiblePendingCount]
  );
  const visibleReviewedRequests = useMemo(
    () => filteredReviewedRequests.slice((reviewedPage - 1) * ADMIN_LIST_PAGE_SIZE, reviewedPage * ADMIN_LIST_PAGE_SIZE),
    [filteredReviewedRequests, reviewedPage]
  );
  const visibleUsers = useMemo(
    () => filteredUsers.slice((userPage - 1) * ADMIN_LIST_PAGE_SIZE, userPage * ADMIN_LIST_PAGE_SIZE),
    [filteredUsers, userPage]
  );
  const visibleRiderApps = useMemo(
    () => filteredRiderApps.slice((riderAppPage - 1) * ADMIN_LIST_PAGE_SIZE, riderAppPage * ADMIN_LIST_PAGE_SIZE),
    [filteredRiderApps, riderAppPage]
  );
  const visibleGeneralApps = useMemo(
    () => filteredGeneralApps.slice((generalAppPage - 1) * ADMIN_LIST_PAGE_SIZE, generalAppPage * ADMIN_LIST_PAGE_SIZE),
    [filteredGeneralApps, generalAppPage]
  );
  const visibleJobs = useMemo(
    () => filteredJobs.slice((jobPage - 1) * ADMIN_LIST_PAGE_SIZE, jobPage * ADMIN_LIST_PAGE_SIZE),
    [filteredJobs, jobPage]
  );

  const hasMorePendingRequests = visiblePendingCount < pendingRequests.length;

  const pendingRiderReviews = riderApps.filter((app) => (app.riderStatus || 'Pending') !== 'Active').length;
  const operationsQueueCount = pendingRequests.length + pendingRiderReviews + anomalies.length;
  const operatorName = user?.userName || user?.username || user?.email || 'Admin';

  const kpiCards = [
    {
      label: 'Active users',
      value: formatNumber(data?.userCount),
      detail: `${filteredUsers.length} listed`,
      icon: Users,
      tone: 'red'
    },
    {
      label: 'Restaurants',
      value: formatNumber(data?.restaurantCount),
      detail: `${pendingRequests.length} awaiting review`,
      icon: Store,
      tone: 'blue'
    },
    {
      label: 'Orders',
      value: formatNumber(data?.orderCount),
      detail: 'Lifecycle volume',
      icon: ShoppingBag,
      tone: 'green'
    },
    {
      label: 'Gross revenue',
      value: formatCompactCurrency(data?.totalRevenue),
      detail: 'Booked platform total',
      icon: IndianRupee,
      tone: 'gold'
    }
  ];

  const refreshActiveView = () => {
    fetchAdminData(true);
    if (activeTab === 'metrics') fetchAnalyticsData();
    if (activeTab === 'ai-security') fetchAnomalies();
  };

  const handleUpdateRiderStatus = async (userId, riderStatus) => {
    setActionLoading(`rider-${userId}`);
    try {
      await axios.post('/api/super-admin', {
        action: 'changeRiderStatus',
        userId,
        riderStatus
      });
      await fetchAdminData(true);
      showAlert('Rider status updated successfully.', 'success');
    } catch {
      showAlert('Failed to update rider status.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleChangeRole = async (targetUserId, newRole) => {
    setActionLoading(`role-${targetUserId}`);
    try {
      await axios.post('/api/super-admin', {
        action: 'changeUserRole',
        userId: targetUserId,
        role: newRole
      });
      await fetchAdminData(true);
      showAlert('User role updated successfully.', 'success');
    } catch {
      showAlert('Failed to update user role.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleBlockUser = async (targetUserId) => {
    setActionLoading(`block-${targetUserId}`);
    try {
      await axios.post('/api/super-admin', {
        action: 'toggleBlockUser',
        userId: targetUserId
      });
      showAlert('User status updated successfully.', 'success');
      await fetchAdminData(true);
    } catch {
      showAlert('Failed to update user status.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleUpdateAppStatus = async (appId, newStatus) => {
    setActionLoading(`app-${appId}`);
    try {
      await axios.post('/api/super-admin', {
        action: 'updateApplicationStatus',
        appId,
        status: newStatus
      });
      await fetchAdminData(true);
      showAlert('Application status updated successfully.', 'success');
    } catch {
      showAlert('Failed to update application status.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleJobStatus = async (jobId, currentClosed) => {
    setActionLoading(`job-${jobId}`);
    try {
      await axios.post('/api/super-admin', {
        action: 'toggleJobStatus',
        jobId,
        closed: !currentClosed
      });
      await fetchAdminData(true);
      showAlert('Job status updated successfully.', 'success');
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to update job status.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleReviewRestaurant = async (requestId, decision) => {
    setActionLoading(`req-${requestId}`);
    try {
      await axios.post('/api/super-admin', {
        action: 'reviewRestaurant',
        requestId,
        status: decision
      });
      showAlert(`Restaurant request ${decision.toLowerCase()} successfully.`, 'success');
      await fetchAdminData(true);
    } catch {
      showAlert('Failed to review restaurant request.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleAddRestaurant = async (e) => {
    e.preventDefault();
    if (!restaurantForm.name || !restaurantForm.cuisine || !restaurantForm.address) {
      showAlert('Please fill out all required restaurant fields.', 'warning');
      return;
    }

    setSubmittingRest(true);
    try {
      await axios.post('/api/super-admin', {
        action: 'addRestaurant',
        name: restaurantForm.name,
        cuisine: restaurantForm.cuisine,
        address: restaurantForm.address,
        deliveryTime: restaurantForm.deliveryTime || undefined,
        imagePath: restaurantForm.imagePath || undefined
      });
      showAlert('Restaurant added successfully.', 'success');
      setRestaurantForm({ name: '', cuisine: '', address: '', deliveryTime: '', imagePath: '' });
      await fetchAdminData(true);
    } catch {
      showAlert('Failed to create restaurant.', 'error');
    } finally {
      setSubmittingRest(false);
    }
  };

  const handleAddJob = async (e) => {
    e.preventDefault();
    if (!jobForm.title || !jobForm.department || !jobForm.location || !jobForm.description) {
      showAlert('Please fill out all required job fields.', 'warning');
      return;
    }

    setSubmittingJob(true);
    try {
      await axios.post('/api/super-admin', {
        action: 'addJob',
        title: jobForm.title,
        department: jobForm.department,
        location: jobForm.location,
        description: jobForm.description
      });
      showAlert('Job listing published successfully.', 'success');
      setJobForm({ title: '', department: '', location: '', description: '' });
      await fetchAdminData(true);
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to create job posting.', 'error');
    } finally {
      setSubmittingJob(false);
    }
  };

  const handleBlockThreatAccounts = async (affectedUserIds = []) => {
    const usersToBlock = affectedUserIds.filter((id) => {
      const listedUser = (data?.users || []).find((candidate) => Number(getUserId(candidate)) === Number(id));
      return !listedUser?.blocked;
    });

    if (usersToBlock.length === 0) {
      showAlert('Threat accounts are already blocked or unavailable in the current list.', 'info');
      return;
    }

    setActionLoading(`threat-${usersToBlock.join('-')}`);
    try {
      await Promise.all(usersToBlock.map((id) => (
        axios.post('/api/super-admin', { action: 'toggleBlockUser', userId: id })
      )));
      showAlert(`${usersToBlock.length} threat account${usersToBlock.length > 1 ? 's' : ''} blocked.`, 'success');
      await fetchAdminData(true);
    } catch {
      showAlert('Failed to block every threat account.', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const renderMetricsTab = () => {
    const conversionRates = analytics?.conversionRates || {};
    const systemMetrics = analytics?.systemMetrics || {};
    const totalConnections = asNumber(systemMetrics.hikari?.totalConnections ?? 5);
    const maxConnections = asNumber(systemMetrics.hikari?.maxConnections ?? 20) || 20;
    const connectionUsage = Math.min((totalConnections / maxConnections) * 100, 100);

    const funnelSteps = [
      {
        label: 'Discovery',
        value: formatNumber(analytics?.pageViews),
        note: 'Page views',
        rate: 'Baseline',
        width: '100%'
      },
      {
        label: 'Intent',
        value: formatNumber(analytics?.cartAdditions),
        note: 'Cart additions',
        rate: `${conversionRates.pageToCart ?? 0}%`,
        width: percentWidth(conversionRates.pageToCart)
      },
      {
        label: 'Conversion',
        value: formatNumber(analytics?.ordersPlaced),
        note: 'Completed orders',
        rate: `${conversionRates.overall ?? 0}%`,
        width: percentWidth(conversionRates.overall)
      }
    ];

    return (
      <div className="admin-view-stack">
        <SectionHeader
          eyebrow="Platform telemetry"
          title="Operations Overview"
          description="Conversion, search demand, and service health in one view."
          action={(
            <button type="button" className="admin-secondary-button" onClick={fetchAnalyticsData}>
              <RefreshCw size={16} aria-hidden="true" />
              Refresh telemetry
            </button>
          )}
        />

        {analyticsLoading || !analytics ? (
          <div className="admin-panel admin-loading-panel">
            <ZingBiteInlineLoader logoSize={38} message="Assembling telemetry pipeline..." minHeight="160px" />
          </div>
        ) : (
          <div className="admin-overview-grid">
            <section className="admin-panel admin-panel-wide" aria-labelledby="conversion-funnel-title">
              <div className="admin-panel-heading">
                <div>
                  <span className="admin-eyebrow">Customer path</span>
                  <h3 id="conversion-funnel-title">Conversion Funnel</h3>
                </div>
                <StatusBadge value="Operational">Live</StatusBadge>
              </div>
              <div className="admin-funnel">
                {funnelSteps.map((step) => (
                  <div className="admin-funnel-step" key={step.label}>
                    <div className="admin-funnel-row">
                      <div>
                        <strong>{step.label}</strong>
                        <span>{step.note}</span>
                      </div>
                      <div>
                        <strong>{step.value}</strong>
                        <span>{step.rate}</span>
                      </div>
                    </div>
                    <div className="admin-progress-track">
                      <span style={{ '--progress': step.width }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="admin-panel-note">
                Cart-to-order conversion: {conversionRates.cartToOrder ?? 0}%
              </p>
            </section>

            <section className="admin-panel admin-search-panel" aria-labelledby="popular-searches-title">
              <div className="admin-panel-heading">
                <div>
                  <span className="admin-eyebrow">Demand signals</span>
                  <h3 id="popular-searches-title">Popular Searches</h3>
                </div>
                <Search size={18} aria-hidden="true" />
              </div>
              {analytics.popularSearches?.length > 0 ? (
                <PopularSearchesRing searches={analytics.popularSearches} />
              ) : (
                <EmptyState
                  icon={Search}
                  title="No search data"
                  message="Search trends will appear after customer query activity is recorded."
                />
              )}
            </section>

            <section className="admin-panel admin-panel-full" aria-labelledby="system-health-title">
              <div className="admin-panel-heading">
                <div>
                  <span className="admin-eyebrow">Runtime health</span>
                  <h3 id="system-health-title">System Metrics</h3>
                </div>
                <Activity size={18} aria-hidden="true" />
              </div>
              <div className="admin-health-grid">
                <div className="admin-health-group">
                  <div className="admin-health-title">
                    <Database size={17} aria-hidden="true" />
                    HikariCP Pool
                  </div>
                  <dl>
                    <div><dt>Active</dt><dd>{systemMetrics.hikari?.activeConnections ?? 0}</dd></div>
                    <div><dt>Idle</dt><dd>{systemMetrics.hikari?.idleConnections ?? 5}</dd></div>
                    <div><dt>Total</dt><dd>{totalConnections} / {maxConnections}</dd></div>
                    <div><dt>Awaiting</dt><dd>{systemMetrics.hikari?.threadsAwaiting ?? 0}</dd></div>
                  </dl>
                  <div className="admin-progress-track">
                    <span style={{ '--progress': `${connectionUsage}%` }} />
                  </div>
                </div>

                <div className="admin-health-group">
                  <div className="admin-health-title">
                    <Gauge size={17} aria-hidden="true" />
                    Hibernate Cache
                  </div>
                  <dl>
                    <div><dt>Hits</dt><dd>{systemMetrics.hibernate?.cacheHitCount ?? 0}</dd></div>
                    <div><dt>Misses</dt><dd>{systemMetrics.hibernate?.cacheMissCount ?? 0}</dd></div>
                    <div><dt>Sessions</dt><dd>{systemMetrics.hibernate?.sessionOpenCount ?? 0} / {systemMetrics.hibernate?.sessionCloseCount ?? 0}</dd></div>
                    <div><dt>Hit rate</dt><dd>{systemMetrics.hibernate?.cacheHitRate ?? 0}%</dd></div>
                  </dl>
                  <div className="admin-progress-track">
                    <span style={{ '--progress': percentWidth(systemMetrics.hibernate?.cacheHitRate) }} />
                  </div>
                </div>

                <div className="admin-health-group">
                  <div className="admin-health-title">
                    <Network size={17} aria-hidden="true" />
                    API Gateway
                  </div>
                  <dl>
                    <div><dt>Active IPs</dt><dd>{systemMetrics.rateLimiter?.activeIps ?? 0}</dd></div>
                    <div><dt>Requests</dt><dd>{formatNumber(systemMetrics.rateLimiter?.totalRequests)}</dd></div>
                    <div><dt>Platform</dt><dd>Operational</dd></div>
                    <div><dt>Database</dt><dd>Stable</dd></div>
                  </dl>
                  <div className="admin-progress-track">
                    <span style={{ '--progress': '100%' }} />
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        <section className="admin-panel admin-create-panel" aria-labelledby="creation-portal-title">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">Controlled creation</span>
              <h3 id="creation-portal-title">Manual Restaurant and Job Setup</h3>
            </div>
            <button
              type="button"
              className="admin-secondary-button"
              onClick={() => setShowForms((visible) => !visible)}
            >
              {showForms ? <X size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
              {showForms ? 'Close setup' : 'Open setup'}
            </button>
          </div>

          {showForms && (
            <div className="admin-form-grid">
              <form className="admin-form-panel" onSubmit={handleAddRestaurant}>
                <div className="admin-form-title">
                  <Store size={18} aria-hidden="true" />
                  <h4>Register Restaurant</h4>
                </div>
                <AdminField id="restaurant-name" label="Restaurant Name *">
                  <input
                    id="restaurant-name"
                    type="text"
                    required
                    placeholder="Royal Biryani House"
                    value={restaurantForm.name}
                    onChange={(e) => setRestaurantForm((prev) => ({ ...prev, name: e.target.value }))}
                  />
                </AdminField>
                <AdminField id="restaurant-cuisine" label="Cuisine Type *">
                  <input
                    id="restaurant-cuisine"
                    type="text"
                    required
                    placeholder="North Indian, Mughlai"
                    value={restaurantForm.cuisine}
                    onChange={(e) => setRestaurantForm((prev) => ({ ...prev, cuisine: e.target.value }))}
                  />
                </AdminField>
                <AdminField id="restaurant-address" label="Full Address *">
                  <input
                    id="restaurant-address"
                    type="text"
                    required
                    placeholder="Street, city, state"
                    value={restaurantForm.address}
                    onChange={(e) => setRestaurantForm((prev) => ({ ...prev, address: e.target.value }))}
                  />
                </AdminField>
                <div className="admin-two-column-fields">
                  <AdminField id="restaurant-delivery-time" label="Delivery Time">
                    <input
                      id="restaurant-delivery-time"
                      type="text"
                      placeholder="35 mins"
                      value={restaurantForm.deliveryTime}
                      onChange={(e) => setRestaurantForm((prev) => ({ ...prev, deliveryTime: e.target.value }))}
                    />
                  </AdminField>
                  <AdminField id="restaurant-image" label="Cover Image URL">
                    <input
                      id="restaurant-image"
                      type="url"
                      placeholder="https://..."
                      value={restaurantForm.imagePath}
                      onChange={(e) => setRestaurantForm((prev) => ({ ...prev, imagePath: e.target.value }))}
                    />
                  </AdminField>
                </div>
                <button type="submit" disabled={submittingRest} className="admin-primary-button">
                  {submittingRest ? <Loader className="spin" size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                  Add Restaurant
                </button>
              </form>

              <form className="admin-form-panel" onSubmit={handleAddJob}>
                <div className="admin-form-title">
                  <Briefcase size={18} aria-hidden="true" />
                  <h4>Publish Job Opening</h4>
                </div>
                <AdminField id="job-title" label="Job Title *">
                  <input
                    id="job-title"
                    type="text"
                    required
                    placeholder="Operations Manager"
                    value={jobForm.title}
                    onChange={(e) => setJobForm((prev) => ({ ...prev, title: e.target.value }))}
                  />
                </AdminField>
                <div className="admin-two-column-fields">
                  <AdminField id="job-department" label="Department *">
                    <input
                      id="job-department"
                      type="text"
                      required
                      placeholder="Engineering, Operations, Support"
                      value={jobForm.department}
                      onChange={(e) => setJobForm((prev) => ({ ...prev, department: e.target.value }))}
                    />
                  </AdminField>
                  <AdminField id="job-location" label="Location *">
                    <input
                      id="job-location"
                      type="text"
                      required
                      placeholder="Bangalore, KA"
                      value={jobForm.location}
                      onChange={(e) => setJobForm((prev) => ({ ...prev, location: e.target.value }))}
                    />
                  </AdminField>
                </div>
                <AdminField id="job-description" label="Job Description *">
                  <textarea
                    id="job-description"
                    required
                    rows="5"
                    placeholder="Responsibilities, skills, compensation, and operating cadence"
                    value={jobForm.description}
                    onChange={(e) => setJobForm((prev) => ({ ...prev, description: e.target.value }))}
                  />
                </AdminField>
                <button type="submit" disabled={submittingJob} className="admin-primary-button">
                  {submittingJob ? <Loader className="spin" size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                  Publish Job
                </button>
              </form>
            </div>
          )}
        </section>
      </div>
    );
  };

  const renderRequestsTab = () => (
    <div className="admin-view-stack">
      <SectionHeader
        eyebrow="Restaurant onboarding"
        title="Partner Verification Queue"
        description="License, tax, identity, and address signals before activating restaurant supply."
      />

      {pendingRequests.length === 0 ? (
        <EmptyState
          icon={CheckCircle}
          title="No pending restaurant requests"
          message="New partner onboarding requests will appear here for verification."
        />
      ) : (
        <div className="admin-request-list">
          {visiblePendingRequests.map((request, idx) => (
            <article className="admin-request-item" key={`pending-${request.id}-${request.restaurantName || ''}-${idx}`}>
              <div className="admin-request-main">
                <div>
                  <div className="admin-request-title-row">
                    <h3>{request.restaurantName}</h3>
                    <StatusBadge value="Pending verification" />
                  </div>
                  <p>{request.cuisineType || 'Cuisine unavailable'} · {request.address || 'Address unavailable'}</p>
                  <span>{request.ownerName || 'Owner unavailable'} | {request.contactEmail || 'Email unavailable'} | {request.contactPhone || 'Phone unavailable'} | {request.city || 'City unavailable'}</span>
                  <span>Submitted by partner #{request.adminId || 'N/A'} on {request.submittedDate || 'N/A'}</span>
                </div>
                <div className="admin-action-row">
                  <button
                    type="button"
                    className="admin-inline-action approve"
                    disabled={actionLoading === `req-${request.id}`}
                    onClick={() => handleReviewRestaurant(request.id, 'Approved')}
                  >
                    <Check size={15} aria-hidden="true" />
                    Approve
                  </button>
                  <button
                    type="button"
                    className="admin-inline-action danger"
                    disabled={actionLoading === `req-${request.id}`}
                    onClick={() => handleReviewRestaurant(request.id, 'Rejected')}
                  >
                    <X size={15} aria-hidden="true" />
                    Reject
                  </button>
                </div>
              </div>
              <div className="admin-doc-grid">
                <div>
                  <FileCheck2 size={16} aria-hidden="true" />
                  <span>License</span>
                  <strong>{request.licenseNo || 'Not provided'}</strong>
                </div>
                <div>
                  <FileCheck2 size={16} aria-hidden="true" />
                  <span>GST</span>
                  <strong>{request.gstNo || 'Not provided'}</strong>
                </div>
                <div>
                  <FileCheck2 size={16} aria-hidden="true" />
                  <span>Aadhaar</span>
                  <strong>{request.aadhaarNo || 'Not provided'}</strong>
                </div>
                <div>
                  <Phone size={16} aria-hidden="true" />
                  <span>Mobile</span>
                  <strong>{request.contactPhone || 'Not provided'}</strong>
                </div>
              </div>
            </article>
          ))}
          {hasMorePendingRequests && (
            <LoadMoreButton onClick={() => setVisiblePendingCount((count) => count + ADMIN_LIST_PAGE_SIZE)}>
              Load more pending requests ({pendingRequests.length - visiblePendingCount} left)
            </LoadMoreButton>
          )}
        </div>
      )}

      <div className="admin-table-panel" aria-labelledby="reviewed-requests-title">
        <div className="admin-table-header-top">
          <div className="admin-table-left-title-group">
            <h3 className="admin-table-title" id="reviewed-requests-title">Reviewed Restaurants</h3>
            <AnimatedSearchBar
              placeholder="Search reviewed..."
              value={reviewedSearch}
              onSearch={(val) => setReviewedSearch(typeof val === 'string' ? val : val?.target?.value || '')}
            />
          </div>
          <div className="admin-table-right-group">
            <StatusBadge value={`${filteredReviewedRequests.length} records`} />
          </div>
        </div>

        {filteredReviewedRequests.length === 0 ? (
          <EmptyState
            icon={Clock3}
            title={reviewedSearch ? 'No matching restaurants' : 'No reviewed requests'}
            message={reviewedSearch ? 'Try adjusting your search query.' : 'Completed restaurant reviews will create an audit trail here.'}
          />
        ) : (
          <>
            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Restaurant</th>
                    <th>Owner</th>
                    <th>Contact</th>
                    <th>City</th>
                    <th>Address</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleReviewedRequests.map((request, idx) => (
                    <tr key={`reviewed-${request.id}-${request.restaurantName || ''}-${idx}`}>
                      <td className="admin-table-td-overview">
                        <div className="admin-overview-cell">
                          <img
                            className="admin-table-thumb"
                            src={request.imagePath || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=100&auto=format&fit=crop&q=80'}
                            alt={request.restaurantName}
                            onError={(e) => { e.currentTarget.src = 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=100&auto=format&fit=crop&q=80'; }}
                          />
                          <div className="admin-overview-info">
                            <strong>{request.restaurantName}</strong>
                            <span>{request.cuisineType || 'Restaurant'} • {request.city || 'N/A'}</span>
                          </div>
                        </div>
                      </td>
                      <td>{request.ownerName || 'N/A'}</td>
                      <td>{request.contactPhone || request.contactEmail || 'N/A'}</td>
                      <td>{request.city || 'N/A'}</td>
                      <td>{request.address || 'N/A'}</td>
                      <td><StatusBadge value={request.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="admin-table-footer">
              <span>Showing <strong>{visibleReviewedRequests.length}</strong> of <strong>{filteredReviewedRequests.length}</strong> entries</span>
              {reviewedTotalPages > 1 && (
                <Pagination6
                  page={reviewedPage}
                  totalPages={reviewedTotalPages}
                  onPageChange={setReviewedPage}
                />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );

  const renderUsersTab = () => (
    <div className="admin-view-stack">
      <SectionHeader
        eyebrow="Identity and access"
        title="User Control Center"
        description="Role assignments, account blocking, and rider eligibility from one compact registry."
      />

      <div className="admin-table-panel">
        <div className="admin-table-header-top">
          <div className="admin-table-left-title-group">
            <h3 className="admin-table-title">User Accounts</h3>
            <AnimatedSearchBar
              placeholder="Search users..."
              value={userSearch}
              onSearch={(val) => setUserSearch(typeof val === 'string' ? val : val?.target?.value || '')}
            />
          </div>
          <div className="admin-table-right-group">
            <StatusBadge value={`${filteredUsers.length} users`} />
          </div>
        </div>

        {filteredUsers.length === 0 ? (
          <EmptyState
            icon={Users}
            title={userSearch ? 'No matching users' : 'No users found'}
            message={userSearch ? 'Adjust your search query to find a matching account.' : 'No registered users available.'}
          />
        ) : (
          <>
            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Contact</th>
                    <th>Account</th>
                    <th>Rider Status</th>
                    <th>Rider Actions</th>
                    <th>Role Control</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleUsers.map((targetUser, idx) => {
                    const targetUserId = getUserId(targetUser);
                    const isRider = targetUser.role === 'delivery_partner' || targetUser.riderStatus;
                    return (
                      <tr key={`user-${targetUserId}-${targetUser.email || ''}-${idx}`}>
                        <td className="admin-table-td-overview">
                          <div className="admin-overview-cell">
                            <Avatar name={targetUser.userName || targetUser.username || targetUser.email} size="sm" />
                            <div className="admin-overview-info">
                              <strong>#{targetUserId} · {targetUser.userName || targetUser.username || 'Unnamed user'}</strong>
                              <span>{targetUser.email || 'No email'}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span>{targetUser.email || 'No email'}</span>
                          <small>{targetUser.phoneNumber || 'No phone'}</small>
                        </td>
                        <td>
                          <div className="admin-account-state">
                            <StatusBadge value={targetUser.blocked ? 'Blocked' : 'Active'} />
                            <button
                              type="button"
                              className={`admin-inline-action ${targetUser.blocked ? 'approve' : 'danger'}`}
                              disabled={actionLoading === `block-${targetUserId}`}
                              onClick={() => handleToggleBlockUser(targetUserId)}
                            >
                              {actionLoading === `block-${targetUserId}` ? (
                                <Loader className="spin" size={14} aria-hidden="true" />
                              ) : targetUser.blocked ? (
                                <Check size={14} aria-hidden="true" />
                              ) : (
                                <X size={14} aria-hidden="true" />
                              )}
                              {targetUser.blocked ? 'Unblock' : 'Block'}
                            </button>
                          </div>
                        </td>
                        <td>
                          {isRider ? (
                            <StatusBadge value={targetUser.riderStatus || 'Pending'} />
                          ) : (
                            <span className="admin-muted">Not a rider</span>
                          )}
                        </td>
                        <td>
                          {isRider ? (
                            <div className="admin-action-row">
                              <button
                                type="button"
                                className="admin-inline-action approve"
                                disabled={actionLoading === `rider-${targetUserId}` || targetUser.riderStatus === 'Active'}
                                onClick={() => handleUpdateRiderStatus(targetUserId, 'Active')}
                              >
                                <Check size={14} aria-hidden="true" />
                                Approve
                              </button>
                              <button
                                type="button"
                                className="admin-inline-action danger"
                                disabled={actionLoading === `rider-${targetUserId}` || targetUser.riderStatus === 'Suspended'}
                                onClick={() => handleUpdateRiderStatus(targetUserId, 'Suspended')}
                              >
                                <X size={14} aria-hidden="true" />
                                Suspend
                              </button>
                            </div>
                          ) : (
                            <span className="admin-muted">N/A</span>
                          )}
                        </td>
                        <td>
                          <div className="admin-role-control">
                            <SortDropdown
                              fullWidth
                              value={targetUser.role || 'customer'}
                              disabled={actionLoading === `role-${targetUserId}`}
                              onChange={(newRole) => {
                                if (
                                  newRole === 'super_admin'
                                  && !window.confirm(`WARNING: Are you sure you want to promote user "${targetUser.userName || targetUser.email || targetUserId}" to Super Admin? This grants full system access.`)
                                ) {
                                  return;
                                }
                                handleChangeRole(targetUserId, newRole);
                              }}
                              options={ROLE_OPTIONS}
                              label="Role"
                              ariaLabel="Choose user role"
                              triggerAriaLabel={`Role for ${targetUser.userName || targetUser.email || targetUserId}`}
                              icon={Users}
                            />
                            {actionLoading === `role-${targetUserId}` && (
                              <Loader className="spin" size={15} aria-hidden="true" />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="admin-table-footer">
              <span>Showing <strong>{visibleUsers.length}</strong> of <strong>{filteredUsers.length}</strong> entries</span>
              {userTotalPages > 1 && (
                <Pagination6
                  page={userPage}
                  totalPages={userTotalPages}
                  onPageChange={setUserPage}
                />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );

  const renderApplicationsTab = () => (
    <div className="admin-view-stack">
      <SectionHeader
        eyebrow="People operations"
        title="Application Review"
        description="Delivery rider onboarding and general career candidates with chat history close at hand."
      />

      <div className="admin-table-panel" aria-labelledby="rider-applications-title">
        <div className="admin-table-header-top">
          <div className="admin-table-left-title-group">
            <h3 className="admin-table-title" id="rider-applications-title">Rider Onboarding Queue</h3>
            <AnimatedSearchBar
              placeholder="Search riders..."
              value={riderSearch}
              onSearch={(val) => setRiderSearch(typeof val === 'string' ? val : val?.target?.value || '')}
            />
          </div>
          <div className="admin-table-right-group">
            <StatusBadge value={`${filteredRiderApps.length} riders`} />
          </div>
        </div>

        {filteredRiderApps.length === 0 ? (
          <EmptyState
            icon={UserCheck}
            title={riderSearch ? 'No matching rider applications' : 'No rider applications'}
            message={riderSearch ? 'Adjust your search query to find a matching applicant.' : 'Delivery rider applications will appear here.'}
          />
        ) : (
          <>
            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th>Contact</th>
                    <th>Applied</th>
                    <th>Resume</th>
                    <th>Chat</th>
                    <th>Status</th>
                    <th>Rider Status</th>
                    <th>Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRiderApps.map((app, idx) => (
                    <RiderApplicationRow
                      key={`rider-${app.id}-${app.userId || ''}-${idx}`}
                      app={app}
                      actionLoading={actionLoading}
                      onChat={setActiveChatAppId}
                      onUpdateStatus={handleUpdateAppStatus}
                      onUpdateRiderStatus={handleUpdateRiderStatus}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="admin-table-footer">
              <span>Showing <strong>{visibleRiderApps.length}</strong> of <strong>{filteredRiderApps.length}</strong> entries</span>
              {riderAppTotalPages > 1 && (
                <Pagination6
                  page={riderAppPage}
                  totalPages={riderAppTotalPages}
                  onPageChange={setRiderAppPage}
                />
              )}
            </div>
          </>
        )}
      </div>

      <div className="admin-table-panel" aria-labelledby="general-applications-title" style={{ marginTop: '24px' }}>
        <div className="admin-table-header-top">
          <div className="admin-table-left-title-group">
            <h3 className="admin-table-title" id="general-applications-title">General Career Applications</h3>
            <AnimatedSearchBar
              placeholder="Search applications..."
              value={generalSearch}
              onSearch={(val) => setGeneralSearch(typeof val === 'string' ? val : val?.target?.value || '')}
            />
          </div>
          <div className="admin-table-right-group">
            <StatusBadge value={`${filteredGeneralApps.length} candidates`} />
          </div>
        </div>

        {filteredGeneralApps.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title={generalSearch ? 'No matching general applications' : 'No general applications'}
            message={generalSearch ? 'Adjust your search query to find a matching candidate.' : 'General career applications will appear here.'}
          />
        ) : (
          <>
            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th>Target Role</th>
                    <th>Contact</th>
                    <th>Applied</th>
                    <th>Resume</th>
                    <th>Chat</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleGeneralApps.map((app, idx) => (
                    <tr key={`general-${app.id}-${app.userId || ''}-${idx}`}>
                      <td className="admin-table-td-overview">
                        <div className="admin-overview-cell">
                          <Avatar name={app.candidateName} size="sm" />
                          <div className="admin-overview-info">
                            <strong>{app.candidateName}</strong>
                            <span>{app.email}</span>
                          </div>
                        </div>
                      </td>
                      <td>{app.jobTitle}</td>
                      <td>
                        <span>{app.email}</span>
                        <small>{app.phone}</small>
                      </td>
                      <td>{app.appliedDate || 'N/A'}</td>
                      <td>
                        {app.resumeUrl ? (
                          <a className="admin-link-action" href={app.resumeUrl} target="_blank" rel="noreferrer">
                            <FileText size={14} aria-hidden="true" />
                            Resume
                          </a>
                        ) : (
                          <span className="admin-muted">No file</span>
                        )}
                      </td>
                      <td>
                        <button type="button" className="admin-inline-action neutral" onClick={() => setActiveChatAppId(app.id)}>
                          <MessageSquare size={14} aria-hidden="true" />
                          Chat
                        </button>
                      </td>
                      <td>
                        <div className="admin-role-control">
                          <SortDropdown
                            fullWidth
                            value={app.status || 'Applied'}
                            disabled={actionLoading === `app-${app.id}`}
                            onChange={(status) => handleUpdateAppStatus(app.id, status)}
                            options={APPLICATION_STATUS_OPTIONS}
                            label="Status"
                            ariaLabel="Choose application status"
                            triggerAriaLabel={`Application status for ${app.candidateName || app.email || app.id}`}
                            icon={Briefcase}
                          />
                          {actionLoading === `app-${app.id}` && (
                            <Loader className="spin" size={15} aria-hidden="true" />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="admin-table-footer">
              <span>Showing <strong>{visibleGeneralApps.length}</strong> of <strong>{filteredGeneralApps.length}</strong> entries</span>
              {generalAppTotalPages > 1 && (
                <Pagination6
                  page={generalAppPage}
                  totalPages={generalAppTotalPages}
                  onPageChange={setGeneralAppPage}
                />
              )}
            </div>
          </>
        )}
      </div>

      <div className="admin-table-panel" aria-labelledby="manage-jobs-title" style={{ marginTop: '24px' }}>
        <div className="admin-table-header-top">
          <div className="admin-table-left-title-group">
            <h3 className="admin-table-title" id="manage-jobs-title">Manage Job Openings</h3>
            <AnimatedSearchBar
              placeholder="Search jobs..."
              value={jobSearch}
              onSearch={(val) => setJobSearch(typeof val === 'string' ? val : val?.target?.value || '')}
            />
          </div>
          <div className="admin-table-right-group">
            <StatusBadge value={`${filteredJobs.length} positions`} />
          </div>
        </div>

        {filteredJobs.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title={jobSearch ? 'No matching jobs' : 'No jobs published'}
            message={jobSearch ? 'Adjust your search query to find a matching position.' : 'Job postings will appear here once created.'}
          />
        ) : (
          <>
            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Job Title</th>
                    <th>Department</th>
                    <th>Location</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleJobs.map((job) => (
                    <tr key={`job-${job.id}`}>
                      <td className="admin-table-td-overview">
                        <div className="admin-overview-cell">
                          <div className="admin-job-icon-box">
                            <Briefcase size={16} />
                          </div>
                          <div className="admin-overview-info">
                            <strong>{job.title}</strong>
                            <span>{job.department} • {job.location}</span>
                          </div>
                        </div>
                      </td>
                      <td>{job.department}</td>
                      <td>{job.location}</td>
                      <td>
                        <span className={`status-badge ${job.closed ? 'rejected' : 'applied'}`}>
                          {job.closed ? 'Closed' : 'Open'}
                        </span>
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          className={`admin-inline-action ${job.closed ? 'neutral' : 'danger'}`}
                          disabled={actionLoading === `job-${job.id}`}
                          onClick={() => handleToggleJobStatus(job.id, job.closed)}
                          style={{ padding: '6px 12px', fontSize: '0.85rem' }}
                        >
                          {actionLoading === `job-${job.id}` ? (
                            <Loader className="spin" size={14} />
                          ) : job.closed ? (
                            'Open Position'
                          ) : (
                            'Close Position'
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="admin-table-footer">
              <span>Showing <strong>{visibleJobs.length}</strong> of <strong>{filteredJobs.length}</strong> entries</span>
              {jobTotalPages > 1 && (
                <Pagination6
                  page={jobPage}
                  totalPages={jobTotalPages}
                  onPageChange={setJobPage}
                />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );

  const renderSecurityTab = () => (
    <div className="admin-view-stack">
      <SectionHeader
        eyebrow="Risk operations"
        title="AI Security Console"
        description="Coordinate clustering and account-pattern signals for coupon abuse and sybil prevention."
        action={(
          <button type="button" className="admin-secondary-button" onClick={fetchAnomalies}>
            <RefreshCw size={16} aria-hidden="true" />
            Refresh threats
          </button>
        )}
      />

      {anomaliesLoading ? (
        <div className="admin-panel admin-loading-panel">
          <ZingBiteInlineLoader logoSize={38} message="Scanning account-location anomalies..." minHeight="160px" />
        </div>
      ) : anomalies.length === 0 ? (
        <EmptyState
          icon={CheckCircle}
          title="No security threats detected"
          message="Recent customer accounts currently map to unique location patterns."
        />
      ) : (
        <div className="admin-threat-list">
          {anomalies.map((anomaly, idx) => {
            const affectedIds = anomaly.affectedUserIds || [];
            const threatActionKey = `threat-${affectedIds.join('-')}`;
            return (
              <article className="admin-threat-item" key={`${anomaly.description || 'threat'}-${idx}`}>
                <div>
                  <div className="admin-threat-meta">
                    <StatusBadge value={`${anomaly.threatLevel || 'High'} threat`} />
                    <span>{anomaly.address || 'Seeded coordinates'}</span>
                  </div>
                  <h3>{anomaly.description || 'Suspicious account cluster detected'}</h3>
                  <div className="admin-threat-accounts">
                    {affectedIds.map((id) => (
                      <span key={id}>ZB-{id}</span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  className="admin-inline-action danger"
                  disabled={actionLoading === threatActionKey}
                  onClick={() => handleBlockThreatAccounts(affectedIds)}
                >
                  {actionLoading === threatActionKey ? (
                    <Loader className="spin" size={15} aria-hidden="true" />
                  ) : (
                    <ShieldAlert size={15} aria-hidden="true" />
                  )}
                  Block accounts
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderActiveTab = () => {
    if (activeTab === 'requests') return renderRequestsTab();
    if (activeTab === 'users') return renderUsersTab();
    if (activeTab === 'applications') return renderApplicationsTab();
    if (activeTab === 'ai-security') return renderSecurityTab();
    return renderMetricsTab();
  };

  if (authLoading || loading) {
    return (
      <div className="admin-portal admin-state-screen">
        <ZingBiteInlineLoader
          title="Loading admin command center"
          message="Preparing live operations data."
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="admin-portal admin-state-screen">
        <div className="admin-state-card danger">
          <AlertTriangle size={34} aria-hidden="true" />
          <h2>Access Restricted</h2>
          <p>{error}</p>
          <div className="admin-action-row center">
            <button type="button" className="admin-primary-button" onClick={() => navigate('/login?redirect=/admin')}>
              <Shield size={16} aria-hidden="true" />
              Switch Account
            </button>
            <button
              type="button"
              className="admin-secondary-button"
              onClick={async () => {
                await logout();
                navigate('/login?redirect=/admin');
              }}
            >
              <LogOut size={16} aria-hidden="true" />
              Logout
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <section className="admin-portal fade-in page-enter">
        <aside className="admin-sidebar" aria-label="Admin portal navigation">
          <div className="admin-sidebar-brand">
            <span><Shield size={21} aria-hidden="true" /></span>
            <div>
              <strong>ZingBite Ops</strong>
              <p>Super Admin</p>
            </div>
          </div>

          <nav className="admin-sidebar-nav">
            {ADMIN_TABS.map((tab) => {
              const Icon = tab.icon;
              const count = tab.id === 'requests'
                ? pendingRequests.length
                : tab.id === 'users'
                  ? (data.users || []).length
                  : tab.id === 'applications'
                    ? (data.applications || []).length
                    : tab.id === 'ai-security'
                      ? anomalies.length
                      : null;

              return (
                <button
                  type="button"
                  key={tab.id}
                  data-admin-tab={tab.id}
                  aria-label={`Open ${tab.label} admin section`}
                  className={`admin-nav-item ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{tab.label}</span>
                  {count ? <em>{count}</em> : null}
                </button>
              );
            })}
          </nav>

          <div className="admin-sidebar-status">
            <span className="admin-live-dot" aria-hidden="true" />
            <div>
              <strong>Live stream</strong>
              <p>{operationsQueueCount} open ops item{operationsQueueCount === 1 ? '' : 's'}</p>
            </div>
          </div>
        </aside>

        <div className="admin-workspace">
          <header className="admin-command-bar">
            <div>
              <span className="admin-eyebrow">Logged in as {operatorName}</span>
              <h1>Super Admin Command Center</h1>
              <p>Monitor platform health, approve supply, manage access, and respond to risk signals.</p>
            </div>
            <div className="admin-command-actions">
              <button type="button" className="admin-secondary-button" onClick={refreshActiveView}>
                <RefreshCw size={16} aria-hidden="true" />
                Refresh
              </button>
              <button
                type="button"
                className="admin-secondary-button danger"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
              >
                <LogOut size={16} aria-hidden="true" />
                Logout
              </button>
            </div>
          </header>

          <div className="admin-kpi-grid" aria-label="Platform totals">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <article className={`admin-kpi-card tone-${card.tone}`} key={card.label}>
                  <div className="admin-kpi-icon">
                    <Icon size={21} aria-hidden="true" />
                  </div>
                  <div>
                    <span>{card.label}</span>
                    <strong>{card.value}</strong>
                    <p>{card.detail}</p>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="admin-ops-strip" aria-label="Operations queue summary">
            <div>
              <Clock3 size={17} aria-hidden="true" />
              <span>{pendingRequests.length} restaurant review{pendingRequests.length === 1 ? '' : 's'}</span>
            </div>
            <div>
              <UserCheck size={17} aria-hidden="true" />
              <span>{pendingRiderReviews} rider review{pendingRiderReviews === 1 ? '' : 's'}</span>
            </div>
            <div>
              <ShieldAlert size={17} aria-hidden="true" />
              <span>{anomalies.length} security signal{anomalies.length === 1 ? '' : 's'}</span>
            </div>
          </div>

          <main className="admin-content">
            {renderActiveTab()}
          </main>
        </div>
      </section>

      {activeChatAppId && (
        <ChatWidget
          key={activeChatAppId}
          type="application"
          targetId={activeChatAppId}
          peerLabel="Applicant"
          inFrame={true}
          userId={user?.userID || user?.userId}
          userName={user?.userName || user?.username}
          receiverId={(data?.applications || []).find((application) => application.id === activeChatAppId)?.userId || 0}
          initialOpen={true}
          onClose={() => setActiveChatAppId(null)}
        />
      )}
    </>
  );
};

export default SuperAdminDashboard;
