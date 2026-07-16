import { useState, useEffect, useContext, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import {
  normalizeAadhaar,
  normalizeFssaiLicense,
  normalizeGstin,
  normalizeMobile,
  validatePartnerApplication
} from '../utils/applicationValidation';
import {
  Send,
  CheckCircle,
  MapPin,
  Phone,
  Building2,
  Mail,
  User,
  ShieldCheck,
  Award,
  TrendingUp,
  ChevronRight,
  ChevronLeft,
  AlertCircle
} from 'lucide-react';

const PartnerWithUs = () => {
  const navigate = useNavigate();
  const { showAlert } = useModal();
  const { user } = useContext(AuthContext);

  const [step, setStep] = useState(1); // Onboarding Steps: 1, 2, 3, 4
  const [showForm, setShowForm] = useState(false);
  const [partnerSubmitting, setPartnerSubmitting] = useState(false);
  const [partnerSubmitted, setPartnerSubmitted] = useState(false);

  // Form state
  const [partnerForm, setPartnerForm] = useState({
    restName: '',
    owner: '',
    email: user?.email || '',
    phone: '',
    city: '',
    cuisine: '',
    address: '',
    licenseNo: '',
    aadhaarNo: '',
    gstNo: '',
    kitchenType: 'Cloud Kitchen',
    prepTime: '25 mins',
    outletSize: 'Medium'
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

  // Sync user email when loaded
  useEffect(() => {
    if (user?.email) {
      setPartnerForm(prev => ({
        ...prev,
        email: prev.email || user.email,
        owner: prev.owner || user.username || user.userName || ''
      }));
    }
  }, [user]);

  // Handle Leaflet Scripts injection
  useEffect(() => {
    if (!showForm || step !== 4) return;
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
        setPartnerForm(prev => ({ ...prev, address: addr, city: city || prev.city }));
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
    if (!leafletLoaded || !mapRef.current || step !== 4 || !showForm) {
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
      case 'restName':
        if (!value.trim()) error = 'Restaurant name is required.';
        else if (value.trim().length < 2) error = 'Name must be at least 2 characters.';
        break;
      case 'owner':
        if (!value.trim()) error = 'Owner name is required.';
        else if (value.trim().length < 2) error = 'Owner name must be at least 2 characters.';
        break;
      case 'cuisine':
        if (!value.trim()) error = 'Cuisine type is required.';
        break;
      case 'email':
        if (!value.trim()) error = 'Email is required.';
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) error = 'Invalid email address format.';
        break;
      case 'phone':
        if (!value.trim()) error = 'Mobile number is required.';
        else if (!/^\d{10}$/.test(value)) error = 'Mobile number must be exactly 10 digits.';
        break;
      case 'licenseNo':
        if (!value.trim()) error = 'FSSAI License is required.';
        else if (!/^\d{14}$/.test(value)) error = 'FSSAI license must be exactly 14 digits.';
        break;
      case 'aadhaarNo':
        if (!value.trim()) error = 'Owner Aadhaar card is required.';
        else if (!/^\d{12}$/.test(value)) error = 'Aadhaar number must be exactly 12 digits.';
        break;
      case 'gstNo':
        if (!value.trim()) error = 'GSTIN is required.';
        else if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value)) {
          error = 'Invalid 15-character GSTIN format.';
        }
        break;
      case 'city':
        if (!value.trim()) error = 'Hub city is required.';
        break;
      case 'address':
        if (!value.trim()) error = 'Restaurant Address is required.';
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
    if (name === 'phone') normalizedVal = normalizeMobile(value);
    if (name === 'licenseNo') normalizedVal = normalizeFssaiLicense(value);
    if (name === 'aadhaarNo') normalizedVal = normalizeAadhaar(value);
    if (name === 'gstNo') normalizedVal = normalizeGstin(value);

    setPartnerForm(prev => ({ ...prev, [name]: normalizedVal }));
    if (touched[name]) {
      setErrors(prev => ({ ...prev, [name]: validateField(name, normalizedVal) }));
    }
  };

  const isStepValid = () => {
    if (step === 1) {
      return partnerForm.restName.trim().length >= 2 && partnerForm.cuisine.trim().length > 0;
    }
    if (step === 2) {
      return (
        partnerForm.owner.trim().length >= 2 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(partnerForm.email) &&
        /^\d{10}$/.test(partnerForm.phone)
      );
    }
    if (step === 3) {
      return (
        /^\d{14}$/.test(partnerForm.licenseNo) &&
        /^\d{12}$/.test(partnerForm.aadhaarNo) &&
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(partnerForm.gstNo)
      );
    }
    if (step === 4) {
      return partnerForm.city.trim().length > 0 && partnerForm.address.trim().length > 0;
    }
    return false;
  };

  const nextStep = () => {
    // Touch all fields in the current step to trigger error displays
    let fieldsToTouch = [];
    if (step === 1) fieldsToTouch = ['restName', 'cuisine'];
    if (step === 2) fieldsToTouch = ['owner', 'email', 'phone'];
    if (step === 3) fieldsToTouch = ['licenseNo', 'aadhaarNo', 'gstNo'];
    
    const nextTouched = { ...touched };
    const nextErrors = { ...errors };
    
    fieldsToTouch.forEach(field => {
      nextTouched[field] = true;
      nextErrors[field] = validateField(field, partnerForm[field]);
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
      showAlert("You must be logged in to apply as a partner", "error");
      return;
    }

    const validationError = validatePartnerApplication(partnerForm);
    if (validationError) {
      showAlert(validationError, "warning");
      return;
    }

    setPartnerSubmitting(true);
    try {
      await axios.post('/api/restaurant-admin', {
        action: 'submitRestaurantRequest',
        name: partnerForm.restName,
        owner: partnerForm.owner,
        email: partnerForm.email,
        phone: partnerForm.phone,
        city: partnerForm.city,
        cuisine: partnerForm.cuisine || 'Multi-Cuisine',
        address: partnerForm.address,
        deliveryTime: partnerForm.prepTime,
        imagePath: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=2070&auto=format&fit=crop',
        licenseNo: partnerForm.licenseNo,
        aadhaarNo: partnerForm.aadhaarNo,
        gstNo: partnerForm.gstNo
      });
      setPartnerSubmitted(true);
      showAlert('Application submitted successfully!', 'success');
    } catch (err) {
      showAlert(err.response?.data?.error || 'Failed to submit partner application.', 'error');
    } finally {
      setPartnerSubmitting(false);
    }
  };

  const getInputClass = (name) => {
    if (!touched[name]) return 'partner-input';
    return errors[name] ? 'partner-input error' : 'partner-input valid';
  };

  return (
    <>
      <style>{`
        .partner-onboarding-container {
          max-width: 1200px;
          margin: 40px auto 80px;
          padding: 0 20px;
          font-family: 'Outfit', sans-serif;
        }

        .partner-hero {
          text-align: center;
          padding: 60px 40px;
          border-radius: 16px;
          color: white;
          background: linear-gradient(135deg, #1f1215 0%, #11090a 100%);
          border: 1px solid rgba(247, 55, 79, 0.15);
          box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
          margin-bottom: 40px;
          position: relative;
          overflow: hidden;
        }

        .partner-hero::before {
          content: '';
          position: absolute;
          inset: 0;
          background: radial-gradient(circle at 70% 30%, rgba(247, 55, 79, 0.12) 0%, transparent 60%);
          pointer-events: none;
        }

        .partner-hero h1 {
          font-size: 3rem;
          font-weight: 800;
          margin-bottom: 16px;
          letter-spacing: -0.5px;
          background: linear-gradient(to right, #fff, #ffccd2);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }

        .partner-hero p {
          font-size: 1.15rem;
          color: #a89a9c;
          max-width: 700px;
          margin: 0 auto 28px;
          line-height: 1.6;
        }

        .partner-stats {
          display: flex;
          justify-content: center;
          gap: 40px;
          flex-wrap: wrap;
        }

        .partner-stat-item {
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        .partner-stat-item strong {
          font-size: 2.2rem;
          color: var(--brand-red, #f7374f);
          font-weight: 800;
        }

        .partner-stat-item span {
          font-size: 0.85rem;
          color: #8c7e80;
          text-transform: uppercase;
          letter-spacing: 1px;
          margin-top: 4px;
        }

        .benefits-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
          gap: 24px;
          margin-bottom: 50px;
        }

        .benefit-card {
          background: var(--surface-card, #1d1819);
          border: 1px solid var(--card-border, rgba(255, 255, 255, 0.08));
          padding: 30px;
          border-radius: 12px;
          transition: all 0.3s ease;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.15);
        }

        .benefit-card:hover {
          transform: translateY(-4px);
          border-color: rgba(247, 55, 79, 0.3);
          box-shadow: 0 15px 35px rgba(247, 55, 79, 0.08);
        }

        .benefit-icon {
          width: 48px;
          height: 48px;
          border-radius: 8px;
          background: rgba(247, 55, 79, 0.1);
          color: var(--brand-red, #f7374f);
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 20px;
        }

        .benefit-card h3 {
          font-size: 1.25rem;
          font-weight: 700;
          margin: 0 0 10px 0;
          color: var(--text-primary, #f5f0f1);
        }

        .benefit-card p {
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
          background: var(--brand-red, #f7374f);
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
          box-shadow: 0 10px 25px rgba(247, 55, 79, 0.3);
        }

        .start-onboarding-btn:hover {
          background: #df253d;
          transform: translateY(-2px);
          box-shadow: 0 12px 30px rgba(247, 55, 79, 0.4);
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
          color: var(--brand-red, #f7374f);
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

        .partner-input {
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

        .partner-input:focus {
          border-color: var(--brand-red, #f7374f);
          box-shadow: 0 0 0 3px rgba(247, 55, 79, 0.15);
        }

        .partner-input.error {
          border-color: var(--danger, #c82b43);
          background: rgba(200, 43, 67, 0.05);
        }

        .partner-input.valid {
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
          background: var(--brand-red, #f7374f);
          color: white;
          border: none;
          margin-left: auto;
        }

        .stepper-btn.next:hover {
          background: #df253d;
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
          .partner-hero h1 {
            font-size: 2.2rem;
          }
          .partner-stats {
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

      <div className="partner-onboarding-container fade-in">
        {!showForm ? (
          <>
            <section className="partner-hero">
              <h1>Partner with ZingBite</h1>
              <p>
                List your restaurant on a high-performing food delivery network. Enjoy swift merchant onboarding, 
                dedicated logistics, and visual dashboards designed to grow your culinary brand.
              </p>
              <div className="partner-stats">
                <div className="partner-stat-item">
                  <strong>2 Days</strong>
                  <span>Onboarding review</span>
                </div>
                <div className="partner-stat-item">
                  <strong>500+</strong>
                  <span>Active Kitchens</span>
                </div>
                <div className="partner-stat-item">
                  <strong>30 Min</strong>
                  <span>Average Delivery</span>
                </div>
              </div>
            </section>

            <section className="benefits-grid">
              <div className="benefit-card">
                <div className="benefit-icon"><TrendingUp size={24} /></div>
                <h3>Visual Sales Insights</h3>
                <p>Track your orders, average preparation speeds, popular menu items, and overall earnings with premium dashboards.</p>
              </div>
              <div className="benefit-card">
                <div className="benefit-icon"><Award size={24} /></div>
                <h3>Culinary Quality First</h3>
                <p>We respect food preparation. Our rider fleet operates hubs locally to ensure swift deliveries without compromise.</p>
              </div>
              <div className="benefit-card">
                <div className="benefit-icon"><ShieldCheck size={24} /></div>
                <h3>Transparent Commissions</h3>
                <p>No hidden charges, weekly automated payouts, and clear onboarding contracts that respect your kitchen economics.</p>
              </div>
            </section>

            <div className="cta-section">
              {!user ? (
                <button className="start-onboarding-btn" onClick={() => navigate('/login?redirect=/partner-with-us')}>
                  Login to Start Application <ChevronRight size={18} />
                </button>
              ) : (
                <button className="start-onboarding-btn" onClick={() => setShowForm(true)}>
                  Start Partnership Form <ChevronRight size={18} />
                </button>
              )}
            </div>
          </>
        ) : partnerSubmitted ? (
          <div className="stepper-card">
            <div className="success-panel">
              <div className="success-icon-wrapper"><CheckCircle size={40} /></div>
              <h2>Application Submitted Successfully!</h2>
              <p>
                Thank you for applying to partner with ZingBite. Our merchant onboarding team will audit your 
                documents and get back to you at <strong>{partnerForm.email}</strong> within 2 business days.
              </p>
              <button className="start-onboarding-btn" onClick={() => navigate('/')}>
                Return to Home
              </button>
            </div>
          </div>
        ) : (
          <div className="stepper-card">
            <header className="stepper-header">
              <div className={`step-indicator ${step === 1 ? 'active' : step > 1 ? 'completed' : ''}`}>
                <span className="step-num">{step > 1 ? '✓' : '1'}</span>
                <span>Kitchen Info</span>
              </div>
              <div className={`step-indicator ${step === 2 ? 'active' : step > 2 ? 'completed' : ''}`}>
                <span className="step-num">{step > 2 ? '✓' : '2'}</span>
                <span>Contact Details</span>
              </div>
              <div className={`step-indicator ${step === 3 ? 'active' : step > 3 ? 'completed' : ''}`}>
                <span className="step-num">{step > 3 ? '✓' : '3'}</span>
                <span>Verification & Docs</span>
              </div>
              <div className={`step-indicator ${step === 4 ? 'active' : ''}`}>
                <span className="step-num">4</span>
                <span>Outlet Location</span>
              </div>
            </header>

            <form onSubmit={handleSubmit} className="stepper-body">
              {step === 1 && (
                <div className="form-step-content fade-in">
                  <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '24px', color: 'var(--text-primary)' }}>Restaurant Profile</h2>
                  <div className="form-grid-2">
                    <div className="form-group">
                      <label htmlFor="restName">Restaurant Name *</label>
                      <input
                        id="restName"
                        name="restName"
                        type="text"
                        className={getInputClass('restName')}
                        placeholder="e.g. Spice Hub"
                        value={partnerForm.restName}
                        onChange={e => handleChange('restName', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      {touched.restName && errors.restName && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.restName}</span>
                      )}
                    </div>
                    <div className="form-group">
                      <label htmlFor="cuisine">Cuisine Type *</label>
                      <input
                        id="cuisine"
                        name="cuisine"
                        type="text"
                        className={getInputClass('cuisine')}
                        placeholder="e.g. Chinese, Italian, Multi-Cuisine"
                        value={partnerForm.cuisine}
                        onChange={e => handleChange('cuisine', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      {touched.cuisine && errors.cuisine && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.cuisine}</span>
                      )}
                    </div>
                  </div>

                  <div className="form-grid-2">
                    <div className="form-group">
                      <label htmlFor="kitchenType">Kitchen Setup</label>
                      <select
                        id="kitchenType"
                        className="partner-input"
                        value={partnerForm.kitchenType}
                        onChange={e => handleChange('kitchenType', e.target.value)}
                      >
                        <option value="Cloud Kitchen">Cloud Kitchen / Takeaway</option>
                        <option value="Fine Dine">Fine Dine Restaurant</option>
                        <option value="Quick Service Restaurant">Quick Service Restaurant (QSR)</option>
                        <option value="Cafe & Bakery">Cafe & Bakery</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label htmlFor="outletSize">Outlet Size</label>
                      <select
                        id="outletSize"
                        className="partner-input"
                        value={partnerForm.outletSize}
                        onChange={e => handleChange('outletSize', e.target.value)}
                      >
                        <option value="Small">Small (under 500 sq ft)</option>
                        <option value="Medium">Medium (500 - 1500 sq ft)</option>
                        <option value="Large">Large (above 1500 sq ft)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="form-step-content fade-in">
                  <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '24px', color: 'var(--text-primary)' }}>Contact & Owner Info</h2>
                  <div className="form-group">
                    <label htmlFor="owner"><User size={14} /> Full Owner Name *</label>
                    <input
                      id="owner"
                      name="owner"
                      type="text"
                      className={getInputClass('owner')}
                      placeholder="Enter owner's legal name"
                      value={partnerForm.owner}
                      onChange={e => handleChange('owner', e.target.value)}
                      onBlur={handleBlur}
                      required
                    />
                    {touched.owner && errors.owner && (
                      <span className="error-message"><AlertCircle size={12} /> {errors.owner}</span>
                    )}
                  </div>

                  <div className="form-grid-2">
                    <div className="form-group">
                      <label htmlFor="email"><Mail size={14} /> Contact Email Address *</label>
                      <input
                        id="email"
                        name="email"
                        type="email"
                        className={getInputClass('email')}
                        placeholder="owner@restaurant.com"
                        value={partnerForm.email}
                        onChange={e => handleChange('email', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      {touched.email && errors.email && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.email}</span>
                      )}
                    </div>
                    <div className="form-group">
                      <label htmlFor="phone"><Phone size={14} /> Owner Mobile Number *</label>
                      <input
                        id="phone"
                        name="phone"
                        type="tel"
                        maxLength="10"
                        className={getInputClass('phone')}
                        placeholder="10-digit mobile number"
                        value={partnerForm.phone}
                        onChange={e => handleChange('phone', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      <span className="field-hint">Used for order alert notifications.</span>
                      {touched.phone && errors.phone && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.phone}</span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="form-step-content fade-in">
                  <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '24px', color: 'var(--text-primary)' }}>Onboarding Documents & Identifiers</h2>
                  <div className="form-group">
                    <label htmlFor="licenseNo">FSSAI License Number *</label>
                    <input
                      id="licenseNo"
                      name="licenseNo"
                      type="text"
                      maxLength="14"
                      className={getInputClass('licenseNo')}
                      placeholder="14-digit FSSAI License Number"
                      value={partnerForm.licenseNo}
                      onChange={e => handleChange('licenseNo', e.target.value)}
                      onBlur={handleBlur}
                      required
                    />
                    <span className="field-hint">Must be exactly 14 digits.</span>
                    {touched.licenseNo && errors.licenseNo && (
                      <span className="error-message"><AlertCircle size={12} /> {errors.licenseNo}</span>
                    )}
                  </div>

                  <div className="form-grid-2">
                    <div className="form-group">
                      <label htmlFor="aadhaarNo">Owner Aadhaar Card *</label>
                      <input
                        id="aadhaarNo"
                        name="aadhaarNo"
                        type="text"
                        maxLength="12"
                        className={getInputClass('aadhaarNo')}
                        placeholder="12-digit Aadhaar Card Number"
                        value={partnerForm.aadhaarNo}
                        onChange={e => handleChange('aadhaarNo', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      <span className="field-hint">Must be exactly 12 digits.</span>
                      {touched.aadhaarNo && errors.aadhaarNo && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.aadhaarNo}</span>
                      )}
                    </div>
                    <div className="form-group">
                      <label htmlFor="gstNo">GSTIN (GST Number) *</label>
                      <input
                        id="gstNo"
                        name="gstNo"
                        type="text"
                        maxLength="15"
                        className={getInputClass('gstNo')}
                        placeholder="15-character GSTIN"
                        value={partnerForm.gstNo}
                        onChange={e => handleChange('gstNo', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      <span className="field-hint">e.g. 22AAAAA1111A1Z1</span>
                      {touched.gstNo && errors.gstNo && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.gstNo}</span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="form-step-content fade-in">
                  <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '24px', color: 'var(--text-primary)' }}>Outlet Location</h2>
                  <div className="form-grid-2">
                    <div className="form-group">
                      <label htmlFor="city">Hub City *</label>
                      <input
                        id="city"
                        name="city"
                        type="text"
                        className={getInputClass('city')}
                        placeholder="City name"
                        value={partnerForm.city}
                        onChange={e => handleChange('city', e.target.value)}
                        onBlur={handleBlur}
                        required
                      />
                      {touched.city && errors.city && (
                        <span className="error-message"><AlertCircle size={12} /> {errors.city}</span>
                      )}
                    </div>
                    <div className="form-group">
                      <label htmlFor="prepTime">Average Preparation Time</label>
                      <select
                        id="prepTime"
                        className="partner-input"
                        value={partnerForm.prepTime}
                        onChange={e => handleChange('prepTime', e.target.value)}
                      >
                        <option value="15 mins">15 minutes (Quick snacks)</option>
                        <option value="25 mins">25 minutes (Standard dining)</option>
                        <option value="35 mins">35 minutes (Biryani / grills)</option>
                        <option value="45 mins">45 minutes (Slow cooks)</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="address">Restaurant Address *</label>
                    <input
                      id="address"
                      name="address"
                      type="text"
                      className={getInputClass('address')}
                      placeholder="Outlet location address"
                      value={partnerForm.address}
                      onChange={e => handleChange('address', e.target.value)}
                      onBlur={handleBlur}
                      required
                    />
                    {touched.address && errors.address && (
                      <span className="error-message"><AlertCircle size={12} /> {errors.address}</span>
                    )}
                  </div>

                  <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <button
                      type="button"
                      className="stepper-btn next"
                      style={{ alignSelf: 'flex-start', height: '36px', padding: '0 16px', fontSize: '0.85rem' }}
                      onClick={detectLocation}
                    >
                      <MapPin size={14} /> {geocoding ? 'Detecting...' : 'Auto-Detect Restaurant Coordinates'}
                    </button>
                    <div
                      ref={mapRef}
                      style={{
                        height: '240px',
                        borderRadius: '8px',
                        border: '1px solid var(--card-border, rgba(255, 255, 255, 0.12))',
                        zIndex: 1,
                        background: '#110c0e'
                      }}
                    />
                  </div>
                </div>
              )}

              <footer className="stepper-actions">
                {step > 1 && (
                  <button type="button" className="stepper-btn back" onClick={prevStep}>
                    <ChevronLeft size={16} /> Back
                  </button>
                )}
                {step < 4 ? (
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
                    disabled={partnerSubmitting || !isStepValid()}
                  >
                    {partnerSubmitting ? 'Registering...' : 'Submit Partnership Application'} <Send size={16} />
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

export default PartnerWithUs;
