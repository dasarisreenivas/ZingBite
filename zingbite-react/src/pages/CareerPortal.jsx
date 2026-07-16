import { useState, useEffect, useContext, useMemo, useRef } from 'react';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useModal } from '../context/ModalContext';
import { normalizeMobile, validateCareerApplication } from '../utils/applicationValidation';
import {
  Briefcase,
  MapPin,
  Send,
  FileText,
  CheckCircle,
  Clock,
  IndianRupee,
  Loader,
  Calendar,
  Mail,
  Phone,
  User,
  AlertCircle,
  Inbox,
  Lock,
  KeyRound,
  MessageSquare,
  ChevronRight,
  Search,
  SlidersHorizontal,
  Users,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  ClipboardCheck,
  Truck,
  ArrowLeft
} from 'lucide-react';
import ChatWidget from '../components/ChatWidget';

const CAREER_LIST_PAGE_SIZE = 5;
const PUBLIC_ASSET_BASE = import.meta.env.BASE_URL || '/';
const CAREERS_HERO_IMAGE = `${PUBLIC_ASSET_BASE}images/promo-delivery-rider.png`;

const HIRING_VALUES = [
  {
    icon: ShieldCheck,
    title: 'Reliable food journeys',
    description: 'Build systems that protect customer trust, restaurant reliability, and rider safety.'
  },
  {
    icon: IndianRupee,
    title: 'Impact tied to unit economics',
    description: 'Work on problems that improve delivery time, partner earnings, and support volume.'
  },
  {
    icon: Truck,
    title: 'Operations with momentum',
    description: 'Join teams that ship for lunch rush realities, not quiet demo traffic.'
  }
];

const HIRING_STEPS = [
  {
    icon: Search,
    title: 'Discover',
    description: 'Find the team and city that match how you want to contribute.'
  },
  {
    icon: Send,
    title: 'Apply',
    description: 'Send a verified application with your latest resume file.'
  },
  {
    icon: MessageSquare,
    title: 'Connect',
    description: 'Use recruiter chat and inbox updates to stay aligned.'
  },
  {
    icon: CheckCircle,
    title: 'Start',
    description: 'Move from offer to onboarding with clear next steps.'
  }
];

const STATUS_STEPS = ['Applied', 'Interview', 'Offer', 'Decision'];

// Simple client-side cache for Stale-While-Revalidate
let careersJobsCache = {
  jobs: null,
  timestamp: 0
};

const getPostedDate = (job) => job?.postedDate || job?.posted_date || 'Recently posted';

const normalizeText = (value) => String(value || '').toLowerCase();

const getStatusClass = (status = '') => {
  const normalized = normalizeText(status);
  if (normalized.includes('offer')) return 'offered';
  if (normalized.includes('interview')) return 'interview';
  if (normalized.includes('reject')) return 'rejected';
  return 'applied';
};

const getStatusStepIndex = (status = '') => {
  const normalized = normalizeText(status);
  if (normalized.includes('reject')) return 3;
  if (normalized.includes('offer')) return 2;
  if (normalized.includes('interview')) return 1;
  return 0;
};

const getJobSearchText = (job) => [
  job?.title,
  job?.department,
  job?.location,
  job?.description,
  getPostedDate(job)
].join(' ').toLowerCase();

const CareerPortal = () => {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const { jobId } = useParams();
  const { showAlert } = useModal();
  const { search } = useLocation();
  const tabsRef = useRef(null);

  const [activeTab, setActiveTab] = useState('jobs');
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [inboxNotes, setInboxNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [appsLoading, setAppsLoading] = useState(false);
  const [notesLoading, setNotesLoading] = useState(false);
  const [activeChatAppId, setActiveChatAppId] = useState(null);
  const [visibleJobCount, setVisibleJobCount] = useState(CAREER_LIST_PAGE_SIZE);
  const [visibleApplicationCount, setVisibleApplicationCount] = useState(CAREER_LIST_PAGE_SIZE);
  const [visibleInboxNoteCount, setVisibleInboxNoteCount] = useState(CAREER_LIST_PAGE_SIZE);
  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');

  // Application form modal
  const [applyingJob, setApplyingJob] = useState(null);
  const [applyForm, setApplyForm] = useState({ name: '', email: '', phone: '', resumeFile: null });
  const [submitting, setSubmitting] = useState(false);

  // OTP Verification Simulation state
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otpValue, setOtpValue] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('1234');
  const [otpError, setOtpError] = useState('');

  const fetchJobs = async (isBackground = false) => {
    const hasCache = careersJobsCache.jobs !== null;
    const isStale = hasCache && (Date.now() - careersJobsCache.timestamp > 30000); // 30 seconds TTL

    if (hasCache) {
      setJobs(careersJobsCache.jobs);
      if (!isBackground) setLoading(false);
      if (!isStale) {
        // Cache is fresh, skip revalidation
        return;
      }
    } else {
      if (!isBackground) setLoading(true);
    }

    try {
      const res = await axios.get('/api/careers?action=jobs');
      setJobs(res.data);
      careersJobsCache = {
        jobs: res.data,
        timestamp: Date.now()
      };
    } catch (err) {
      console.error('Failed to load jobs:', err);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  const fetchApplications = async (isBackground = false) => {
    if (!user) return;
    if (!isBackground) setAppsLoading(true);
    try {
      const res = await axios.get('/api/careers?action=applications');
      setApplications(res.data);
    } catch (err) {
      console.error('Failed to load applications:', err);
    } finally {
      if (!isBackground) setAppsLoading(false);
    }
  };

  const fetchInboxNotes = async (isBackground = false) => {
    if (!user) return;
    if (!isBackground) setNotesLoading(true);
    try {
      const res = await axios.get('/api/careers?action=notifications');
      setInboxNotes(res.data);
    } catch (err) {
      console.error('Failed to load inbox notes:', err);
    } finally {
      if (!isBackground) setNotesLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs(false);

    if (user) {
      fetchApplications(false);
      fetchInboxNotes(false);
    }
  }, [user]);

  useEffect(() => {
    const params = new URLSearchParams(search);
    const tabParam = params.get('tab');
    if (tabParam && ['jobs', 'applications', 'inbox'].includes(tabParam)) {
      handleTabChange(tabParam, true);
    }
  }, [search]);

  useEffect(() => {
    if (user) {
      setApplyForm({
        name: user.userName || user.username || '',
        email: user.email || '',
        phone: String(user.phoneNumber || user.mobile || ''),
        resumeFile: null
      });
    }
  }, [user]);

  useEffect(() => {
    setVisibleJobCount(CAREER_LIST_PAGE_SIZE);
    setVisibleApplicationCount(CAREER_LIST_PAGE_SIZE);
    setVisibleInboxNoteCount(CAREER_LIST_PAGE_SIZE);
  }, [activeTab]);

  useEffect(() => {
    setVisibleJobCount(CAREER_LIST_PAGE_SIZE);
  }, [searchTerm, departmentFilter]);

  const departments = useMemo(() => {
    const uniqueDepartments = Array.from(new Set(jobs.map((job) => job.department).filter(Boolean)));
    return ['All', ...uniqueDepartments];
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();

    return jobs.filter((job) => {
      const matchesDepartment = departmentFilter === 'All' || job.department === departmentFilter;
      const matchesSearch = !search || getJobSearchText(job).includes(search);
      const isNotClosed = !job.closed;
      return matchesDepartment && matchesSearch && isNotClosed;
    });
  }, [jobs, searchTerm, departmentFilter]);

  const selectedJob = useMemo(
    () => jobs.find((job) => String(job.id) === String(jobId)),
    [jobs, jobId]
  );

  const visibleJobs = filteredJobs.slice(0, visibleJobCount);
  const visibleApplications = applications.slice(0, visibleApplicationCount);
  const visibleInboxNotes = inboxNotes.slice(0, visibleInboxNoteCount);
  const hasMoreJobs = visibleJobCount < filteredJobs.length;
  const hasMoreApplications = visibleApplicationCount < applications.length;
  const hasMoreInboxNotes = visibleInboxNoteCount < inboxNotes.length;

  const careerStats = useMemo(() => [
    { label: 'Open roles', value: jobs.length, icon: Briefcase },
    { label: 'Hiring teams', value: Math.max(departments.length - 1, 0), icon: Users },
    { label: 'My applications', value: user ? applications.length : 'Sign in', icon: FileText },
    { label: 'Inbox updates', value: user ? inboxNotes.length : 'Private', icon: Mail }
  ], [jobs.length, departments.length, user, applications.length, inboxNotes.length]);

  const handleOpenApplication = (job) => {
    if (!user) {
      navigate(`/login?redirect=/careers/jobs/${job.id}`);
      return;
    }

    navigate(`/careers/jobs/${job.id}`);
  };

  const handleApplyClick = (e) => {
    e.preventDefault();
    if (!user) {
      navigate(`/login?redirect=/careers/jobs/${jobId || ''}`);
      return;
    }
    if (!selectedJob) {
      showAlert('Please choose a valid job before applying.', 'warning');
      return;
    }

    const validationError = validateCareerApplication(applyForm);
    if (validationError) {
      showAlert(validationError, 'warning');
      return;
    }

    // Simulate generating a random OTP code and trigger verification modal
    setApplyingJob(selectedJob);
    const code = String(Math.floor(1000 + Math.random() * 9000));
    setGeneratedOtp(code);
    setOtpValue('');
    setOtpError('');
    setShowOtpModal(true);
  };

  const handleVerifyAndSubmit = async (e) => {
    e.preventDefault();
    setOtpError('');
    if (otpValue !== generatedOtp) {
      setOtpError('Invalid OTP code. Please enter the correct code shown below.');
      return;
    }
    if (!applyingJob) {
      showAlert('Please choose a valid job before applying.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('jobId', applyingJob.id);
      formData.append('name', applyForm.name);
      formData.append('email', applyForm.email);
      formData.append('phone', applyForm.phone);
      formData.append('resume', applyForm.resumeFile);
      await axios.post('/api/careers', formData);
      showAlert('Verification successful! Application submitted successfully.', 'success');
      setShowOtpModal(false);
      setApplyingJob(null);
      setApplyForm((prev) => ({ ...prev, resumeFile: null }));
      await fetchApplications();
      await fetchInboxNotes(); // Update email logs
      navigate('/careers');
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to submit application. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTabChange = (tab, shouldScroll = true) => {
    setActiveTab(tab);
    if (tab === 'applications') {
      fetchApplications();
    }
    if (tab === 'inbox') {
      fetchInboxNotes();
    }
    if (shouldScroll && tabsRef.current) {
      setTimeout(() => {
        tabsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '420px' }}>
        <Loader size={36} style={{ animation: 'spin 1s linear infinite', color: 'var(--brand-red)' }} />
      </div>
    );
  }

  return (
    <>
      <style>{`
        .careers-page {
          width: min(1180px, calc(100% - 32px));
          margin: 28px auto 56px;
        }

        .careers-hero {
          position: relative;
          min-height: 360px;
          overflow: hidden;
          border-radius: 8px;
          color: #fff;
          background:
            linear-gradient(98deg, rgba(16,16,18,0.96) 0%, rgba(40,20,24,0.88) 52%, rgba(247,55,79,0.72) 100%),
            url('https://images.unsplash.com/photo-1552664730-d307ca884978?q=80&w=1800&auto=format&fit=crop');
          background-size: cover;
          background-position: center;
          box-shadow: 0 22px 58px rgba(28, 28, 28, 0.16);
          isolation: isolate;
        }

        .careers-hero::before {
          content: '';
          position: absolute;
          inset: 0;
          background:
            linear-gradient(90deg, rgba(255,255,255,0.08) 0 1px, transparent 1px 80px),
            linear-gradient(180deg, rgba(255,255,255,0.06) 0 1px, transparent 1px 80px);
          opacity: 0.3;
          pointer-events: none;
        }

        .careers-hero-content {
          position: relative;
          z-index: 2;
          display: grid;
          grid-template-columns: minmax(0, 1fr) 300px;
          align-items: end;
          gap: 28px;
          min-height: inherit;
          padding: 44px;
        }

        .careers-eyebrow,
        .careers-panel-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          min-height: 32px;
          width: fit-content;
          padding: 6px 10px;
          border-radius: 999px;
          font-size: 0.78rem;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.08em;
        }

        .careers-eyebrow {
          color: #fff;
          background: rgba(255,255,255,0.14);
          border: 1px solid rgba(255,255,255,0.22);
        }

        .careers-hero h1 {
          max-width: 720px;
          margin: 18px 0 14px;
          font-size: clamp(2.35rem, 6vw, 4.95rem);
          line-height: 0.94;
          letter-spacing: 0;
        }

        .careers-hero-copy p {
          max-width: 620px;
          color: rgba(255,255,255,0.84);
          font-size: clamp(1rem, 2vw, 1.14rem);
          line-height: 1.7;
        }

        .careers-hero-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
          margin-top: 26px;
        }

        .career-primary-action,
        .career-secondary-action,
        .career-apply-btn,
        .career-outline-btn,
        .career-ghost-btn,
        .career-chat-btn,
        .career-load-more {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 44px;
          border-radius: 8px;
          border: 1px solid transparent;
          padding: 0 18px;
          font-size: 0.9rem;
          font-weight: 800;
          cursor: pointer;
          white-space: nowrap;
        }

        .career-primary-action,
        .career-apply-btn {
          color: #fff;
          background: var(--brand-red);
          box-shadow: 0 14px 30px rgba(247,55,79,0.26);
        }

        .career-primary-action:hover,
        .career-apply-btn:hover {
          background: var(--brand-red-hover);
          transform: translateY(-2px);
        }

        .career-secondary-action {
          color: #fff;
          background: rgba(255,255,255,0.12);
          border-color: rgba(255,255,255,0.28);
        }

        .career-secondary-action:hover {
          background: rgba(255,255,255,0.18);
          transform: translateY(-2px);
        }

        .careers-hero-visual {
          position: relative;
          display: grid;
          justify-items: center;
          align-self: stretch;
          min-height: 260px;
        }

        .careers-rider-image {
          position: absolute;
          right: -22px;
          bottom: -18px;
          width: min(290px, 33vw);
          max-height: 330px;
          object-fit: contain;
          filter: drop-shadow(0 20px 32px rgba(0,0,0,0.34));
        }

        .careers-pulse-panel {
          position: absolute;
          right: 170px;
          bottom: 28px;
          width: 188px;
          border-radius: 8px;
          padding: 14px;
          background: rgba(255,255,255,0.92);
          color: #171717;
          border: 1px solid rgba(255,255,255,0.44);
          box-shadow: 0 18px 42px rgba(0,0,0,0.18);
          backdrop-filter: blur(16px);
        }

        .careers-pulse-panel strong {
          display: block;
          font-size: 1.45rem;
          line-height: 1;
          color: var(--brand-red);
          font-family: 'Outfit', sans-serif;
        }

        .careers-pulse-panel span {
          display: block;
          margin-top: 4px;
          color: #4b5563;
          font-size: 0.78rem;
          font-weight: 700;
        }

        .careers-stats-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
          margin: 18px 0 22px;
        }

        .career-stat-card,
        .career-value-card,
        .career-filter-panel,
        .career-process-panel,
        .career-role-card,
        .career-application-card,
        .career-email-card,
        .career-empty-panel,
        .career-section-panel {
          border-radius: 8px;
          border: 1px solid var(--card-border);
          background: var(--surface-card);
          box-shadow: var(--card-shadow);
        }

        .career-stat-card {
          display: flex;
          align-items: center;
          gap: 12px;
          min-height: 92px;
          padding: 16px;
        }

        .career-stat-icon,
        .career-value-icon,
        .career-process-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 42px;
          height: 42px;
          border-radius: 8px;
          color: var(--brand-red);
          background: rgba(247,55,79,0.09);
          flex: 0 0 auto;
        }

        .career-stat-card:nth-child(2) .career-stat-icon,
        .career-value-card:nth-child(2) .career-value-icon {
          color: #0f766e;
          background: rgba(15,118,110,0.1);
        }

        .career-stat-card:nth-child(3) .career-stat-icon,
        .career-value-card:nth-child(3) .career-value-icon {
          color: #b45309;
          background: rgba(180,83,9,0.1);
        }

        .career-stat-card:nth-child(4) .career-stat-icon {
          color: #2563eb;
          background: rgba(37,99,235,0.1);
        }

        .career-stat-value {
          display: block;
          color: var(--text-primary);
          font-family: 'Outfit', sans-serif;
          font-size: 1.55rem;
          font-weight: 800;
          line-height: 1;
        }

        .career-stat-label {
          display: block;
          margin-top: 5px;
          color: var(--text-secondary);
          font-size: 0.8rem;
          font-weight: 700;
        }

        .careers-tabs {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 8px;
          padding: 8px;
          margin: 0 0 22px;
          border-radius: 8px;
          background: var(--surface-tab-bar);
          border: 1px solid var(--card-border);
          box-shadow: var(--shadow-md);
          position: sticky;
          top: 72px;
          z-index: 40;
          backdrop-filter: blur(16px) saturate(160%);
        }

        .career-tab {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 44px;
          border: 1px solid transparent;
          border-radius: 8px;
          background: transparent;
          color: var(--text-secondary);
          font-weight: 800;
          cursor: pointer;
        }

        .career-tab.active {
          color: var(--brand-red);
          background: var(--bg-card);
          border-color: rgba(247,55,79,0.16);
          box-shadow: var(--shadow-sm);
        }

        .career-tab-count {
          min-width: 24px;
          padding: 2px 7px;
          border-radius: 999px;
          background: rgba(247,55,79,0.08);
          color: var(--brand-red);
          font-size: 0.72rem;
        }

        .careers-value-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 14px;
          margin-bottom: 22px;
        }

        .career-value-card {
          display: grid;
          grid-template-columns: 42px 1fr;
          gap: 12px;
          padding: 18px;
        }

        .career-value-card h3,
        .career-process-item h3,
        .career-role-card h3,
        .career-application-card h3 {
          margin: 0;
          color: var(--text-primary);
          font-size: 1rem;
          line-height: 1.25;
        }

        .career-value-card p,
        .career-process-item p,
        .career-role-card p,
        .career-application-card p,
        .career-empty-panel p {
          color: var(--text-secondary);
          font-size: 0.9rem;
          line-height: 1.6;
        }

        .careers-content-layout {
          display: grid;
          grid-template-columns: 300px minmax(0, 1fr);
          gap: 18px;
          align-items: start;
        }

        .career-detail-layout {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(340px, 0.85fr);
          gap: 18px;
          align-items: start;
        }

        .career-detail-hero {
          padding: 24px;
          border-radius: 8px;
          border: 1px solid var(--card-border);
          background:
            linear-gradient(135deg, rgba(247,55,79,0.1), rgba(15,118,110,0.08)),
            var(--surface-card);
          box-shadow: var(--card-shadow);
        }

        .career-back-link {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          margin-bottom: 18px;
          color: var(--text-secondary);
          font-size: 0.86rem;
          font-weight: 800;
        }

        .career-detail-hero h1 {
          margin: 14px 0 12px;
          color: var(--text-primary);
          font-size: clamp(2rem, 5vw, 3.65rem);
          line-height: 1;
          letter-spacing: 0;
        }

        .career-detail-copy {
          color: var(--text-secondary);
          font-size: 1rem;
          line-height: 1.7;
        }

        .career-detail-facts {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
          margin-top: 22px;
        }

        .career-detail-facts div {
          min-height: 78px;
          padding: 13px;
          border-radius: 8px;
          border: 1px solid var(--border-light);
          background: var(--bg-card);
        }

        .career-detail-facts span,
        .career-apply-summary span {
          display: block;
          color: var(--text-muted);
          font-size: 0.73rem;
          font-weight: 900;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }

        .career-detail-facts strong,
        .career-apply-summary strong {
          display: block;
          margin-top: 5px;
          color: var(--text-primary);
          font-size: 0.93rem;
          line-height: 1.35;
        }

        .career-detail-panel {
          margin-top: 18px;
          padding: 22px;
          border-radius: 8px;
          border: 1px solid var(--card-border);
          background: var(--surface-card);
          box-shadow: var(--card-shadow);
        }

        .career-detail-panel h2,
        .career-apply-panel h2 {
          margin: 0 0 12px;
          color: var(--text-primary);
          font-size: 1.24rem;
        }

        .career-detail-panel ul {
          margin: 0;
          padding: 0;
          list-style: none;
          display: grid;
          gap: 12px;
        }

        .career-detail-panel li {
          display: grid;
          grid-template-columns: 20px 1fr;
          gap: 10px;
          color: var(--text-secondary);
          font-size: 0.94rem;
          line-height: 1.55;
        }

        .career-detail-panel li::before {
          content: '';
          width: 9px;
          height: 9px;
          margin-top: 7px;
          border-radius: 50%;
          background: #0f766e;
        }

        .career-apply-panel {
          position: sticky;
          top: 90px;
          padding: 22px;
          border-radius: 8px;
          border: 1px solid var(--card-border);
          background: var(--surface-card);
          box-shadow: var(--card-shadow);
        }

        .career-apply-summary {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
          margin: 0 0 18px;
        }

        .career-apply-summary div {
          padding: 12px;
          border-radius: 8px;
          background: var(--bg-surface);
          border: 1px solid var(--border-light);
        }

        .career-form-hint {
          color: var(--text-muted);
          font-size: 0.76rem;
          line-height: 1.4;
        }

        .careers-sidebar {
          display: grid;
          gap: 14px;
          position: sticky;
          top: 138px;
        }

        .career-filter-panel,
        .career-process-panel,
        .career-section-panel {
          padding: 18px;
        }

        .careers-panel-eyebrow {
          color: var(--brand-red);
          background: rgba(247,55,79,0.08);
        }

        .career-filter-title {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 14px;
        }

        .career-filter-title h2,
        .career-section-header h2 {
          margin: 0;
          color: var(--text-primary);
          font-size: 1.25rem;
        }

        .career-search-box {
          display: flex;
          align-items: center;
          gap: 10px;
          min-height: 46px;
          padding: 0 12px;
          border-radius: 8px;
          border: 1px solid var(--border-medium);
          background: var(--bg-card);
        }

        .career-search-box:focus-within {
          border-color: var(--brand-red);
          box-shadow: 0 0 0 4px rgba(247,55,79,0.09);
        }

        .career-search-box svg {
          color: var(--text-muted);
          flex: 0 0 auto;
        }

        .career-search-box input {
          width: 100%;
          border: 0;
          outline: 0;
          background: transparent;
          color: var(--text-primary);
          font-size: 0.92rem;
        }

        .career-department-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 14px;
        }

        .career-dept-pill {
          min-height: 34px;
          border-radius: 999px;
          padding: 0 12px;
          border: 1px solid var(--border-medium);
          background: var(--bg-card);
          color: var(--text-secondary);
          font-size: 0.8rem;
          font-weight: 800;
          cursor: pointer;
        }

        .career-dept-pill.active {
          color: var(--brand-red);
          background: rgba(247,55,79,0.08);
          border-color: rgba(247,55,79,0.25);
        }

        .career-process-list {
          display: grid;
          gap: 14px;
          margin-top: 16px;
        }

        .career-process-item {
          display: grid;
          grid-template-columns: 42px 1fr;
          gap: 12px;
        }

        .career-process-item:not(:last-child) {
          padding-bottom: 14px;
          border-bottom: 1px solid var(--border-light);
        }

        .career-section-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 16px;
          margin-bottom: 16px;
        }

        .career-section-header p {
          margin-top: 4px;
          color: var(--text-secondary);
          font-size: 0.9rem;
        }

        .career-results-meta {
          color: var(--text-muted);
          font-size: 0.82rem;
          font-weight: 800;
          white-space: nowrap;
        }

        .career-role-list,
        .career-application-list,
        .career-inbox-list {
          display: grid;
          gap: 14px;
        }

        .career-role-card {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 20px;
          padding: 20px;
          overflow: hidden;
          transition:
            transform 0.28s var(--ease-premium),
            box-shadow 0.28s var(--ease-premium),
            border-color 0.28s var(--ease-premium);
        }

        .career-role-card:hover,
        .career-application-card:hover,
        .career-email-card:hover,
        .career-value-card:hover,
        .career-stat-card:hover {
          transform: translateY(-3px);
          border-color: rgba(247,55,79,0.18);
          box-shadow: 0 20px 44px rgba(28,28,28,0.1);
        }

        .career-role-topline,
        .career-meta-row {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
        }

        .career-role-topline {
          margin-bottom: 10px;
        }

        .career-meta-row {
          margin: 12px 0 0;
          color: var(--text-muted);
          font-size: 0.82rem;
          font-weight: 700;
        }

        .career-meta-item {
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }

        .career-badge {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          min-height: 26px;
          width: fit-content;
          padding: 0 9px;
          border-radius: 999px;
          font-size: 0.72rem;
          font-weight: 900;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }

        .career-badge.dept {
          color: var(--brand-red);
          background: rgba(247,55,79,0.08);
        }

        .career-badge.applied {
          color: #2563eb;
          background: rgba(37,99,235,0.09);
        }

        .career-badge.interview {
          color: #b45309;
          background: rgba(180,83,9,0.1);
        }

        .career-badge.offered {
          color: #0f766e;
          background: rgba(15,118,110,0.1);
        }

        .career-badge.rejected {
          color: var(--danger);
          background: rgba(226,55,68,0.1);
        }

        .career-role-actions {
          display: flex;
          align-items: center;
          justify-content: flex-end;
        }

        .career-outline-btn {
          color: var(--brand-red);
          background: transparent;
          border-color: rgba(247,55,79,0.3);
        }

        .career-outline-btn:hover,
        .career-chat-btn:hover {
          color: #fff;
          background: var(--brand-red);
          border-color: var(--brand-red);
          transform: translateY(-2px);
        }

        .career-ghost-btn {
          color: var(--text-primary);
          background: var(--bg-surface);
          border-color: var(--border-medium);
        }

        .career-ghost-btn:hover {
          background: var(--bg-surface-hover);
          transform: translateY(-2px);
        }

        .career-load-more {
          margin: 4px auto 0;
          color: var(--brand-red);
          background: var(--surface-card);
          border-color: var(--card-border);
          box-shadow: var(--shadow-sm);
        }

        .career-load-more:hover {
          color: #fff;
          background: var(--brand-red);
          border-color: var(--brand-red);
          transform: translateY(-2px);
          box-shadow: 0 16px 36px rgba(247,55,79,0.22);
        }

        .career-load-more .load-more-icon {
          transform: rotate(90deg);
        }

        .career-empty-panel {
          display: grid;
          place-items: center;
          min-height: 250px;
          padding: 34px 24px;
          text-align: center;
          border-style: dashed;
        }

        .career-empty-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 58px;
          height: 58px;
          margin: 0 auto 14px;
          border-radius: 50%;
          color: var(--brand-red);
          background: rgba(247,55,79,0.08);
        }

        .career-empty-panel h3 {
          margin: 0 0 8px;
          color: var(--text-primary);
        }

        .career-application-card {
          padding: 20px;
          transition:
            transform 0.28s var(--ease-premium),
            box-shadow 0.28s var(--ease-premium),
            border-color 0.28s var(--ease-premium);
        }

        .career-application-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 16px;
          margin-bottom: 14px;
        }

        .career-application-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          margin-top: 16px;
        }

        .career-resume-link {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          color: var(--brand-red);
          font-size: 0.84rem;
          font-weight: 800;
        }

        .career-resume-link.muted {
          color: var(--text-muted);
        }

        .career-chat-btn {
          min-height: 38px;
          padding: 0 13px;
          color: var(--brand-red);
          background: transparent;
          border-color: rgba(247,55,79,0.28);
          font-size: 0.8rem;
        }

        .career-status-track {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
          margin-top: 16px;
        }

        .career-status-step {
          position: relative;
          min-height: 42px;
          padding: 9px 8px;
          border-radius: 8px;
          background: var(--bg-surface);
          color: var(--text-muted);
          font-size: 0.72rem;
          font-weight: 800;
          text-align: center;
        }

        .career-status-step.active {
          color: #fff;
          background: var(--brand-red);
        }

        .career-email-card {
          padding: 20px;
          transition:
            transform 0.28s var(--ease-premium),
            box-shadow 0.28s var(--ease-premium),
            border-color 0.28s var(--ease-premium);
        }

        .career-email-head {
          display: flex;
          justify-content: space-between;
          gap: 16px;
          padding-bottom: 14px;
          margin-bottom: 14px;
          border-bottom: 1px solid var(--border-light);
        }

        .career-email-from,
        .career-email-date {
          color: var(--text-muted);
          font-size: 0.78rem;
          font-weight: 700;
        }

        .career-email-head h3 {
          margin: 4px 0 0;
          font-size: 1rem;
        }

        .career-email-body {
          color: var(--text-secondary);
          font-size: 0.92rem;
          line-height: 1.65;
          white-space: pre-line;
        }

        .career-modal-overlay {
          position: fixed;
          inset: 0;
          z-index: 1000;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 18px;
          background: rgba(0,0,0,0.56);
          backdrop-filter: blur(6px);
        }

        .career-modal-content {
          width: min(100%, 520px);
          max-height: min(88vh, 720px);
          overflow: auto;
          border-radius: 8px;
          padding: 26px;
          background: var(--surface-overlay);
          border: 1px solid var(--card-border);
          box-shadow: var(--shadow-lg);
          animation: modalSlideUp 0.3s ease-out;
        }

        .career-modal-content.compact {
          max-width: 420px;
          text-align: center;
        }

        .career-modal-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 16px;
          margin-bottom: 20px;
        }

        .career-modal-header h2 {
          margin: 0;
          font-size: 1.35rem;
        }

        .career-modal-header p {
          margin-top: 5px;
          color: var(--brand-red);
          font-size: 0.92rem;
          font-weight: 800;
        }

        .career-modal-close {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 36px;
          height: 36px;
          border-radius: 8px;
          border: 1px solid var(--border-medium);
          background: var(--bg-card);
          color: var(--text-secondary);
          cursor: pointer;
        }

        .career-form-grid {
          display: grid;
          gap: 15px;
        }

        .career-form-group {
          display: grid;
          gap: 7px;
        }

        .career-form-group label {
          color: var(--text-primary);
          font-size: 0.86rem;
          font-weight: 800;
        }

        .career-form-input {
          width: 100%;
          min-height: 44px;
          border: 1px solid var(--border-medium);
          border-radius: 8px;
          background: var(--bg-card);
          color: var(--text-primary);
          padding: 10px 12px;
          font-size: 0.94rem;
          outline: none;
        }

        .career-form-input:focus {
          border-color: var(--brand-red);
          box-shadow: 0 0 0 4px rgba(247,55,79,0.09);
        }

        .career-modal-actions {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
          margin-top: 22px;
        }

        .career-otp-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 58px;
          height: 58px;
          margin: 0 auto 14px;
          border-radius: 50%;
          color: var(--brand-red);
          background: rgba(247,55,79,0.09);
        }

        .career-otp-copy {
          color: var(--text-secondary);
          font-size: 0.88rem;
          line-height: 1.6;
        }

        .career-otp-input {
          width: 190px;
          margin: 20px auto 0;
          text-align: center;
          font-size: 1.35rem;
          font-weight: 900;
          letter-spacing: 8px;
        }

        .career-otp-error {
          margin-top: 8px;
          color: var(--danger);
          font-size: 0.82rem;
          font-weight: 800;
        }

        .career-demo-code {
          margin-top: 14px;
          padding: 10px;
          border-radius: 8px;
          color: var(--text-muted);
          background: var(--bg-surface);
          font-size: 0.8rem;
          font-weight: 800;
        }

        [data-theme="dark"] .careers-pulse-panel {
          background: rgba(16,16,20,0.92);
          color: #f1f1f1;
          border-color: rgba(255,255,255,0.12);
        }

        [data-theme="dark"] .careers-pulse-panel span {
          color: var(--text-secondary);
        }

        [data-theme="dark"] .career-search-box,
        [data-theme="dark"] .career-dept-pill,
        [data-theme="dark"] .career-ghost-btn,
        [data-theme="dark"] .career-modal-close,
        [data-theme="dark"] .career-form-input {
          background: var(--bg-card);
        }

        /* Match the rider-ops redesign without changing the career portal flow. */
        .careers-page {
          --career-accent: #f7374f;
          --career-accent-strong: #df253d;
          --career-accent-soft: #fff0f2;
          --career-ink: #211a1c;
          --career-ink-soft: #4f4548;
          --career-muted: #7d7376;
          --career-canvas: #f7f6f4;
          --career-panel: #ffffff;
          --career-line: #ebe7e4;
          --career-green: #138a5b;
          --career-green-soft: #e9f8f1;
          --career-blue: #2875d7;
          --career-blue-soft: #edf5ff;
          --career-amber: #bd6a12;
          --career-amber-soft: #fff5df;
          --career-purple: #7556c5;
          --career-purple-soft: #f3efff;
          --career-shadow: 0 18px 50px rgba(48, 32, 36, 0.08);
          --career-shadow-soft: 0 8px 24px rgba(48, 32, 36, 0.055);
          color: var(--career-ink);
          width: min(1360px, calc(100% - 32px));
        }

        .careers-hero {
          background:
            linear-gradient(135deg, #211a1c 0%, #2c2225 58%, #3b2329 100%),
            url('https://images.unsplash.com/photo-1552664730-d307ca884978?q=80&w=1800&auto=format&fit=crop');
          border: 1px solid rgba(255, 255, 255, 0.08);
          box-shadow: 0 22px 54px rgba(38, 22, 27, 0.16);
          min-height: 300px;
        }

        .careers-hero::before {
          background:
            linear-gradient(135deg, transparent 0 42%, rgba(255, 255, 255, 0.14) 43% 45%, transparent 46% 100%),
            linear-gradient(45deg, transparent 0 48%, rgba(255, 255, 255, 0.08) 49% 51%, transparent 52% 100%);
          height: 190px;
          inset: -18px -38px auto auto;
          opacity: 0.55;
          transform: rotate(-8deg);
          width: 360px;
        }

        .careers-hero-content {
          gap: 24px;
          grid-template-columns: minmax(0, 1fr) minmax(290px, auto);
          padding: clamp(22px, 3vw, 36px);
        }

        .careers-eyebrow {
          background: rgba(255, 255, 255, 0.08);
          border-color: rgba(255, 255, 255, 0.13);
          color: rgba(255, 255, 255, 0.74);
        }

        .careers-hero h1 {
          font-size: clamp(2.1rem, 4.8vw, 3.9rem);
          line-height: 1;
        }

        .careers-hero-copy p {
          color: rgba(255, 255, 255, 0.64);
        }

        .career-primary-action,
        .career-apply-btn {
          background: var(--career-accent);
          box-shadow: 0 10px 24px rgba(247, 55, 79, 0.3);
        }

        .career-secondary-action {
          backdrop-filter: blur(12px);
          background: rgba(255, 255, 255, 0.08);
          border-color: rgba(255, 255, 255, 0.13);
        }

        .careers-pulse-panel {
          background: rgba(255, 255, 255, 0.92);
          border-color: rgba(255, 255, 255, 0.52);
          box-shadow: 0 18px 42px rgba(0, 0, 0, 0.18);
          right: 168px;
        }

        .careers-pulse-panel strong {
          color: var(--career-accent);
        }

        .careers-rider-image {
          filter: drop-shadow(0 20px 32px rgba(0, 0, 0, 0.34));
          width: min(300px, 32vw);
        }

        .careers-stats-grid,
        .careers-value-grid {
          gap: 12px;
        }

        .career-stat-card,
        .career-value-card,
        .career-filter-panel,
        .career-process-panel,
        .career-role-card,
        .career-application-card,
        .career-email-card,
        .career-empty-panel,
        .career-section-panel {
          background: var(--career-panel);
          border-color: var(--career-line);
          box-shadow: var(--career-shadow-soft);
        }

        .career-stat-card {
          min-height: 108px;
          overflow: hidden;
          position: relative;
        }

        .career-stat-card::after {
          background: var(--metric-color, var(--career-accent));
          border-radius: 99px;
          bottom: 12px;
          content: '';
          position: absolute;
          right: 0;
          top: 12px;
          width: 3px;
        }

        .career-stat-card:nth-child(1) { --metric-color: var(--career-green); }
        .career-stat-card:nth-child(2) { --metric-color: var(--career-purple); }
        .career-stat-card:nth-child(3) { --metric-color: var(--career-blue); }
        .career-stat-card:nth-child(4) { --metric-color: var(--career-accent); }

        .career-stat-card .career-stat-icon {
          background: color-mix(in srgb, var(--metric-color) 11%, transparent);
          color: var(--metric-color);
        }

        .career-stat-value,
        .career-filter-title h2,
        .career-section-header h2,
        .career-value-card h3,
        .career-process-item h3,
        .career-role-card h3,
        .career-application-card h3,
        .career-email-head h3 {
          color: var(--career-ink);
          letter-spacing: 0;
        }

        .career-stat-label,
        .career-value-card p,
        .career-process-item p,
        .career-role-card p,
        .career-application-card p,
        .career-empty-panel p,
        .career-section-header p,
        .career-email-body,
        .career-results-meta {
          color: var(--career-muted);
        }

        .careers-tabs {
          background: var(--career-panel);
          border-color: var(--career-line);
          box-shadow: var(--career-shadow-soft);
        }

        .career-tab {
          color: var(--career-muted);
        }

        .career-tab:hover {
          background: var(--career-canvas);
          color: var(--career-ink);
        }

        .career-tab.active {
          background: var(--career-ink);
          border-color: var(--career-ink);
          color: #fff;
        }

        .career-tab-count {
          background: #f3efed;
          color: var(--career-ink-soft);
        }

        .career-tab.active .career-tab-count {
          background: var(--career-accent);
          color: #fff;
        }

        .careers-content-layout {
          gap: 16px;
          grid-template-columns: 284px minmax(0, 1fr);
        }

        .career-search-box,
        .career-dept-pill,
        .career-ghost-btn,
        .career-modal-close,
        .career-form-input,
        .career-status-step,
        .career-resume-link {
          background: var(--career-canvas);
          border-color: var(--career-line);
        }

        .career-search-box:focus-within,
        .career-form-input:focus {
          border-color: rgba(247, 55, 79, 0.5);
          box-shadow: 0 0 0 4px rgba(247, 55, 79, 0.08);
        }

        .career-dept-pill.active,
        .careers-panel-eyebrow,
        .career-badge.dept {
          background: var(--career-accent-soft);
          color: var(--career-accent-strong);
        }

        .career-value-icon,
        .career-process-icon,
        .career-empty-icon,
        .career-otp-icon {
          background: var(--career-accent-soft);
          color: var(--career-accent);
        }

        .career-role-card,
        .career-application-card,
        .career-email-card {
          box-shadow: none;
        }

        .career-role-card:hover,
        .career-application-card:hover,
        .career-email-card:hover,
        .career-value-card:hover,
        .career-stat-card:hover {
          border-color: rgba(247, 55, 79, 0.38);
          box-shadow: 0 12px 28px rgba(247, 55, 79, 0.08);
          transform: translateY(-2px);
        }

        .career-role-card {
          background: linear-gradient(145deg, var(--career-panel) 0%, #fffafa 100%);
        }

        .career-meta-item {
          color: var(--career-ink-soft);
        }

        .career-badge {
          border-radius: 99px;
          font-size: 0.65rem;
          letter-spacing: 0.035em;
        }

        .career-badge.applied,
        .career-badge.interview {
          background: var(--career-blue-soft);
          color: var(--career-blue);
        }

        .career-badge.offered,
        .career-status-step.active {
          background: var(--career-green-soft);
          color: var(--career-green);
        }

        .career-badge.rejected {
          background: rgba(200, 43, 67, 0.1);
          color: #c82b43;
        }

        .career-status-step {
          border: 1px solid var(--career-line);
          color: var(--career-muted);
        }

        .career-email-from,
        .career-email-date {
          color: var(--career-muted);
        }

        .career-modal-content {
          background: var(--career-panel);
          border-color: var(--career-line);
          box-shadow: var(--career-shadow);
        }

        [data-theme="dark"] .careers-page {
          --career-ink: #f5f0f1;
          --career-ink-soft: #c9c0c3;
          --career-muted: #968b8e;
          --career-canvas: #0c0a0b;
          --career-panel: #151214;
          --career-line: #2b2528;
          --career-accent-soft: rgba(255, 77, 106, 0.12);
          --career-green-soft: rgba(79, 225, 154, 0.11);
          --career-blue-soft: rgba(78, 148, 239, 0.12);
          --career-amber-soft: rgba(255, 182, 99, 0.12);
          --career-purple-soft: rgba(148, 118, 229, 0.13);
          --career-shadow: 0 18px 50px rgba(0, 0, 0, 0.34);
          --career-shadow-soft: 0 8px 24px rgba(0, 0, 0, 0.28);
        }

        [data-theme="dark"] .career-role-card {
          background: linear-gradient(145deg, #171315 0%, #211619 100%);
        }

        @keyframes modalSlideUp {
          from { transform: translateY(20px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }

        @media (max-width: 980px) {
          .careers-hero-content,
          .careers-content-layout,
          .career-detail-layout {
            grid-template-columns: 1fr;
          }

          .careers-hero-content {
            padding: 34px 28px 220px;
          }

          .careers-hero-visual {
            position: absolute;
            inset: auto 0 0 auto;
            width: 320px;
            min-height: 220px;
          }

          .careers-rider-image {
            width: 230px;
            right: 18px;
            bottom: -12px;
          }

          .careers-pulse-panel {
            right: 190px;
            bottom: 24px;
          }

          .careers-sidebar {
            position: static;
          }

          .career-apply-panel {
            position: static;
          }

          .careers-stats-grid,
          .careers-value-grid,
          .career-detail-facts {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 720px) {
          .careers-page {
            width: min(100% - 20px, 1180px);
            margin-top: 18px;
          }

          .careers-hero {
            min-height: 420px;
          }

          .careers-hero-content {
            padding: 26px 18px 190px;
          }

          .careers-hero h1 {
            font-size: clamp(2.05rem, 12vw, 3.1rem);
          }

          .careers-hero-actions,
          .career-modal-actions,
          .career-application-actions {
            flex-direction: column;
            align-items: stretch;
          }

          .career-primary-action,
          .career-secondary-action,
          .career-apply-btn,
          .career-outline-btn,
          .career-ghost-btn,
          .career-chat-btn,
          .career-load-more {
            width: 100%;
          }

          .careers-pulse-panel {
            left: 18px;
            right: auto;
            bottom: 18px;
          }

          .careers-rider-image {
            right: -18px;
            width: 205px;
          }

          .careers-stats-grid,
          .careers-value-grid,
          .careers-tabs,
          .career-role-card,
          .career-detail-facts,
          .career-apply-summary {
            grid-template-columns: 1fr;
          }

          .careers-tabs {
            position: static;
          }

          .career-tab {
            justify-content: flex-start;
            padding: 0 12px;
          }

          .career-section-header,
          .career-application-header,
          .career-email-head {
            flex-direction: column;
          }

          .career-results-meta {
            white-space: normal;
          }

          .career-role-actions {
            justify-content: stretch;
          }

          .career-status-track {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      <div className="careers-page fade-in page-enter">
        {jobId ? (
          selectedJob ? (
            <div className="career-detail-layout">
              <section>
                <article className="career-detail-hero" aria-labelledby="career-job-title">
                  <button type="button" className="career-back-link" onClick={() => navigate('/careers')}>
                    <ArrowLeft size={16} /> Back to all roles
                  </button>
                  <span className="careers-panel-eyebrow">
                    <Briefcase size={14} /> Job ID {selectedJob.id}
                  </span>
                  <h1 id="career-job-title">{selectedJob.title}</h1>
                  <p className="career-detail-copy">{selectedJob.description}</p>
                  <div className="career-detail-facts" aria-label="Job details">
                    <div>
                      <span>Team</span>
                      <strong>{selectedJob.department || 'Operations'}</strong>
                    </div>
                    <div>
                      <span>Location</span>
                      <strong>{selectedJob.location || 'Location flexible'}</strong>
                    </div>
                    <div>
                      <span>Posted</span>
                      <strong>{getPostedDate(selectedJob)}</strong>
                    </div>
                    <div>
                      <span>Role type</span>
                      <strong>Full-time</strong>
                    </div>
                  </div>
                </article>

                <article className="career-detail-panel">
                  <h2>What this role owns</h2>
                  <ul>
                    <li>Deliver dependable customer, restaurant, or rider experiences during peak ordering windows.</li>
                    <li>Work with product, operations, and support teams to solve the highest-friction parts of the food journey.</li>
                    <li>Use clear communication and measurable outcomes so every handoff is easy to track.</li>
                  </ul>
                </article>

                <article className="career-detail-panel">
                  <h2>Hiring process</h2>
                  <ul>
                    {HIRING_STEPS.map(({ title, description }) => (
                      <li key={title}><span><strong>{title}:</strong> {description}</span></li>
                    ))}
                  </ul>
                </article>
              </section>

              <aside className="career-apply-panel" aria-labelledby="career-apply-title">
                {selectedJob.closed ? (
                  <div style={{ textAlign: 'center', padding: '10px 0' }}>
                    <div style={{ color: 'var(--danger, #c82b43)', background: 'rgba(200, 43, 67, 0.1)', padding: '16px', borderRadius: '8px', fontWeight: 'bold', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                      <AlertCircle size={24} />
                      <span>Applications Closed</span>
                    </div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '0 0 16px 0', lineHeight: '1.5' }}>
                      We are no longer accepting applications for this position. Please check our other open roles.
                    </p>
                    <button type="button" className="career-ghost-btn" style={{ width: '100%', padding: '10px 14px', border: '1px solid var(--card-border)', borderRadius: '8px', cursor: 'pointer', background: 'transparent', color: 'var(--text-primary)' }} onClick={() => navigate('/careers')}>
                      View Open Positions
                    </button>
                  </div>
                ) : (
                  <div>
                    <h2 id="career-apply-title" style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '16px', color: 'var(--text-primary)', marginTop: '0' }}>Interested in this role?</h2>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '24px', lineHeight: '1.5' }}>
                      Submit your application today. Our recruiting team reviews profiles within 3 business days.
                    </p>
                    <button type="button" className="career-apply-btn" style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', border: 'none', cursor: 'pointer' }} onClick={() => navigate(`/careers/jobs/${selectedJob.id}/apply`)}>
                      Apply Now <ArrowRight size={16} />
                    </button>
                    <button type="button" className="career-ghost-btn" style={{ width: '100%', marginTop: '12px', padding: '10px 14px', border: '1px solid var(--card-border)', borderRadius: '8px', cursor: 'pointer', background: 'transparent', color: 'var(--text-primary)' }} onClick={() => navigate('/careers')}>
                      Back to All Jobs
                    </button>
                  </div>
                )}
              </aside>
            </div>
          ) : (
            <section className="career-empty-panel">
              <div>
                <span className="career-empty-icon"><AlertCircle size={28} /></span>
                <h3>Job not found</h3>
                <p>This job ID is not available in the current openings list.</p>
                <button type="button" className="career-outline-btn" onClick={() => navigate('/careers')}>
                  View open positions
                </button>
              </div>
            </section>
          )
        ) : (
          <>
        <section className="careers-hero" aria-labelledby="careers-page-title">
          <div className="careers-hero-content">
            <div className="careers-hero-copy">
              <span className="careers-eyebrow">
                <Sparkles size={15} /> Careers at ZingBite
              </span>
              <h1 id="careers-page-title">Build the delivery network people count on.</h1>
              <p>
                Join the teams shaping ZingBite across engineering, operations, culinary quality, and rider experience.
                Your work should make every order faster, clearer, and more dependable.
              </p>
              <div className="careers-hero-actions">
                <button type="button" className="career-primary-action" onClick={() => handleTabChange('jobs', true)}>
                  Explore roles <ArrowRight size={16} />
                </button>
                <button type="button" className="career-secondary-action" onClick={() => handleTabChange('applications', true)}>
                  Track applications <ClipboardCheck size={16} />
                </button>
              </div>
            </div>

            <div className="careers-hero-visual" aria-hidden="true">
              <div className="careers-pulse-panel">
                <strong>{jobs.length}</strong>
                <span>open roles across active hiring teams</span>
              </div>
              <img className="careers-rider-image" src={CAREERS_HERO_IMAGE} alt="" loading="lazy" />
            </div>
          </div>
        </section>

        <section className="careers-stats-grid" aria-label="Career portal summary">
          {careerStats.map(({ label, value, icon: Icon }) => (
            <div className="career-stat-card" key={label}>
              <span className="career-stat-icon"><Icon size={20} /></span>
              <span>
                <span className="career-stat-value">{value}</span>
                <span className="career-stat-label">{label}</span>
              </span>
            </div>
          ))}
        </section>

        <section className="careers-value-grid" aria-label="Why join ZingBite">
          {HIRING_VALUES.map(({ icon: Icon, title, description }) => (
            <article className="career-value-card" key={title}>
              <span className="career-value-icon"><Icon size={20} /></span>
              <div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            </article>
          ))}
        </section>

        <nav className="careers-tabs" ref={tabsRef} aria-label="Career portal sections">
          <button
            type="button"
            className={`career-tab ${activeTab === 'jobs' ? 'active' : ''}`}
            aria-pressed={activeTab === 'jobs'}
            onClick={() => handleTabChange('jobs', false)}
          >
            <Briefcase size={17} /> Open Positions <span className="career-tab-count">{jobs.length}</span>
          </button>
          <button
            type="button"
            className={`career-tab ${activeTab === 'applications' ? 'active' : ''}`}
            aria-pressed={activeTab === 'applications'}
            onClick={() => handleTabChange('applications', false)}
          >
            <FileText size={17} /> My Applications {user && applications.length > 0 && <span className="career-tab-count">{applications.length}</span>}
          </button>
          <button
            type="button"
            className={`career-tab ${activeTab === 'inbox' ? 'active' : ''}`}
            aria-pressed={activeTab === 'inbox'}
            onClick={() => handleTabChange('inbox', false)}
          >
            <Inbox size={17} /> Career Inbox {user && inboxNotes.length > 0 && <span className="career-tab-count">{inboxNotes.length}</span>}
          </button>
        </nav>

        {activeTab === 'jobs' && (
          <div className="careers-content-layout">
            <aside className="careers-sidebar" aria-label="Career filters and hiring process">
              <section className="career-filter-panel">
                <div className="career-filter-title">
                  <h2>Find a role</h2>
                  <SlidersHorizontal size={18} color="var(--brand-red)" />
                </div>
                <label className="career-search-box" htmlFor="career-search">
                  <Search size={17} />
                  <input
                    id="career-search"
                    type="search"
                    placeholder="Search title, team, city"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </label>
                <div className="career-department-pills" aria-label="Department filters">
                  {departments.map((department) => (
                    <button
                      key={department}
                      type="button"
                      className={`career-dept-pill ${departmentFilter === department ? 'active' : ''}`}
                      onClick={() => setDepartmentFilter(department)}
                    >
                      {department}
                    </button>
                  ))}
                </div>
              </section>

              <section className="career-process-panel">
                <span className="careers-panel-eyebrow">
                  <Clock size={14} /> Hiring flow
                </span>
                <div className="career-process-list">
                  {HIRING_STEPS.map(({ icon: Icon, title, description }) => (
                    <article className="career-process-item" key={title}>
                      <span className="career-process-icon"><Icon size={18} /></span>
                      <div>
                        <h3>{title}</h3>
                        <p>{description}</p>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </aside>

            <section className="career-section-panel" aria-labelledby="career-open-roles-title">
              <div className="career-section-header">
                <div>
                  <span className="careers-panel-eyebrow">
                    <Briefcase size={14} /> Open roles
                  </span>
                  <h2 id="career-open-roles-title">Current opportunities</h2>
                  <p>Roles are sorted by the newest postings first.</p>
                </div>
                <span className="career-results-meta">
                  Showing {visibleJobs.length} of {filteredJobs.length}
                </span>
              </div>

              {filteredJobs.length === 0 ? (
                <div className="career-empty-panel">
                  <div>
                    <span className="career-empty-icon"><Search size={26} /></span>
                    <h3>No roles match that search</h3>
                    <p>Try a different team, city, or keyword.</p>
                  </div>
                </div>
              ) : (
                <div className="career-role-list stagger-children">
                  {visibleJobs.map((job) => (
                    <article key={job.id} className="career-role-card">
                      <div>
                        <div className="career-role-topline">
                          <span className="career-badge dept">{job.department || 'Team'}</span>
                          <span className="career-meta-item">
                            <Calendar size={13} /> Posted {getPostedDate(job)}
                          </span>
                        </div>
                        <h3>{job.title}</h3>
                        <p>{job.description}</p>
                        <div className="career-meta-row">
                          <span className="career-meta-item"><MapPin size={14} /> {job.location || 'Location flexible'}</span>
                          <span className="career-meta-item"><Clock size={14} /> Full-time</span>
                        </div>
                      </div>
                      <div className="career-role-actions">
                        <button type="button" className="career-apply-btn" onClick={() => handleOpenApplication(job)}>
                          View job <ArrowRight size={15} />
                        </button>
                      </div>
                    </article>
                  ))}

                  {hasMoreJobs && (
                    <button
                      type="button"
                      className="career-load-more"
                      onClick={() => setVisibleJobCount((count) => count + CAREER_LIST_PAGE_SIZE)}
                    >
                      Load more positions ({filteredJobs.length - visibleJobCount} left)
                      <ChevronRight className="load-more-icon" size={16} />
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'applications' && (
          <section className="career-section-panel" aria-labelledby="career-applications-title">
            <div className="career-section-header">
              <div>
                <span className="careers-panel-eyebrow">
                  <ClipboardCheck size={14} /> Application tracker
                </span>
                <h2 id="career-applications-title">My applications</h2>
                <p>Track status updates and connect with recruiting from one place.</p>
              </div>
              {user && <span className="career-results-meta">{applications.length} total</span>}
            </div>

            {!user ? (
              <div className="career-empty-panel">
                <div>
                  <span className="career-empty-icon"><AlertCircle size={28} /></span>
                  <h3>Sign in to track your applications</h3>
                  <p>Log in with your ZingBite account to view your saved application history.</p>
                  <button type="button" className="career-apply-btn" onClick={() => navigate('/login?redirect=/careers')}>
                    Login to account
                  </button>
                </div>
              </div>
            ) : appsLoading ? (
              <div className="career-empty-panel">
                <Loader size={26} style={{ animation: 'spin 1s linear infinite', color: 'var(--brand-red)' }} />
              </div>
            ) : applications.length === 0 ? (
              <div className="career-empty-panel">
                <div>
                  <span className="career-empty-icon"><Briefcase size={28} /></span>
                  <h3>No applications yet</h3>
                  <p>Explore open positions and submit your first application.</p>
                  <button type="button" className="career-outline-btn" onClick={() => handleTabChange('jobs')}>
                    View open positions
                  </button>
                </div>
              </div>
            ) : (
              <div className="career-application-list">
                {visibleApplications.map((app) => {
                  const activeStep = getStatusStepIndex(app.status);

                  return (
                    <article key={app.id} className="career-application-card">
                      <div className="career-application-header">
                        <div>
                          <div className="career-role-topline">
                            <span className="career-badge dept">{app.department || 'Team'}</span>
                            <span className="career-meta-item">Applied on {app.appliedDate}</span>
                          </div>
                          <h3>{app.jobTitle}</h3>
                          <p className="career-meta-row">
                            <span className="career-meta-item"><MapPin size={14} /> {app.location || 'HQ'}</span>
                          </p>
                        </div>
                        <span className={`career-badge ${getStatusClass(app.status)}`}>
                          {app.status}
                        </span>
                      </div>

                      <div className="career-status-track" aria-label={`Application status for ${app.jobTitle}`}>
                        {STATUS_STEPS.map((step, index) => (
                          <span key={step} className={`career-status-step ${index <= activeStep ? 'active' : ''}`}>
                            {step}
                          </span>
                        ))}
                      </div>

                      <div className="career-application-actions">
                        {app.resumeUrl ? (
                          <a href={app.resumeUrl} target="_blank" rel="noreferrer" className="career-resume-link">
                            <FileText size={14} /> View submitted resume
                          </a>
                        ) : (
                          <span className="career-resume-link muted">
                            <FileText size={14} /> No resume file
                          </span>
                        )}
                        <button type="button" className="career-chat-btn" onClick={() => setActiveChatAppId(app.id)}>
                          <MessageSquare size={14} /> Chat with recruiter
                        </button>
                      </div>
                    </article>
                  );
                })}

                {hasMoreApplications && (
                  <button
                    type="button"
                    className="career-load-more"
                    onClick={() => setVisibleApplicationCount((count) => count + CAREER_LIST_PAGE_SIZE)}
                  >
                    Load more applications ({applications.length - visibleApplicationCount} left)
                    <ChevronRight className="load-more-icon" size={16} />
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {activeTab === 'inbox' && (
          <section className="career-section-panel" aria-labelledby="career-inbox-title">
            <div className="career-section-header">
              <div>
                <span className="careers-panel-eyebrow">
                  <Mail size={14} /> Career inbox
                </span>
                <h2 id="career-inbox-title">Recruiting messages</h2>
                <p>Status emails and recruiter notes appear here after updates.</p>
              </div>
              {user && <span className="career-results-meta">{inboxNotes.length} messages</span>}
            </div>

            {!user ? (
              <div className="career-empty-panel">
                <div>
                  <span className="career-empty-icon"><Inbox size={28} /></span>
                  <h3>Sign in to view your inbox</h3>
                  <p>Log in to view email updates generated for your account.</p>
                </div>
              </div>
            ) : notesLoading ? (
              <div className="career-empty-panel">
                <Loader size={26} style={{ animation: 'spin 1s linear infinite', color: 'var(--brand-red)' }} />
              </div>
            ) : inboxNotes.length === 0 ? (
              <div className="career-empty-panel">
                <div>
                  <span className="career-empty-icon"><Mail size={28} /></span>
                  <h3>Your inbox is empty</h3>
                  <p>Application updates will appear here when the recruiting team sends them.</p>
                </div>
              </div>
            ) : (
              <div className="career-inbox-list">
                {visibleInboxNotes.map((note) => (
                  <article key={note.id} className="career-email-card">
                    <div className="career-email-head">
                      <div>
                        <span className="career-email-from">ZingBite Operations &lt;careers@zingbite.com&gt;</span>
                        <h3>{note.subject}</h3>
                      </div>
                      <span className="career-email-date">{note.sentDate}</span>
                    </div>
                    <p className="career-email-body">{note.body}</p>
                  </article>
                ))}

                {hasMoreInboxNotes && (
                  <button
                    type="button"
                    className="career-load-more"
                    onClick={() => setVisibleInboxNoteCount((count) => count + CAREER_LIST_PAGE_SIZE)}
                  >
                    Load more inbox notes ({inboxNotes.length - visibleInboxNoteCount} left)
                    <ChevronRight className="load-more-icon" size={16} />
                  </button>
                )}
              </div>
            )}
          </section>
        )}
          </>
        )}
      </div>

      {showOtpModal && (
        <div className="career-modal-overlay" role="presentation">
          <section className="career-modal-content compact" role="dialog" aria-modal="true" aria-labelledby="otp-modal-title">
            <span className="career-otp-icon"><Lock size={28} /></span>
            <h2 id="otp-modal-title">Verify email and mobile</h2>
            <p className="career-otp-copy">
              We have simulated sending a verification OTP to <strong>{applyForm.email}</strong> and <strong>{applyForm.phone}</strong>.
            </p>

            <form onSubmit={handleVerifyAndSubmit}>
              <input
                className="career-form-input career-otp-input"
                type="text"
                inputMode="numeric"
                required
                maxLength="4"
                placeholder="0000"
                value={otpValue}
                onChange={(e) => setOtpValue(e.target.value)}
                aria-label="Enter 4-digit OTP code"
              />

              {otpError && <div className="career-otp-error">{otpError}</div>}

              <div className="career-demo-code">
                DEMO OTP CODE: <strong>{generatedOtp}</strong>
              </div>

              <div className="career-modal-actions">
                <button type="button" className="career-ghost-btn" onClick={() => setShowOtpModal(false)}>
                  Back
                </button>
                <button type="submit" disabled={submitting} className="career-apply-btn">
                  {submitting ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Verify & submit'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {activeChatAppId && (
        <ChatWidget
          key={activeChatAppId}
          type="application"
          targetId={activeChatAppId}
          userId={user?.userID || user?.userId}
          userName={user?.userName || user?.username}
          receiverId={1}
          initialOpen={true}
          onClose={() => setActiveChatAppId(null)}
        />
      )}
    </>
  );
};

export default CareerPortal;
