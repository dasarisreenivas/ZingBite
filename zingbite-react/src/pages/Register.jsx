import { useState, useRef, useEffect, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { AlertTriangle, Loader, ChevronDown, MapPin, Flame, Mail, Lock, User, Phone, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { AuthContext, setCsrfToken } from '../context/AuthContext';
import AnimatedCheckbox from '../components/ui/AnimatedCheckbox';

const Register = () => {
  const [formData, setFormData] = useState({
    username: '', email: '', mobile: '', password: '', confirmPassword: '', address: '', role: 'customer',
    latitude: null, longitude: null, city: ''
  });
  const [countryCode, setCountryCode] = useState('91');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [leafletLoaded, setLeafletLoaded] = useState(typeof window !== 'undefined' && !!window.L);
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const [focusedField, setFocusedField] = useState(null);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const navigate = useNavigate();
  const { updateUser } = useContext(AuthContext);

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser or is blocked in insecure contexts.");
      return;
    }
    setGeocoding(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18`);
          const data = await response.json();
          if (data) {
            const addr = data.display_name || '';
            const cityName = data.address?.city || data.address?.town || data.address?.village || data.address?.suburb || '';
            setFormData(prev => ({ 
              ...prev, 
              address: addr,
              latitude: latitude,
              longitude: longitude,
              city: cityName
            }));
          }
        } catch (err) {
          console.error("Reverse geocoding error:", err);
          setError("Failed to geocode address from coordinates.");
        } finally {
          setGeocoding(false);
        }
      },
      (err) => {
        setError("Error retrieving location: " + err.message);
        setGeocoding(false);
      }
    );
  };

  useEffect(() => {
    if (window.L) { setLeafletLoaded(true); return; }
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
          if (window.L) { setLeafletLoaded(true); clearInterval(interval); }
        }, 50);
      };
      document.body.appendChild(script);
    }
  }, []);

  const countryPhoneLengths = {
    '91': { label: '+91 (IN)', length: 10 },
    '1': { label: '+1 (US)', length: 10 },
    '44': { label: '+44 (UK)', length: 10 },
    '971': { label: '+971 (UAE)', length: 9 }
  };

  const handleChange = (e) => setFormData({...formData, [e.target.name]: e.target.value});

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    
    if (!agreedToTerms) {
      setError('You must agree to the Terms & Conditions');
      return;
    }

    const requiredLength = countryPhoneLengths[countryCode].length;
    const cleanMobile = formData.mobile.replace(/\D/g, '');
    
    if (cleanMobile.length !== requiredLength) {
      setError(`Mobile number for this country must be exactly ${requiredLength} digits`);
      return;
    }

    setLoading(true);
    try {
      const submissionData = {
        ...formData,
        mobile: `${countryCode}${cleanMobile}`
      };
      
      const res = await axios.post('/api/register', submissionData);
      if(res.data.success) {
        if (res.data.csrfToken) {
          setCsrfToken(res.data.csrfToken);
        }
        if (res.data.user) {
          updateUser(res.data.user);
        }
        navigate('/');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!leafletLoaded || !mapRef.current || formData.latitude == null || formData.longitude == null) return;
    const L = window.L;
    if (!L) return;
    if (mapInstanceRef.current) return;
    const lat = formData.latitude ?? 12.9716;
    const lng = formData.longitude ?? 77.5946;
    const map = L.map(mapRef.current).setView([lat, lng], 14);
    mapInstanceRef.current = map;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    setTimeout(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    }, 200);
    const customIcon = L.divIcon({
      html: '<div style="font-size:24px;text-align:center;line-height:24px;">📍</div>',
      className: 'custom-register-marker', iconSize: [24, 24], iconAnchor: [12, 12]
    });
    const marker = L.marker([lat, lng], { icon: customIcon, draggable: true }).addTo(map);
    markerRef.current = marker;
    const reverseGeocodeRegister = async (lat, lng) => {
      try {
        const resp = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18`);
        const data = await resp.json();
        if (data) {
          const addr = data.display_name || '';
          const cityName = data.address?.city || data.address?.town || data.address?.village || data.address?.suburb || '';
          setFormData(prev => ({ ...prev, address: addr, latitude: lat, longitude: lng, city: cityName }));
        }
      } catch (e) { console.error("Reverse geocode error:", e); }
    };
    marker.on('dragend', () => {
      const ll = marker.getLatLng();
      reverseGeocodeRegister(ll.lat, ll.lng);
    });
    map.on('click', (e) => {
      marker.setLatLng(e.latlng);
      reverseGeocodeRegister(e.latlng.lat, e.latlng.lng);
    });
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
    };
  }, [leafletLoaded, formData.latitude, formData.longitude]);

  return (
    <>
      <style>{`
        /* ── Base Layout ── */
        .register-page {
          display: flex;
          min-height: calc(100vh - 72px);
          height: calc(100vh - 72px);
          max-height: calc(100vh - 72px);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, 'Outfit', sans-serif;
          overflow: hidden;
          background: #f4f5f8;
          color: #111827;
          transition: background-color 0.25s ease, color 0.25s ease;
        }

        .register-hero {
          flex: 1.05;
          height: 100%;
          position: relative;
          overflow: hidden;
          display: none;
        }

        @media (min-width: 960px) {
          .register-hero { display: block; }
        }

        .register-hero img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          filter: brightness(0.68) contrast(1.08);
          transition: transform 8s ease;
        }

        .register-hero:hover img {
          transform: scale(1.04);
        }

        .register-hero-overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, rgba(255, 42, 95, 0.35) 0%, rgba(20, 20, 20, 0.78) 100%);
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          text-align: center;
          padding: 40px;
        }

        .register-hero-overlay::before {
          content: '';
          position: absolute;
          inset: 0;
          background: radial-gradient(ellipse at 50% 75%, rgba(255, 42, 95, 0.2) 0%, transparent 65%);
        }

        .register-hero-overlay h2 {
          font-size: 3.2rem;
          font-weight: 800;
          color: #ffffff;
          margin-bottom: 14px;
          line-height: 1.1;
          position: relative;
        }

        .register-hero-overlay p {
          color: rgba(255, 255, 255, 0.88);
          font-size: 1.1rem;
          max-width: 400px;
          position: relative;
        }

        .hero-flame {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          margin-top: 24px;
          padding: 9px 20px;
          border-radius: 30px;
          background: rgba(255, 255, 255, 0.16);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25), inset 0 1px 3px rgba(255, 255, 255, 0.25);
          color: #ffffff;
          font-size: 0.86rem;
          font-weight: 600;
          position: relative;
          backdrop-filter: blur(10px);
        }

        /* ── Form Section & Molded Convex Card ── */
        .register-form-section {
          flex: 1.25;
          height: 100%;
          max-height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px 20px;
          overflow: hidden;
          background:
            radial-gradient(circle at 80% 12%, rgba(247, 55, 79, 0.08), transparent 280px),
            linear-gradient(180deg, rgba(247, 55, 79, 0.035) 0%, #f4f5f8 42%);
          position: relative;
          transition: background 0.25s ease;
        }

        .register-card-wrapper {
          perspective: 1200px;
          width: 100%;
          max-width: 560px;
          max-height: calc(100vh - 96px);
          display: flex;
          justify-content: center;
        }

        .register-form-container {
          width: 100%;
          max-width: 560px;
          max-height: calc(100vh - 100px);
          overflow-y: auto;
          overflow-x: hidden;
          border-radius: 36px;
          padding: 26px 28px 22px;
          position: relative;
          transform-style: preserve-3d;
          border: none !important;
          outline: none !important;
          background: linear-gradient(145deg, #ffffff 0%, #f0f2f6 100%);
          box-shadow:
            0 24px 55px rgba(28, 28, 28, 0.08),
            0 8px 20px rgba(28, 28, 28, 0.04),
            inset 0 2px 4px rgba(255, 255, 255, 0.95),
            inset 0 -2px 4px rgba(0, 0, 0, 0.03);
          animation: fadeInScale 0.45s ease-out both;
          transition: background 0.25s ease, box-shadow 0.25s ease;
          scrollbar-width: thin;
          scrollbar-color: rgba(140, 140, 140, 0.25) transparent;
        }

        .register-form-container::-webkit-scrollbar {
          width: 5px;
        }
        .register-form-container::-webkit-scrollbar-track {
          background: transparent;
          margin: 16px 0;
        }
        .register-form-container::-webkit-scrollbar-thumb {
          background: rgba(140, 140, 140, 0.25);
          border-radius: 10px;
        }
        .register-form-container::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 42, 95, 0.5);
        }

        @keyframes fadeInScale {
          from { opacity: 0; transform: scale(0.96) translateY(12px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }

        /* ── Brand Header Dome ── */
        .register-brand-header {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          margin-bottom: 12px;
        }

        .register-logo-dome {
          width: 48px;
          height: 48px;
          border-radius: 16px;
          background: linear-gradient(145deg, #ffffff, #e6e9ef);
          box-shadow:
            0 8px 18px rgba(0, 0, 0, 0.08),
            inset 0 1px 2px rgba(255, 255, 255, 0.95),
            inset 0 -2px 4px rgba(0, 0, 0, 0.04);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.25s ease, box-shadow 0.25s ease, background 0.25s ease;
        }

        .register-logo-dome:hover {
          transform: translateY(-2px);
          box-shadow:
            0 12px 22px rgba(0, 0, 0, 0.12),
            inset 0 1px 3px rgba(255, 255, 255, 0.95);
        }

        .register-logo-icon {
          color: #ff2a5f;
          filter: drop-shadow(0 2px 8px rgba(255, 42, 95, 0.45));
        }

        .register-brand-title {
          font-size: 1.45rem;
          font-weight: 800;
          letter-spacing: -0.4px;
          color: #111827;
          transition: color 0.25s ease;
        }

        .register-brand-title .accent {
          color: #ff2a5f;
        }

        /* ── Title & Subtitle ── */
        .register-title-wrap {
          text-align: center;
          margin-bottom: 16px;
        }

        .register-title-wrap h1 {
          font-size: 1.9rem;
          font-weight: 800;
          color: #111827;
          margin: 0 0 3px;
          letter-spacing: -0.4px;
          transition: color 0.25s ease;
        }

        .register-title-wrap .subtitle {
          font-size: 0.86rem;
          color: #6b7280;
          margin: 0;
          font-weight: 500;
          transition: color 0.25s ease;
        }

        .register-title-wrap .subtitle a {
          color: #ff2a5f;
          font-weight: 700;
          text-decoration: none;
          margin-left: 4px;
          transition: opacity 0.2s ease;
        }

        .register-title-wrap .subtitle a:hover {
          opacity: 0.85;
          text-decoration: underline;
        }

        /* ── Error Banner ── */
        .register-error {
          background: rgba(255, 42, 95, 0.08);
          box-shadow: inset 1px 1px 3px rgba(255, 42, 95, 0.15);
          color: #e01e50;
          padding: 10px 14px;
          border-radius: 16px;
          margin-bottom: 14px;
          font-size: 0.85rem;
          font-weight: 500;
          animation: shake 0.4s ease-in-out;
          display: flex;
          align-items: center;
          gap: 10px;
          border: none;
        }

        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20%, 60% { transform: translateX(-6px); }
          40%, 80% { transform: translateX(6px); }
        }

        /* ── Grid Layout ── */
        .register-form-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
        }

        .register-span-full {
          grid-column: 1 / -1;
        }

        /* ── Input Groups & Recessed Pills ── */
        .register-input-group {
          margin-bottom: 0;
        }

        .register-input-label {
          display: block;
          font-size: 0.82rem;
          font-weight: 500;
          color: #4b5563;
          margin-bottom: 5px;
          padding-left: 6px;
          letter-spacing: 0.1px;
          transition: color 0.25s ease;
        }

        .register-input-recessed {
          position: relative;
          width: 100%;
          height: 48px;
          border-radius: 24px !important;
          background: #ebedf2 !important;
          overflow: hidden !important;
          box-shadow:
            inset 3px 4px 7px rgba(0, 0, 0, 0.11),
            inset -2px -2px 5px rgba(255, 255, 255, 0.9) !important;
          display: flex;
          align-items: center;
          transition: box-shadow 0.25s ease, background 0.25s ease;
          border: none !important;
          outline: none !important;
        }

        .register-input-recessed.focused {
          box-shadow:
            inset 4px 5px 9px rgba(0, 0, 0, 0.16),
            inset -2px -2px 5px rgba(255, 42, 95, 0.15) !important;
        }

        .register-input-icon {
          position: absolute;
          left: 16px;
          color: #6b7280;
          pointer-events: none;
          transition: color 0.25s ease, filter 0.25s ease;
          z-index: 2;
        }

        .register-input-recessed.focused .register-input-icon {
          color: #ff2a5f;
          filter: drop-shadow(0 0 6px rgba(255, 42, 95, 0.35));
        }

        .register-input-recessed input,
        .register-page .register-input-recessed input {
          width: 100% !important;
          height: 100% !important;
          padding: 0 44px 0 44px !important;
          background: transparent !important;
          border: none !important;
          outline: none !important;
          border-radius: 24px !important;
          font-size: 0.91rem !important;
          color: #111827 !important;
          font-family: inherit !important;
          box-shadow: none !important;
          box-sizing: border-box !important;
        }

        .register-input-recessed input:focus,
        .register-page .register-input-recessed input:focus {
          border: none !important;
          outline: none !important;
          box-shadow: none !important;
          background: transparent !important;
        }

        .register-input-recessed input::placeholder {
          color: #9ca3af !important;
        }

        /* Autofill Override */
        .register-input-recessed input:-webkit-autofill,
        .register-input-recessed input:-webkit-autofill:hover,
        .register-input-recessed input:-webkit-autofill:focus,
        .register-input-recessed input:-webkit-autofill:active,
        .register-page .register-input-recessed input:-webkit-autofill,
        .register-page .register-input-recessed input:-webkit-autofill:hover,
        .register-page .register-input-recessed input:-webkit-autofill:focus,
        .register-page .register-input-recessed input:-webkit-autofill:active {
          -webkit-box-shadow: 0 0 0 1000px #ebedf2 inset !important;
          -webkit-text-fill-color: #111827 !important;
          box-shadow: 0 0 0 1000px #ebedf2 inset !important;
          color: #111827 !important;
          caret-color: #111827 !important;
          border: none !important;
          outline: none !important;
          border-radius: 24px !important;
          transition: background-color 5000s ease-in-out 0s;
        }

        .register-password-toggle {
          position: absolute;
          right: 14px;
          background: transparent;
          border: none;
          color: #6b7280;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 6px;
          border-radius: 50%;
          transition: color 0.2s ease;
          z-index: 2;
        }

        .register-password-toggle:hover {
          color: #111827;
        }

        /* ── Phone Input Group ── */
        .register-phone-group {
          display: grid;
          grid-template-columns: 110px minmax(0, 1fr);
          gap: 10px;
        }

        .register-phone-prefix-recessed {
          position: relative;
          height: 48px;
          border-radius: 24px !important;
          background: #ebedf2 !important;
          overflow: hidden !important;
          box-shadow:
            inset 3px 4px 7px rgba(0, 0, 0, 0.11),
            inset -2px -2px 5px rgba(255, 255, 255, 0.9) !important;
          display: flex;
          align-items: center;
          transition: box-shadow 0.25s ease, background 0.25s ease;
        }

        .register-phone-prefix-select {
          width: 100%;
          height: 100%;
          padding: 0 28px 0 16px;
          background: transparent;
          border: none;
          outline: none;
          font-size: 0.88rem;
          color: #111827;
          font-family: inherit;
          cursor: pointer;
          appearance: none;
          font-weight: 600;
        }

        .register-phone-prefix-select option {
          background: #ffffff;
          color: #111827;
        }

        .register-select-chevron {
          position: absolute;
          right: 12px;
          color: #6b7280;
          pointer-events: none;
        }

        /* ── Textarea / Delivery Address ── */
        .register-textarea-recessed {
          position: relative;
          width: 100%;
          min-height: 64px;
          border-radius: 20px !important;
          background: #ebedf2 !important;
          overflow: hidden !important;
          box-shadow:
            inset 3px 4px 7px rgba(0, 0, 0, 0.11),
            inset -2px -2px 5px rgba(255, 255, 255, 0.9) !important;
          display: flex;
          transition: box-shadow 0.25s ease, background 0.25s ease;
        }

        .register-textarea-recessed.focused {
          box-shadow:
            inset 4px 5px 9px rgba(0, 0, 0, 0.16),
            inset -2px -2px 5px rgba(255, 42, 95, 0.15) !important;
        }

        .register-textarea-icon {
          position: absolute;
          left: 16px;
          top: 14px;
          color: #6b7280;
          pointer-events: none;
          z-index: 2;
        }

        .register-textarea-recessed.focused .register-textarea-icon {
          color: #ff2a5f;
          filter: drop-shadow(0 0 6px rgba(255, 42, 95, 0.35));
        }

        .register-textarea-recessed textarea {
          width: 100% !important;
          height: 100% !important;
          min-height: 64px;
          padding: 12px 18px 12px 44px !important;
          background: transparent !important;
          border: none !important;
          outline: none !important;
          border-radius: 20px !important;
          font-size: 0.91rem !important;
          color: #111827 !important;
          font-family: inherit !important;
          resize: vertical;
          box-shadow: none !important;
          box-sizing: border-box !important;
        }

        .register-textarea-recessed textarea::placeholder {
          color: #9ca3af !important;
        }

        /* ── Tactile Auto-Detect Button ── */
        .register-locate-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          height: 42px;
          border-radius: 21px;
          background: linear-gradient(145deg, #ffffff, #f0f2f6);
          box-shadow:
            0 6px 14px rgba(0, 0, 0, 0.07),
            inset 0 1px 2px rgba(255, 255, 255, 0.95);
          border: none;
          color: #4b5563;
          font-size: 0.85rem;
          font-weight: 600;
          cursor: pointer;
          transition: transform 0.2s ease, box-shadow 0.25s ease, color 0.2s ease, background 0.25s ease;
        }

        .register-locate-btn:hover:not(:disabled) {
          transform: translateY(-2px);
          color: #ff2a5f;
          box-shadow:
            0 10px 20px rgba(0, 0, 0, 0.12),
            inset 0 1px 2px rgba(255, 255, 255, 0.95);
        }

        .register-locate-btn:active:not(:disabled) {
          transform: translateY(0);
          box-shadow:
            inset 3px 3px 6px rgba(0, 0, 0, 0.15),
            inset -1px -1px 3px rgba(255, 255, 255, 0.6);
        }

        .register-locate-btn:disabled {
          opacity: 0.6;
          cursor: wait;
        }

        /* ── Leaflet Map ── */
        .register-map {
          height: 150px;
          border-radius: 18px;
          overflow: hidden;
          z-index: 1;
          box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.15);
        }

        /* ── Terms & Checkbox ── */
        .terms-checkbox-field {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-top: 2px;
          user-select: none;
        }

        .terms-checkbox-field label {
          font-size: 0.84rem;
          color: #4b5563;
          cursor: pointer;
          line-height: 1.4;
          transition: color 0.25s ease;
        }

        .terms-checkbox-field label a {
          color: #ff2a5f;
          font-weight: 600;
          text-decoration: underline;
        }

        .terms-checkbox-field label a:hover {
          color: #e01e50;
        }

        /* ── Submit Button ── */
        .register-submit-btn {
          position: relative;
          width: 100%;
          height: 50px;
          border-radius: 25px;
          background: linear-gradient(180deg, #22262e 0%, #15181e 100%);
          box-shadow:
            0 10px 22px rgba(0, 0, 0, 0.18),
            inset 0 1px 2px rgba(255, 255, 255, 0.2),
            inset 0 -2px 4px rgba(0, 0, 0, 0.3);
          border: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-top: 4px;
          transition: transform 0.2s ease, box-shadow 0.25s ease;
        }

        .register-submit-btn:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow:
            0 14px 26px rgba(0, 0, 0, 0.25),
            inset 0 1px 2px rgba(255, 255, 255, 0.25);
        }

        .register-submit-btn:active:not(:disabled) {
          transform: translateY(0);
          box-shadow:
            inset 4px 5px 10px rgba(0, 0, 0, 0.4),
            inset -1px -1px 3px rgba(255, 255, 255, 0.1);
        }

        .register-submit-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .register-submit-text {
          color: #ffffff;
          font-size: 0.92rem;
          font-weight: 700;
          letter-spacing: 1.4px;
          text-transform: uppercase;
        }

        .register-submit-arrow {
          position: absolute;
          right: 20px;
          color: #ff2a5f;
          display: flex;
          align-items: center;
          transition: transform 0.2s ease;
        }

        .register-submit-btn:hover:not(:disabled) .register-submit-arrow {
          transform: translateX(3px);
        }

        .spin-icon {
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        /* ========================================================= */
        /* ── DARK THEME EXPLICIT OVERRIDES ──                       */
        /* ========================================================= */
        [data-theme='dark'] .register-page,
        .dark .register-page {
          background: #0d0f13 !important;
          color: #ffffff !important;
        }

        [data-theme='dark'] .register-hero-overlay,
        .dark .register-hero-overlay {
          background: linear-gradient(135deg, rgba(255, 42, 95, 0.28) 0%, rgba(13, 15, 19, 0.92) 100%) !important;
        }

        [data-theme='dark'] .register-hero-overlay::before,
        .dark .register-hero-overlay::before {
          background: radial-gradient(ellipse at 50% 75%, rgba(255, 42, 95, 0.18) 0%, transparent 65%) !important;
        }

        [data-theme='dark'] .hero-flame,
        .dark .hero-flame {
          background: rgba(18, 20, 26, 0.75) !important;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45), inset 0 1px 4px rgba(255, 255, 255, 0.12) !important;
        }

        [data-theme='dark'] .register-form-section,
        .dark .register-form-section {
          background: #0d0f13 !important;
        }

        [data-theme='dark'] .register-form-container,
        .dark .register-form-container {
          background: radial-gradient(ellipse at 50% 16%, #1f232b 0%, #171a20 48%, #13151a 80%, #0f1115 100%) !important;
          box-shadow:
            0 28px 65px rgba(0, 0, 0, 0.7),
            0 10px 25px rgba(0, 0, 0, 0.45),
            inset 0 1.5px 10px rgba(255, 255, 255, 0.06),
            inset 0 -12px 22px rgba(0, 0, 0, 0.5) !important;
          scrollbar-color: rgba(255, 255, 255, 0.15) transparent !important;
        }

        [data-theme='dark'] .register-form-container::-webkit-scrollbar-thumb,
        .dark .register-form-container::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.15) !important;
        }

        [data-theme='dark'] .register-logo-dome,
        .dark .register-logo-dome {
          background: linear-gradient(145deg, #1e222a, #13161c) !important;
          box-shadow:
            0 8px 20px rgba(0, 0, 0, 0.6),
            inset 0 1px 2px rgba(255, 255, 255, 0.1),
            inset 0 -2px 4px rgba(0, 0, 0, 0.5) !important;
        }

        [data-theme='dark'] .register-logo-dome:hover,
        .dark .register-logo-dome:hover {
          box-shadow:
            0 12px 24px rgba(0, 0, 0, 0.68),
            inset 0 1px 3px rgba(255, 255, 255, 0.14) !important;
        }

        [data-theme='dark'] .register-brand-title,
        .dark .register-brand-title {
          color: #ffffff !important;
        }

        [data-theme='dark'] .register-title-wrap h1,
        .dark .register-title-wrap h1 {
          color: #ffffff !important;
        }

        [data-theme='dark'] .register-title-wrap .subtitle,
        .dark .register-title-wrap .subtitle {
          color: #717680 !important;
        }

        [data-theme='dark'] .register-error,
        .dark .register-error {
          background: #181114 !important;
          box-shadow:
            inset 3px 4px 8px rgba(0, 0, 0, 0.55),
            inset -2px -2px 5px rgba(255, 42, 95, 0.15) !important;
          color: #ff2a5f !important;
        }

        [data-theme='dark'] .register-input-label,
        .dark .register-input-label {
          color: #8b929f !important;
        }

        [data-theme='dark'] .register-input-recessed,
        .dark .register-input-recessed,
        [data-theme='dark'] .register-phone-prefix-recessed,
        .dark .register-phone-prefix-recessed,
        [data-theme='dark'] .register-textarea-recessed,
        .dark .register-textarea-recessed {
          background: #0f1115 !important;
          box-shadow:
            inset 4px 5px 10px rgba(0, 0, 0, 0.75),
            inset -2px -2px 6px rgba(255, 255, 255, 0.03) !important;
        }

        [data-theme='dark'] .register-input-recessed.focused,
        .dark .register-input-recessed.focused,
        [data-theme='dark'] .register-phone-prefix-recessed.focused,
        .dark .register-phone-prefix-recessed.focused,
        [data-theme='dark'] .register-textarea-recessed.focused,
        .dark .register-textarea-recessed.focused {
          box-shadow:
            inset 5px 6px 12px rgba(0, 0, 0, 0.85),
            inset -2px -2px 6px rgba(255, 42, 95, 0.08) !important;
        }

        [data-theme='dark'] .register-input-icon,
        .dark .register-input-icon,
        [data-theme='dark'] .register-textarea-icon,
        .dark .register-textarea-icon,
        [data-theme='dark'] .register-select-chevron,
        .dark .register-select-chevron {
          color: #5a6270 !important;
        }

        [data-theme='dark'] .register-input-recessed.focused .register-input-icon,
        .dark .register-input-recessed.focused .register-input-icon,
        [data-theme='dark'] .register-textarea-recessed.focused .register-textarea-icon,
        .dark .register-textarea-recessed.focused .register-textarea-icon {
          color: #ff2a5f !important;
        }

        [data-theme='dark'] .register-input-recessed input,
        .dark .register-input-recessed input,
        [data-theme='dark'] .register-page .register-input-recessed input,
        .dark .register-page .register-input-recessed input,
        [data-theme='dark'] .register-textarea-recessed textarea,
        .dark .register-textarea-recessed textarea {
          color: #ffffff !important;
        }

        [data-theme='dark'] .register-input-recessed input::placeholder,
        .dark .register-input-recessed input::placeholder,
        [data-theme='dark'] .register-textarea-recessed textarea::placeholder,
        .dark .register-textarea-recessed textarea::placeholder {
          color: #4f5765 !important;
        }

        [data-theme='dark'] .register-phone-prefix-select,
        .dark .register-phone-prefix-select {
          color: #ffffff !important;
        }

        [data-theme='dark'] .register-phone-prefix-select option,
        .dark .register-phone-prefix-select option {
          background: #181a20 !important;
          color: #ffffff !important;
        }

        [data-theme='dark'] .register-input-recessed input:-webkit-autofill,
        [data-theme='dark'] .register-input-recessed input:-webkit-autofill:hover,
        [data-theme='dark'] .register-input-recessed input:-webkit-autofill:focus,
        [data-theme='dark'] .register-input-recessed input:-webkit-autofill:active,
        .dark .register-input-recessed input:-webkit-autofill,
        .dark .register-input-recessed input:-webkit-autofill:hover,
        .dark .register-input-recessed input:-webkit-autofill:focus,
        .dark .register-input-recessed input:-webkit-autofill:active {
          -webkit-box-shadow: 0 0 0 1000px #0f1115 inset !important;
          -webkit-text-fill-color: #ffffff !important;
          box-shadow: 0 0 0 1000px #0f1115 inset !important;
          color: #ffffff !important;
          caret-color: #ffffff !important;
        }

        [data-theme='dark'] .register-password-toggle,
        .dark .register-password-toggle {
          color: #5a6270 !important;
        }

        [data-theme='dark'] .register-password-toggle:hover,
        .dark .register-password-toggle:hover {
          color: #d1d5db !important;
        }

        [data-theme='dark'] .register-locate-btn,
        .dark .register-locate-btn {
          background: linear-gradient(180deg, #1c2026 0%, #14171c 100%) !important;
          box-shadow:
            0 6px 14px rgba(0, 0, 0, 0.4),
            inset 0 1px 2px rgba(255, 255, 255, 0.08),
            inset 0 -2px 4px rgba(0, 0, 0, 0.35) !important;
          color: #d1d5db !important;
        }

        [data-theme='dark'] .register-locate-btn:hover,
        .dark .register-locate-btn:hover {
          color: #ffffff !important;
          box-shadow:
            0 10px 20px rgba(0, 0, 0, 0.5),
            inset 0 1px 2px rgba(255, 255, 255, 0.1) !important;
        }

        [data-theme='dark'] .register-locate-btn:active,
        .dark .register-locate-btn:active {
          box-shadow:
            inset 3px 3px 6px rgba(0, 0, 0, 0.6),
            inset -1px -1px 3px rgba(255, 255, 255, 0.04) !important;
        }

        [data-theme='dark'] .register-map .leaflet-tile,
        .dark .register-map .leaflet-tile {
          filter: brightness(0.6) invert(1) contrast(3) hue-rotate(200deg) saturate(0.3) brightness(0.7);
        }

        [data-theme='dark'] .terms-checkbox-field label,
        .dark .terms-checkbox-field label {
          color: #8b929f !important;
        }

        [data-theme='dark'] .register-submit-btn,
        .dark .register-submit-btn {
          background: linear-gradient(180deg, #1e2229 0%, #15181e 100%) !important;
          box-shadow:
            0 10px 22px rgba(0, 0, 0, 0.5),
            inset 0 1px 2px rgba(255, 255, 255, 0.09),
            inset 0 -2px 4px rgba(0, 0, 0, 0.4) !important;
        }

        [data-theme='dark'] .register-submit-btn:hover:not(:disabled),
        .dark .register-submit-btn:hover:not(:disabled) {
          box-shadow:
            0 14px 28px rgba(0, 0, 0, 0.6),
            inset 0 1px 2px rgba(255, 255, 255, 0.12),
            inset 0 -2px 4px rgba(0, 0, 0, 0.4) !important;
        }

        [data-theme='dark'] .register-submit-btn:active:not(:disabled),
        .dark .register-submit-btn:active:not(:disabled) {
          box-shadow:
            inset 4px 5px 10px rgba(0, 0, 0, 0.75),
            inset -1px -1px 3px rgba(255, 255, 255, 0.04) !important;
        }

        @media (max-width: 768px) {
          .register-page {
            height: auto;
            min-height: calc(100vh - 72px);
            max-height: none;
            overflow: visible;
            display: block;
          }
          .register-form-section {
            height: auto;
            max-height: none;
            overflow: visible;
            padding: 20px 14px;
          }
          .register-card-wrapper {
            max-height: none;
          }
          .register-form-container {
            max-height: none;
            overflow: visible;
            padding: 24px 18px 20px;
            border-radius: 32px;
            width: calc(100% - 8px);
          }
          .register-form-grid {
            grid-template-columns: 1fr;
          }
          .register-title-wrap h1 {
            font-size: 1.8rem;
          }
        }
      `}</style>

      <div className="register-page page-enter">
        <div className="register-hero">
          <img src="https://images.unsplash.com/photo-1555939594-58d7cb561ad1?q=80&w=1974&auto=format&fit=crop" alt="Food" loading="lazy" />
          <div className="register-hero-overlay">
            <h2>Join<br/>ZingBite!</h2>
            <p>Create an account and start ordering from hundreds of restaurants</p>
            <div className="hero-flame">
              <Flame size={16} color="#ff2a5f" /> Free delivery on your first 5 orders
            </div>
          </div>
        </div>

        <div className="register-form-section">
          <div className="register-card-wrapper">
            <div className="register-form-container">
              {/* Brand Header Dome */}
              <div className="register-brand-header">
                <div className="register-logo-dome">
                  <Flame size={24} className="register-logo-icon" fill="#ff2a5f" />
                </div>
                <div className="register-brand-title">
                  Zing<span className="accent">Bite</span>
                </div>
              </div>

              {/* Title */}
              <div className="register-title-wrap">
                <h1>Sign Up</h1>
                <p className="subtitle">
                  or <Link to="/login">login to your account</Link>
                </p>
              </div>

              {error && (
                <div className="register-error" role="alert">
                  <AlertTriangle size={16} />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate>
                <div className="register-form-grid">
                  {/* Full Name */}
                  <div className="register-input-group">
                    <label className="register-input-label">Full Name</label>
                    <div className={`register-input-recessed ${focusedField === 'username' ? 'focused' : ''}`}>
                      <User size={16} className="register-input-icon" />
                      <input
                        type="text"
                        name="username"
                        value={formData.username}
                        onChange={handleChange}
                        onFocus={() => setFocusedField('username')}
                        onBlur={() => setFocusedField(null)}
                        placeholder="John Doe"
                        autoComplete="name"
                        required
                      />
                    </div>
                  </div>

                  {/* Email */}
                  <div className="register-input-group">
                    <label className="register-input-label">Email address</label>
                    <div className={`register-input-recessed ${focusedField === 'email' ? 'focused' : ''}`}>
                      <Mail size={16} className="register-input-icon" />
                      <input
                        type="email"
                        name="email"
                        value={formData.email}
                        onChange={handleChange}
                        onFocus={() => setFocusedField('email')}
                        onBlur={() => setFocusedField(null)}
                        placeholder="name@email.com"
                        autoComplete="email"
                        required
                      />
                    </div>
                  </div>

                  {/* Mobile Number */}
                  <div className="register-input-group register-span-full">
                    <label className="register-input-label">Mobile Number</label>
                    <div className="register-phone-group">
                      <div className="register-phone-prefix-recessed">
                        <select
                          value={countryCode}
                          onChange={e => setCountryCode(e.target.value)}
                          className="register-phone-prefix-select"
                          aria-label="Country code"
                        >
                          <option value="91">+91 (IN)</option>
                          <option value="1">+1 (US)</option>
                          <option value="44">+44 (UK)</option>
                          <option value="971">+971 (UAE)</option>
                        </select>
                        <ChevronDown size={14} className="register-select-chevron" />
                      </div>

                      <div className={`register-input-recessed ${focusedField === 'mobile' ? 'focused' : ''}`}>
                        <Phone size={16} className="register-input-icon" />
                        <input
                          type="tel"
                          name="mobile"
                          value={formData.mobile}
                          onChange={handleChange}
                          onFocus={() => setFocusedField('mobile')}
                          onBlur={() => setFocusedField(null)}
                          placeholder="9876543210"
                          autoComplete="tel-national"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  {/* Password */}
                  <div className="register-input-group">
                    <label className="register-input-label">Password</label>
                    <div className={`register-input-recessed ${focusedField === 'password' ? 'focused' : ''}`}>
                      <Lock size={16} className="register-input-icon" />
                      <input
                        type={showPassword ? "text" : "password"}
                        name="password"
                        value={formData.password}
                        onChange={handleChange}
                        onFocus={() => setFocusedField('password')}
                        onBlur={() => setFocusedField(null)}
                        placeholder="••••••••"
                        autoComplete="new-password"
                        required
                      />
                      <button
                        type="button"
                        className="register-password-toggle"
                        onClick={() => setShowPassword(prev => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  {/* Confirm Password */}
                  <div className="register-input-group">
                    <label className="register-input-label">Confirm Password</label>
                    <div className={`register-input-recessed ${focusedField === 'confirmPassword' ? 'focused' : ''}`}>
                      <Lock size={16} className="register-input-icon" />
                      <input
                        type={showConfirmPassword ? "text" : "password"}
                        name="confirmPassword"
                        value={formData.confirmPassword}
                        onChange={handleChange}
                        onFocus={() => setFocusedField('confirmPassword')}
                        onBlur={() => setFocusedField(null)}
                        placeholder="••••••••"
                        autoComplete="new-password"
                        required
                      />
                      <button
                        type="button"
                        className="register-password-toggle"
                        onClick={() => setShowConfirmPassword(prev => !prev)}
                        aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                      >
                        {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  {/* Delivery Address */}
                  <div className="register-input-group register-span-full">
                    <label className="register-input-label">Delivery Address</label>
                    <div className={`register-textarea-recessed ${focusedField === 'address' ? 'focused' : ''}`}>
                      <MapPin size={16} className="register-textarea-icon" />
                      <textarea
                        name="address"
                        value={formData.address}
                        onChange={handleChange}
                        onFocus={() => setFocusedField('address')}
                        onBlur={() => setFocusedField(null)}
                        placeholder="Enter complete delivery street address..."
                        autoComplete="street-address"
                        required
                      />
                    </div>
                  </div>

                  {/* Auto-Detect Location Button */}
                  <button type="button" onClick={detectLocation} disabled={geocoding} className="register-locate-btn register-span-full">
                    <MapPin size={14} style={{ color: '#ff2a5f' }} />
                    {geocoding ? 'Detecting Location...' : 'Auto-Detect Address'}
                  </button>

                  {/* Map Pin Display */}
                  {leafletLoaded && formData.latitude != null && (
                    <div ref={mapRef} className="register-map register-span-full" />
                  )}

                  {/* Terms & Conditions */}
                  <div className="terms-checkbox-field register-span-full">
                    <AnimatedCheckbox
                      id="terms-checkbox"
                      checked={agreedToTerms}
                      onChange={(e) => setAgreedToTerms(e.target.checked)}
                      required
                    />
                    <label htmlFor="terms-checkbox">
                      I agree to the <Link to="/info/terms" target="_blank" rel="noopener noreferrer">Terms &amp; Conditions</Link>
                    </label>
                  </div>

                  {/* Submit Button */}
                  <button type="submit" className="register-submit-btn register-span-full" disabled={loading}>
                    {loading ? (
                      <span className="register-submit-text" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Loader size={16} className="spin-icon" /> Creating Account...
                      </span>
                    ) : (
                      <>
                        <span className="register-submit-text">CREATE ACCOUNT</span>
                        <span className="register-submit-arrow">
                          <ArrowRight size={18} />
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Register;
