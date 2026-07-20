import { useState, useEffect, useContext, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import {
  normalizeAadhaar,
  normalizeMobile,
  validateRiderApplication
} from '../utils/applicationValidation';
import {
  Send,
  CheckCircle,
  MapPin,
  Phone,
  Bike,
  Mail,
  User,
  ShieldCheck,
  Award,
  Clock,
  ChevronRight,
  ChevronLeft,
  AlertCircle,
  Calendar,
  Lock,
  Heart
} from 'lucide-react';

const RideWithUs = () => {
  const navigate = useNavigate();
  const { showAlert } = useModal();
  const { user } = useContext(AuthContext);

  const [step, setStep] = useState(1); // 1. Personal, 2. Vehicle & Zone, 3. Identity Verification
  const [showForm, setShowForm] = useState(false);
  const [riderJobId, setRiderJobId] = useState(null);
  const [riderSubmitting, setRiderSubmitting] = useState(false);
  const [riderSubmitted, setRiderSubmitted] = useState(false);

  // Form state
  const [riderForm, setRiderForm] = useState({
    name: user?.username || user?.userName || '',
    phone: '',
    email: user?.email || '',
    dob: '',
    emergencyName: '',
    emergencyPhone: '',
    vehicle: 'bike', // bike, motorcycle, walk
    city: '',
    address: '', // hub coordinates/name
    aadhaarNo: '',
    drivingLicense: ''
  });

  // Validation errors
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  // Leaflet Map states & refs
  const [leafletLoaded, setLeafletLoaded] = useState(typeof window !== 'undefined' && !!window.L);
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const [geocoding, setGeocoding] = useState(false);

  // Sync user email/name
  useEffect(() => {
    if (user) {
      setRiderForm(prev => ({
        ...prev,
        email: prev.email || user.email || '',
        name: prev.name || user.username || user.userName || ''
      }));
    }
  }, [user]);

  // Fetch Delivery Rider job ID from careers
  useEffect(() => {
    const fetchRiderJob = async () => {
      try {
        const res = await axios.get('/api/careers?action=jobs');
        const riderJob = res.data.find(j =>
          !j.closed && (
            j.title.toLowerCase().includes('rider') ||
            j.title.toLowerCase().includes('delivery')
          )
        );
        if (riderJob) {
          setRiderJobId(riderJob.id);
        }
      } catch (err) {
        console.error("Failed to load rider job info:", err);
      }
    };
    fetchRiderJob();
  }, []);

  // Handle Leaflet Scripts injection
  useEffect(() => {
    if (!showForm || step !== 2) return;
    if (window.L) {
      setLeafletLoaded(true);
      return;
    }

    let link = document.querySelector('link[href*="leaflet.css"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    let script = document.querySelector('script[src*="leaflet.js"]');
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.async = true;
      script.onload = () => {
        const interval = setInterval(() => {
          if (window.L) {
            setLeafletLoaded(true);
            clearInterval(interval);
          }
        }, 50);
      };
      document.body.appendChild(script);
    }
  }, [showForm, step]);

  const reverseGeocode = async (lat, lng) => {
    setGeocoding(true);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18`);
      const data = await response.json();
      if (data) {
        const addr = data.display_name || '';
        const city = data.address?.city || data.address?.town || data.address?.village || data.address?.suburb || '';
        setRiderForm(prev => ({ ...prev, city: city || addr, address: addr }));
      }
    } catch (err) {
      console.error("Reverse geocoding error:", err);
    } finally {
      setGeocoding(false);
    }
  };

  const detectLocation = () => {
    if (!navigator.geolocation) {
      showAlert("Geolocation is not supported by your browser.", "error");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([latitude, longitude], 16);
          if (markerRef.current) {
            markerRef.current.setLatLng([latitude, longitude]);
          }
        }
        reverseGeocode(latitude, longitude);
      },
      (err) => {
        showAlert("Error retrieving location: " + err.message, "error");
      }
    );
  };

  const destroyMap = useCallback(() => {
    if (mapInstanceRef.current) {
      try {
        mapInstanceRef.current.remove();
      } catch (e) {
        // ignore errors
      }
      mapInstanceRef.current = null;
      markerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!leafletLoaded || !mapRef.current || step !== 2 || !showForm) {
      return;
    }

    if (mapInstanceRef.current) return;

    const L = window.L;
    if (!L) return;

    const defaultLat = 12.9716;
    const defaultLng = 77.5946;

    const map = L.map(mapRef.current).setView([defaultLat, defaultLng], 14);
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

    const customIcon = L.divIcon({
      html: `<div style="font-size: 24px; text-align: center; line-height: 24px;">📍</div>`,
      className: 'custom-info-marker',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });

    const marker = L.marker([defaultLat, defaultLng], { icon: customIcon, draggable: true }).addTo(map);
    markerRef.current = marker;

    marker.on('dragend', () => {
      const latLng = marker.getLatLng();
      reverseGeocode(latLng.lat, latLng.lng);
    });

    map.on('click', (e) => {
      marker.setLatLng(e.latlng);
      reverseGeocode(e.latlng.lat, e.latlng.lng);
    });

    reverseGeocode(defaultLat, defaultLng);

    return destroyMap;
  }, [leafletLoaded, step, showForm, destroyMap]);

  // Form input validation rules
  const validateField = (name, value) => {
    let error = '';
    switch (name) {
      case 'name':
        if (!value.trim()) error = 'Full name is required.';
        else if (value.trim().length < 2) error = 'Name must be at least 2 characters.';
        break;
      case 'phone':
        if (!value.trim()) error = 'Mobile number is required.';
        else if (!/^\d{10}$/.test(value)) error = 'Mobile number must be exactly 10 digits.';
        break;
      case 'email':
        if (!value.trim()) error = 'Email is required.';
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) error = 'Invalid email address format.';
        break;
      case 'dob':
        if (!value) error = 'Date of birth is required.';
        else {
          const birthDate = new Date(value);
          const age = new Date().getFullYear() - birthDate.getFullYear();
          if (age < 18) error = 'You must be at least 18 years old to apply.';
        }
        break;
      case 'emergencyName':
        if (!value.trim()) error = 'Emergency contact name is required.';
        break;
      case 'emergencyPhone':
        if (!value.trim()) error = 'Emergency mobile number is required.';
        else if (!/^\d{10}$/.test(value)) error = 'Mobile number must be exactly 10 digits.';
        break;
      case 'city':
        if (!value.trim()) error = 'Hub city is required.';
        break;
      case 'aadhaarNo':
        if (!value.trim()) error = 'Aadhaar Card number is required.';
        else if (!/^\d{12}$/.test(value)) error = 'Aadhaar must be exactly 12 digits.';
        break;
      case 'drivingLicense':
        if (riderForm.vehicle === 'motorcycle' && !value.trim()) {
          error = 'Driving License is required for motorized vehicles.';
        }
        break;
      default:
        break;
    }
    return error;
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    setTouched(prev => ({ ...prev, [name]: true }));
    setErrors(prev => ({ ...prev, [name]: validateField(name, value) }));
  };

  const handleChange = (name, value) => {
    let normalizedVal = value;
    if (name === 'phone' || name === 'emergencyPhone') normalizedVal = normalizeMobile(value);
    if (name === 'aadhaarNo') normalizedVal = normalizeAadhaar(value);

    setRiderForm(prev => ({ ...prev, [name]: normalizedVal }));
    if (touched[name]) {
      setErrors(prev => ({ ...prev, [name]: validateField(name, normalizedVal) }));
    }
  };

  const isStepValid = () => {
    if (step === 1) {
      const birthDate = new Date(riderForm.dob);
      const age = new Date().getFullYear() - birthDate.getFullYear();
      return (
        riderForm.name.trim().length >= 2 &&
        /^\d{10}$/.test(riderForm.phone) &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(riderForm.email) &&
        riderForm.dob && age >= 18 &&
        riderForm.emergencyName.trim().length > 0 &&
        /^\d{10}$/.test(riderForm.emergencyPhone)
      );
    }
    if (step === 2) {
      return riderForm.city.trim().length > 0 && riderForm.vehicle.trim().length > 0;
    }
    if (step === 3) {
      const hasValidAadhaar = /^\d{12}$/.test(riderForm.aadhaarNo);
      const hasValidDL = riderForm.vehicle !== 'motorcycle' || riderForm.drivingLicense.trim().length >= 5;
      return hasValidAadhaar && hasValidDL;
    }
    return false;
  };

  const nextStep = () => {
    let fieldsToTouch = [];
    if (step === 1) fieldsToTouch = ['name', 'phone', 'email', 'dob', 'emergencyName', 'emergencyPhone'];
    if (step === 2) fieldsToTouch = ['city'];
    if (step === 3) fieldsToTouch = ['aadhaarNo', 'drivingLicense'];

    const nextTouched = { ...touched };
    const nextErrors = { ...errors };

    fieldsToTouch.forEach(field => {
      nextTouched[field] = true;
      nextErrors[field] = validateField(field, riderForm[field]);
    });

    setTouched(nextTouched);
    setErrors(nextErrors);

    const hasErrors = fieldsToTouch.some(field => nextErrors[field]);
    if (!hasErrors) {
      setStep(prev => prev + 1);
    } else {
      showAlert('Please fix all field errors before proceeding.', 'warning');
    }
  };

  const prevStep = () => setStep(prev => prev - 1);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      showAlert("You must be logged in to apply as a rider", "error");
      return;
    }
    if (!riderJobId) {
      showAlert("Delivery Rider opening is currently unavailable in the database.", "error");
      return;
    }

    const validationError = validateRiderApplication({
      name: riderForm.name,
      city: riderForm.city,
      vehicle: riderForm.vehicle,
      phone: riderForm.phone
    });

    if (validationError) {
      showAlert(validationError, "warning");
      return;
    }

    if (step === 3 && !/^\d{12}$/.test(riderForm.aadhaarNo)) {
      showAlert("Aadhaar Card number must be exactly 12 digits.", "warning");
      return;
    }

    setRiderSubmitting(true);
    try {
      await axios.post('/api/careers', {
        action: 'applyRider',
        jobId: riderJobId,
        name: riderForm.name,
        email: riderForm.email,
        phone: riderForm.phone,
        city: riderForm.city,
        vehicle: riderForm.vehicle,
        resumeUrl: 'https://zingbite-resumes.s3.amazonaws.com/default-rider-resume.pdf' // placeholder
      });
      setRiderSubmitted(true);
      showAlert('Rider application submitted successfully!', 'success');
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to submit rider application.', 'error');
    } finally {
      setRiderSubmitting(false);
    }
  };

  const getInputClass = (name) => {
    if (!touched[name]) return 'rider-input';
    return errors[name] ? 'rider-input error' : 'rider-input valid';
  };

  return (
    <>
      <style>{`
        .rider-onboarding-container {
          max-width: 1200px;
          margin: 40px auto 80px;
          padding: 0 20px;
          font-family: 'Outfit', sans-serif;
        }

        .rider-hero {
          text-align: center;
          padding: 60px 40px;
          border-radius: 16px;
          color: white;
          background: linear-gradient(135deg, #1c1524 0%, #0d0912 100%);
          border: 1px solid rgba(117, 86, 197, 0.15);
          box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
          margin-bottom: 40px;
          position: relative;
          overflow: hidden;
        }

        .rider-hero::before {
          content: '';
          position: absolute;
          inset: 0;
          background: radial-gradient(circle at 70% 30%, rgba(117, 86, 197, 0.12) 0%, transparent 60%);
          pointer-events: none;
        }

        .rider-hero h1 {
          font-size: 3rem;
          font-weight: 800;
          margin-bottom: 16px;
          letter-spacing: -0.5px;
          background: linear-gradient(to right, #fff, #e6dfff);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }

        .rider-hero p {
          font-size: 1.15rem;
          color: #9d94ab;
          max-width: 700px;
          margin: 0 auto 28px;
          line-height: 1.6;
        }

        .rider-stats {
          display: flex;
          justify-content: center;
          gap: 40px;
          flex-wrap: wrap;
        }

        .rider-stat-item {
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        .rider-stat-item strong {
          font-size: 2.2rem;
          color: #8a6be0;
          font-weight: 800;
        }

        .rider-stat-item span {
          font-size: 0.85rem;
          color: #8c7e90;
          text-transform: uppercase;
          letter-spacing: 1px;
          margin-top: 4px;
        }

        .perks-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
          gap: 24px;
          margin-bottom: 50px;
        }

        .perk-card {
          background: var(--surface-card, #1c181a);
          border: 1px solid var(--card-border, rgba(255, 255, 255, 0.08));
          padding: 30px;
          border-radius: 12px;
          transition: all 0.3s ease;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.15);
        }

        .perk-card:hover {
          transform: translateY(-4px);
          border-color: rgba(117, 86, 197, 0.3);
          box-shadow: 0 15px 35px rgba(117, 86, 197, 0.08);
        }

        .perk-icon {
          width: 48px;
          height: 48px;
          border-radius: 8px;
          background: rgba(117, 86, 197, 0.1);
          color: #8a6be0;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 20px;
        }

        .perk-card h3 {
          font-size: 1.25rem;
          font-weight: 700;
          margin: 0 0 10px 0;
          color: var(--text-primary, #f5f0f1);
        }

        .perk-card p {
          color: var(--text-secondary, #968b8e);
          font-size: 0.95rem;
          line-height: 1.6;
          margin: 0;
        }

        .cta-section {
          text-align: center;
          margin: 40px 0;
        }

        .start-onboarding-btn {
          background: #7556c5;
          color: white;
          border: none;
          padding: 16px 36px;
          border-radius: 99px;
          font-size: 1.1rem;
          font-weight: 700;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 10px;
          transition: all 0.3s ease;
          box-shadow: 0 10px 25px rgba(117, 86, 197, 0.3);
        }

        .start-onboarding-btn:hover {
          background: #6445b2;
          transform: translateY(-2px);
          box-shadow: 0 12px 30px rgba(117, 86, 197, 0.4);
        }

        /* Stepper Panel Styles */
        .stepper-card {
          background: var(--surface-card, #1d1819);
          border: 1px solid var(--card-border, rgba(255, 255, 255, 0.08));
          border-radius: 16px;
          box-shadow: 0 20px 45px rgba(0, 0, 0, 0.25);
          overflow: hidden;
          margin-top: 20px;
        }

        .stepper-header {
          display: flex;
          justify-content: space-between;
          border-bottom: 1px solid var(--card-border, rgba(255, 255, 255, 0.08));
          padding: 24px 40px;
          background: rgba(0, 0, 0, 0.15);
        }

        .step-indicator {
          display: flex;
          align-items: center;
          gap: 12px;
          color: var(--text-muted, #7d7376);
          font-weight: 600;
          font-size: 0.95rem;
        }

        .step-indicator.active {
          color: #8a6be0;
        }

        .step-indicator.completed {
          color: var(--success, #138a5b);
        }

        .step-num {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          border: 2px solid currentColor;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.85rem;
          font-weight: 800;
        }

        .step-indicator.completed .step-num {
          background: currentColor;
          color: white;
        }

        .stepper-body {
          padding: 40px;
        }

        .form-grid-2 {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 24px;
        }

        .form-group {
          margin-bottom: 24px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .form-group label {
          font-size: 0.9rem;
          font-weight: 700;
          color: var(--text-primary, #f5f0f1);
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .rider-input {
          height: 48px;
          background: var(--bg-surface, rgba(0, 0, 0, 0.2));
          border: 1px solid var(--border-medium, rgba(255, 255, 255, 0.12));
          border-radius: 8px;
          padding: 0 16px;
          color: var(--text-primary, white);
          font-family: inherit;
          font-size: 0.95rem;
          outline: none;
          transition: all 0.25s ease;
        }

        .rider-input:focus {
          border-color: #8a6be0;
          box-shadow: 0 0 0 3px rgba(117, 86, 197, 0.15);
        }

        .rider-input.error {
          border-color: var(--danger, #c82b43);
          background: rgba(200, 43, 67, 0.05);
        }

        .rider-input.valid {
          border-color: var(--success, #138a5b);
          background: rgba(19, 138, 91, 0.03);
        }

        .error-message {
          color: var(--danger, #c82b43);
          font-size: 0.8rem;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .field-hint {
          font-size: 0.76rem;
          color: var(--text-muted, #7d7376);
        }

        .stepper-actions {
          display: flex;
          justify-content: space-between;
          border-top: 1px solid var(--card-border, rgba(255, 255, 255, 0.08));
          padding: 24px 40px;
          background: rgba(0, 0, 0, 0.1);
        }

        .stepper-btn {
          height: 48px;
          padding: 0 24px;
          border-radius: 8px;
          font-weight: 700;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          transition: all 0.25s ease;
          font-family: inherit;
        }

        .stepper-btn.back {
          background: transparent;
          border: 1px solid var(--card-border, rgba(255, 255, 255, 0.12));
          color: var(--text-secondary, #968b8e);
        }

        .stepper-btn.back:hover {
          background: rgba(255, 255, 255, 0.05);
          color: white;
        }

        .stepper-btn.next {
          background: #7556c5;
          color: white;
          border: none;
          margin-left: auto;
        }

        .stepper-btn.next:hover {
          background: #6445b2;
          transform: translateY(-1px);
        }

        .stepper-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
          transform: none !important;
        }

        .success-panel {
          text-align: center;
          padding: 60px 40px;
        }

        .success-icon-wrapper {
          width: 80px;
          height: 80px;
          border-radius: 50%;
          background: rgba(19, 138, 91, 0.1);
          color: var(--success, #138a5b);
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 24px;
          box-shadow: 0 0 30px rgba(19, 138, 91, 0.2);
        }

        .success-panel h2 {
          font-size: 2rem;
          font-weight: 800;
          color: white;
          margin-bottom: 12px;
        }

        .success-panel p {
          color: var(--text-secondary, #968b8e);
          max-width: 500px;
          margin: 0 auto 30px;
          line-height: 1.6;
        }

        @media (max-width: 768px) {
          .rider-hero h1 {
            font-size: 2.2rem;
          }
          .rider-stats {
            gap: 20px;
          }
          .stepper-header {
            flex-direction: column;
            gap: 16px;
            padding: 20px;
          }
          .stepper-body {
            padding: 20px;
          }
          .form-grid-2 {
            grid-template-columns: 1fr;
          }
          .stepper-actions {
            padding: 20px;
          }
        }
      `}</style>

      <div className="rider-onboarding-container fade-in">
        {!showForm ? (
          <>
            <section className="rider-hero">
              <h1>Ride with ZingBite</h1>
              <p>
                Join our flexible delivery rider fleet. Choose your own hours, match with a nearby hub,
                and enjoy weekly automated payouts and insurance protection.
              </p>
              <div className="rider-stats">
                <div className="rider-stat-item">
                  <strong>Weekly</strong>
                  <span>Payout cycle</span>
                </div>
                <div className="rider-stat-item">
                  <strong>Hub-match</strong>
                  <span>Local zone mapping</span>
                </div>
                <div className="rider-stat-item">
                  <strong>3 Steps</strong>
                  <span>Onboarding flow</span>
                </div>
              </div>
            </section>

            <section className="perks-grid">
              <div className="perk-card">
                <div className="perk-icon"><Clock size={24} /></div>
                <h3>Flexible Scheduling</h3>
                <p>Deliver when you want. Work part-time, full-time, or just during the busy weekend dinner rushes.</p>
              </div>
              <div className="perk-card">
                <div className="perk-icon"><Award size={24} /></div>
                <h3>Insurance & Safety</h3>
                <p>We care about your safety. Enjoy group medical and accident insurance cover while active on deliveries.</p>
              </div>
              <div className="perk-card">
                <div className="perk-icon"><ShieldCheck size={24} /></div>
                <h3>Easy Payouts</h3>
                <p>Earnings and tips are directly deposited into your bank account on a secure weekly automated cycle.</p>
              </div>
            </section>

            <div className="cta-section">
              {!user ? (
                <button className="start-onboarding-btn" onClick={() => navigate('/login?redirect=/ride-with-us')}>
                  Login to Start Application <ChevronRight size={18} />
                </button>
              ) : !riderJobId ? (
                <div style={{ color: 'var(--brand-red)', fontWeight: 'bold' }}>
                  Delivery Rider applications are currently closed. Please check back later.
                </div>
              ) : (
                <button className="start-onboarding-btn" onClick={() => setShowForm(true)}>
                  Start Rider Application <ChevronRight size={18} />
                </button>
              )}
            </div>
          </>
        ) : riderSubmitted ? (
          <div className="stepper-card">
            <div className="success-panel">
              <div className="success-icon-wrapper"><CheckCircle size={40} /></div>
              <h2>Application Submitted Successfully!</h2>
              <p>
                Your registration has been received! We have initialized your profile and sent onboarding details.
                You can track your application status under "My Applications" in the Career Portal.
              </p>
              <button className="start-onboarding-btn" onClick={() => navigate('/careers?tab=applications')}>
                Go to Career Portal
              </button>
            </div>
          </div>
        ) : (
          <div className="stepper-card">
            <header className="stepper-header">
              <div className={`step-indicator ${step === 1 ? 'active' : step > 1 ? 'completed' : ''}`}>
                <span className="step-num">{step > 1 ? '✓' : '1'}</span>
                <span>Personal Info</span>
              </div>
              <div className={`step-indicator ${step === 2 ? 'active' : step > 2 ? 'completed' : ''}`}>
                <span className="step-num">{step > 2 ? '✓' : '2'}</span>
                <span>Vehicle & Zone</span>
              </div>
              <div className={`step-indicator ${step === 3 ? 'active' : ''}`}>
                <span className="step-num">3</span>
                <span>Identity Verification</span>
              </div>
            </header>

            <form onSubmit={handleSubmit} className="stepper-body">
              {step === 1 && (
                <div className="form-step-content fade-in">
                  <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '24px', color: 'var(--text-primary)' }}>Personal Profile</h2>
                  <div className="form-grid-2">
                    <div className="form-group">
                      <label htmlFor="name"><User size={14} /> Full Name *</label>
                      <input
                        id="name"
                        name="name"
                        type="text"
                        className={getInputClass('name')}
                        placeholder="Enter full name"
                        value={riderForm.name}
                        onChange={e => handleChange('name', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      {touched.name && errors.name && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.name}</span>
                      )}
                    </div>
                    <div className="form-group">
                      <label htmlFor="dob"><Calendar size={14} /> Date of Birth *</label>
                      <input
                        id="dob"
                        name="dob"
                        type="date"
                        className={getInputClass('dob')}
                        value={riderForm.dob}
                        onChange={e => handleChange('dob', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      <span className="field-hint">Must be 18 or older to apply.</span>
                      {touched.dob && errors.dob && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.dob}</span>
                      )}
                    </div>
                  </div>

                  <div className="form-grid-2">
                    <div className="form-group">
                      <label htmlFor="email"><Mail size={14} /> Contact Email Address *</label>
                      <input
                        id="email"
                        name="email"
                        type="email"
                        className={getInputClass('email')}
                        placeholder="name@domain.com"
                        value={riderForm.email}
                        onChange={e => handleChange('email', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      {touched.email && errors.email && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.email}</span>
                      )}
                    </div>
                    <div className="form-group">
                      <label htmlFor="phone"><Phone size={14} /> Mobile Number *</label>
                      <input
                        id="phone"
                        name="phone"
                        type="tel"
                        maxLength="10"
                        className={getInputClass('phone')}
                        placeholder="10-digit mobile number"
                        value={riderForm.phone}
                        onChange={e => handleChange('phone', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      <span className="field-hint">10 digits. SMS alerts will be sent here.</span>
                      {touched.phone && errors.phone && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.phone}</span>
                      )}
                    </div>
                  </div>

                  <hr style={{ border: '0', borderTop: '1px solid rgba(255,255,255,0.06)', margin: '20px 0' }} />

                  <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '16px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}><Heart size={14} color="#f7374f" /> Emergency Contact</h3>
                  <div className="form-grid-2">
                    <div className="form-group">
                      <label htmlFor="emergencyName">Contact Name *</label>
                      <input
                        id="emergencyName"
                        name="emergencyName"
                        type="text"
                        className={getInputClass('emergencyName')}
                        placeholder="Name of contact person"
                        value={riderForm.emergencyName}
                        onChange={e => handleChange('emergencyName', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      {touched.emergencyName && errors.emergencyName && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.emergencyName}</span>
                      )}
                    </div>
                    <div className="form-group">
                      <label htmlFor="emergencyPhone">Contact Phone *</label>
                      <input
                        id="emergencyPhone"
                        name="emergencyPhone"
                        type="tel"
                        maxLength="10"
                        className={getInputClass('emergencyPhone')}
                        placeholder="10-digit emergency phone"
                        value={riderForm.emergencyPhone}
                        onChange={e => handleChange('emergencyPhone', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      {touched.emergencyPhone && errors.emergencyPhone && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.emergencyPhone}</span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="form-step-content fade-in">
                  <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '24px', color: 'var(--text-primary)' }}>Vehicle & Delivery Zone</h2>
                  <div className="form-grid-2">
                    <div className="form-group">
                      <label htmlFor="vehicle"><Bike size={14} /> Vehicle Mode</label>
                      <select
                        id="vehicle"
                        className="rider-input"
                        value={riderForm.vehicle}
                        onChange={e => handleChange('vehicle', e.target.value)}
                      >
                        <option value="bike">Bicycle / Electric Cycle</option>
                        <option value="motorcycle">Motorcycle / Scooter</option>
                        <option value="walk">On Foot (Limited sectors)</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label htmlFor="city">Hub City / Area *</label>
                      <input
                        id="city"
                        name="city"
                        type="text"
                        className={getInputClass('city')}
                        placeholder="e.g. Bangalore, Nellore"
                        value={riderForm.city}
                        onChange={e => handleChange('city', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      {touched.city && errors.city && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.city}</span>
                      )}
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Selected Zone Address</label>
                    <input
                      name="address"
                      type="text"
                      className="rider-input"
                      style={{ opacity: 0.8 }}
                      disabled
                      placeholder="Hub location coordinates"
                      value={riderForm.address}
                    />
                  </div>

                  <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <button
                      type="button"
                      className="stepper-btn next"
                      style={{ alignSelf: 'flex-start', height: '36px', padding: '0 16px', fontSize: '0.85rem' }}
                      onClick={detectLocation}
                    >
                      <MapPin size={14} /> {geocoding ? 'Detecting...' : 'Auto-Detect Hub Zone'}
                    </button>
                    <div
                      ref={mapRef}
                      style={{
                        height: '220px',
                        borderRadius: '8px',
                        border: '1px solid var(--card-border, rgba(255, 255, 255, 0.12))',
                        zIndex: 1,
                        background: '#110c0e'
                      }}
                    />
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="form-step-content fade-in">
                  <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '24px', color: 'var(--text-primary)' }}>Identity Verification</h2>
                  <div className="form-group">
                    <label htmlFor="aadhaarNo"><Lock size={14} /> Aadhaar Card Number *</label>
                    <input
                      id="aadhaarNo"
                      name="aadhaarNo"
                      type="text"
                      maxLength="12"
                      className={getInputClass('aadhaarNo')}
                      placeholder="12-digit Aadhaar Number"
                      value={riderForm.aadhaarNo}
                      onChange={e => handleChange('aadhaarNo', e.target.value)}
                      onBlur={handleBlur}
                      required
                    />
                    <span className="field-hint">Must be exactly 12 digits.</span>
                    {touched.aadhaarNo && errors.aadhaarNo && (
                      <span className="error-message"><AlertCircle size={12} /> {errors.aadhaarNo}</span>
                    )}
                  </div>

                  {riderForm.vehicle === 'motorcycle' && (
                    <div className="form-group">
                      <label htmlFor="drivingLicense">Driving License Number *</label>
                      <input
                        id="drivingLicense"
                        name="drivingLicense"
                        type="text"
                        className={getInputClass('drivingLicense')}
                        placeholder="Enter valid Driving License"
                        value={riderForm.drivingLicense}
                        onChange={e => handleChange('drivingLicense', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      <span className="field-hint">Required for motorized vehicle options.</span>
                      {touched.drivingLicense && errors.drivingLicense && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.drivingLicense}</span>
                      )}
                    </div>
                  )}
                </div>
              )}

              <footer className="stepper-actions">
                {step > 1 && (
                  <button type="button" className="stepper-btn back" onClick={prevStep}>
                    <ChevronLeft size={16} /> Back
                  </button>
                )}
                {step < 3 ? (
                  <button
                    type="button"
                    className="stepper-btn next"
                    onClick={nextStep}
                    disabled={!isStepValid()}
                  >
                    Next Step <ChevronRight size={16} />
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="stepper-btn next"
                    style={{ background: 'var(--success, #138a5b)' }}
                    disabled={riderSubmitting || !isStepValid()}
                  >
                    {riderSubmitting ? 'Submitting...' : 'Apply as Rider'} <Send size={16} />
                  </button>
                )}
              </footer>
            </form>
          </div>
        )}
      </div>
    </>
  );
};

export default RideWithUs;
