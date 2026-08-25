import { useState, useRef, useEffect, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { AlertTriangle, Loader, ChevronDown, MapPin, Flame, Mail, Lock, User, Phone } from 'lucide-react';
import { AuthContext, setCsrfToken } from '../context/AuthContext';
import AnimatedCheckbox from '../components/ui/AnimatedCheckbox';

const Register = () => {
  const [formData, setFormData] = useState({
    username: '', email: '', mobile: '', password: '', confirmPassword: '', address: '', role: 'customer',
    latitude: null, longitude: null, city: ''
  });
  const [countryCode, setCountryCode] = useState('91');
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
        .register-page {
          display: block;
          min-height: calc(100vh - 72px);
          background: var(--bg-main);
        }
        .register-hero {
          position: relative;
          overflow: hidden;
          display: none;
        }
        @media (min-width: 900px) {
          .register-page {
            display: grid;
            grid-template-columns: minmax(0, 1.05fr) minmax(480px, 0.95fr);
          }
          .register-hero { display: block; }
        }
        .register-hero img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 8s var(--ease-soft);
        }
        .register-hero-overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, rgba(247,55,79,0.35) 0%, rgba(0,0,0,0.7) 100%);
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
          background: radial-gradient(ellipse at 50% 80%, rgba(247,55,79,0.15) 0%, transparent 60%);
        }
        .register-hero-overlay h2 {
          font-family: 'Outfit', sans-serif;
          font-size: 3.2rem;
          font-weight: 800;
          color: #fff;
          margin-bottom: 12px;
          line-height: 1.1;
          position: relative;
        }
        .register-hero-overlay p {
          color: rgba(255,255,255,0.85);
          font-size: 1.1rem;
          max-width: 400px;
          position: relative;
        }
        .hero-flame {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          margin-top: 24px;
          padding: 8px 20px;
          border-radius: 30px;
          background: rgba(255,255,255,0.1);
          border: 1px solid rgba(255,255,255,0.15);
          color: #fff;
          font-size: 0.85rem;
          font-weight: 600;
          position: relative;
        }
        .register-form-section {
          display: flex;
          align-items: flex-start;
          justify-content: center;
          padding: clamp(24px, 4vw, 48px) clamp(16px, 3vw, 36px);
          background:
            radial-gradient(circle at 80% 12%, rgba(247,55,79,0.08), transparent 280px),
            linear-gradient(180deg, rgba(247,55,79,0.035) 0%, var(--bg-main) 42%);
          position: relative;
        }
        [data-theme='dark'] .register-form-section,
        .dark .register-form-section {
          background:
            radial-gradient(circle at 80% 12%, rgba(247,55,79,0.12), transparent 300px),
            radial-gradient(circle at 20% 80%, rgba(247,55,79,0.06), transparent 300px),
            #111111 !important;
        }
        .register-form-section::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 4px;
          background: linear-gradient(90deg, transparent, var(--brand-red), transparent);
        }
        .register-form-container {
          width: 100%;
          max-width: 560px;
          background: var(--surface-overlay, rgba(17, 17, 17, 0.98));
          border: 1px solid var(--card-border, rgba(255, 255, 255, 0.08));
          border-radius: 20px;
          padding: clamp(24px, 3vw, 34px);
          box-shadow: 0 18px 50px rgba(0, 0, 0, 0.35);
          animation: fadeInScale 0.42s var(--ease-premium) both;
          position: relative;
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
        }
        [data-theme='light'] .register-form-container {
          background: rgba(255, 255, 255, 0.96);
          border-color: rgba(247, 55, 79, 0.1);
          box-shadow: 0 18px 50px rgba(28, 28, 28, 0.08);
        }
        [data-theme='dark'] .register-form-container,
        .dark .register-form-container {
          background: #181818 !important;
          border: 1px solid rgba(255, 255, 255, 0.08) !important;
          box-shadow: 0 24px 64px rgba(0, 0, 0, 0.6) !important;
        }
        .register-form-container::before {
          content: '';
          position: absolute;
          top: -1px;
          left: -1px;
          right: -1px;
          height: 4px;
          background: linear-gradient(90deg, var(--brand-red), #ff6b81, var(--brand-red));
          border-radius: 20px 20px 0 0;
        }
        @keyframes fadeInScale {
          from { opacity: 0; transform: scale(0.96) translateY(12px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
        .register-form-container .brand-icon {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 8px;
        }
        .register-form-container h2 {
          font-size: 1.8rem;
          margin: 0 0 4px;
          color: var(--text-primary);
        }
        [data-theme='dark'] .register-form-container h2,
        .dark .register-form-container h2 {
          color: #ffffff !important;
        }
        .register-form-container .subtitle {
          color: var(--text-secondary);
          margin-bottom: 22px;
          font-size: 0.95rem;
        }
        [data-theme='dark'] .register-form-container .subtitle,
        .dark .register-form-container .subtitle {
          color: #9ca3af !important;
        }
        .register-form-container .subtitle a {
          color: var(--brand-red);
          font-weight: 600;
          text-decoration: none;
        }
        .register-form-container .subtitle a:hover {
          color: var(--brand-red-hover);
        }
        .form-field {
          position: relative;
          margin-bottom: 0;
        }
        .form-field label {
          position: absolute;
          left: 44px;
          top: 50%;
          transform: translateY(-50%);
          color: var(--text-muted);
          font-size: 0.95rem;
          pointer-events: none;
          transition: top 0.22s var(--ease-premium), left 0.22s var(--ease-premium), color 0.22s var(--ease-premium), font-size 0.22s var(--ease-premium);
          background: transparent;
          padding: 0 4px;
        }
        [data-theme='dark'] .form-field label,
        .dark .form-field label {
          color: #9ca3af !important;
        }
        .form-field.focused label,
        .form-field.filled label {
          top: -8px;
          left: 16px;
          font-size: 0.72rem;
          color: var(--brand-red);
          font-weight: 600;
          background: var(--surface-overlay, #111111);
          border-radius: 4px;
        }
        [data-theme='light'] .form-field.focused label,
        [data-theme='light'] .form-field.filled label {
          background: #ffffff;
        }
        [data-theme='dark'] .form-field.focused label,
        [data-theme='dark'] .form-field.filled label,
        .dark .form-field.focused label,
        .dark .form-field.filled label {
          color: var(--brand-red, #ff4d6a) !important;
          background: #181818 !important;
        }
        .form-field .field-icon {
          position: absolute;
          left: 14px;
          top: 50%;
          transform: translateY(-50%);
          color: var(--text-muted);
          transition: color 0.22s var(--ease-premium);
          pointer-events: none;
          z-index: 1;
        }
        .form-field.focused .field-icon {
          color: var(--brand-red);
        }
        [data-theme='dark'] .form-field .field-icon,
        .dark .form-field .field-icon {
          color: #9ca3af !important;
        }
        [data-theme='dark'] .form-field.focused .field-icon,
        .dark .form-field.focused .field-icon {
          color: var(--brand-red, #ff4d6a) !important;
        }
        .form-field input,
        .form-field textarea {
          width: 100%;
          padding: 14px 14px 14px 44px;
          border: 1.5px solid var(--border-medium);
          border-radius: 12px;
          font-size: 0.95rem;
          font-family: inherit;
          outline: none;
          transition: border-color 0.22s var(--ease-premium), box-shadow 0.22s var(--ease-premium), background 0.22s var(--ease-premium);
          background: var(--bg-card, #111111);
          color: var(--text-primary);
          resize: vertical;
        }
        [data-theme='dark'] .form-field input,
        [data-theme='dark'] .form-field textarea,
        .dark .form-field input,
        .dark .form-field textarea {
          background: #0e0e0e !important;
          border: 1.5px solid rgba(255, 255, 255, 0.12) !important;
          color: #ffffff !important;
        }
        .form-field.focused input,
        .form-field.focused textarea {
          border-color: var(--brand-red);
          box-shadow: 0 0 0 4px rgba(247, 55, 79, 0.12);
        }
        [data-theme='dark'] .form-field.focused input,
        [data-theme='dark'] .form-field.focused textarea,
        .dark .form-field.focused input,
        .dark .form-field.focused textarea {
          border-color: var(--brand-red, #ff4d6a) !important;
          box-shadow: 0 0 0 4px rgba(247, 55, 79, 0.2) !important;
        }
        .form-field textarea {
          min-height: 70px;
        }
        .form-field.textarea-field label {
          top: 14px;
          transform: none;
          left: 44px;
        }
        .form-field.textarea-field.focused label,
        .form-field.textarea-field.filled label {
          top: -8px;
          left: 16px;
        }
        .form-field.textarea-field .field-icon {
          top: 14px;
          transform: none;
        }
        .phone-input-group {
          display: grid;
          grid-template-columns: 112px minmax(0, 1fr);
          gap: 10px;
        }
        .phone-prefix-select-wrapper {
          position: relative;
        }
        .phone-prefix-select {
          width: 100%;
          height: 100%;
          padding: 14px 28px 14px 14px;
          border: 1.5px solid var(--border-medium);
          border-radius: 12px;
          font-size: 0.9rem;
          font-family: inherit;
          outline: none;
          background: var(--bg-card, #111111);
          color: var(--text-primary);
          cursor: pointer;
          transition: border-color 0.22s var(--ease-premium), box-shadow 0.22s var(--ease-premium), background 0.22s var(--ease-premium);
          appearance: none;
          font-weight: 500;
        }
        [data-theme='dark'] .phone-prefix-select,
        .dark .phone-prefix-select {
          background: #0e0e0e !important;
          border: 1.5px solid rgba(255, 255, 255, 0.12) !important;
          color: #ffffff !important;
        }
        .phone-prefix-select option {
          background: var(--bg-card, #111111);
          color: var(--text-primary, #ffffff);
        }
        [data-theme='dark'] .phone-prefix-select option,
        .dark .phone-prefix-select option {
          background: #181818 !important;
          color: #ffffff !important;
        }
        .phone-input-group.focused .phone-prefix-select {
          border-color: var(--brand-red);
          box-shadow: 0 0 0 4px rgba(247, 55, 79, 0.12);
        }
        [data-theme='dark'] .phone-input-group.focused .phone-prefix-select,
        .dark .phone-input-group.focused .phone-prefix-select {
          border-color: var(--brand-red, #ff4d6a) !important;
          box-shadow: 0 0 0 4px rgba(247, 55, 79, 0.2) !important;
        }
        .select-chevron {
          position: absolute;
          right: 12px;
          top: 50%;
          transform: translateY(-50%);
          pointer-events: none;
          color: var(--text-muted);
          transition: color 0.22s var(--ease-premium);
        }
        .phone-input-group.focused .select-chevron {
          color: var(--brand-red);
        }
        .terms-checkbox-field {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          margin-top: 2px;
          user-select: none;
        }
        .terms-checkbox-field .animated-checkbox {
          margin-top: 1px;
        }
        .terms-checkbox-field label {
          font-size: 0.85rem;
          color: var(--text-secondary);
          cursor: pointer;
          line-height: 1.45;
        }
        [data-theme='dark'] .terms-checkbox-field label,
        .dark .terms-checkbox-field label {
          color: #9ca3af !important;
        }
        .terms-checkbox-field label a {
          color: var(--brand-red);
          font-weight: 600;
          text-decoration: underline;
        }
        .terms-checkbox-field label a:hover {
          color: var(--brand-red-hover);
        }
        .register-error {
          background: rgba(226, 55, 68, 0.08);
          border: 1px solid rgba(226, 55, 68, 0.25);
          color: var(--danger);
          padding: 12px 16px;
          border-radius: 10px;
          margin-bottom: 18px;
          font-size: 0.9rem;
          animation: registerErrorIn 180ms var(--ease-premium);
          display: flex;
          align-items: center;
          gap: 8px;
        }
        @keyframes registerErrorIn {
          from { opacity: 0; transform: translateY(-4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .register-submit {
          width: 100%;
          padding: 14px;
          background: linear-gradient(135deg, var(--brand-red), #d42d42);
          color: #fff;
          border: none;
          border-radius: 12px;
          font-size: 1rem;
          font-weight: 700;
          font-family: inherit;
          cursor: pointer;
          transition: transform 160ms var(--ease-premium), box-shadow 0.22s var(--ease-premium), opacity 0.22s var(--ease-premium);
          position: relative;
          overflow: hidden;
        }
        .register-submit:active:not(:disabled) {
          transform: scale(0.98);
        }
        .register-submit:disabled {
          opacity: 0.7;
          cursor: not-allowed;
        }
        .register-submit::after {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent);
          transform: translateX(-100%);
        }
        .register-submit:disabled::after {
          display: none;
        }
        .locate-btn {
          display: flex;
          align-items: center;
          gap: 6px;
          background: rgba(247,55,79,0.04);
          border: 1.5px solid var(--border-medium);
          color: var(--text-secondary);
          padding: 8px 14px;
          border-radius: 10px;
          font-size: 0.8rem;
          font-weight: 600;
          cursor: pointer;
          transition: color 0.22s var(--ease-premium), border-color 0.22s var(--ease-premium), background 0.22s var(--ease-premium), transform 160ms var(--ease-premium);
        }
        [data-theme='light'] .locate-btn {
          background: rgba(247, 55, 79, 0.04);
          border-color: var(--border-medium);
          color: var(--text-secondary);
        }
        [data-theme='dark'] .locate-btn,
        .dark .locate-btn {
          background: rgba(247, 55, 79, 0.1) !important;
          border: 1.5px solid rgba(255, 255, 255, 0.12) !important;
          color: #e5e7eb !important;
        }
        [data-theme='dark'] .locate-btn:hover,
        .dark .locate-btn:hover {
          background: rgba(247, 55, 79, 0.18) !important;
          border-color: var(--brand-red, #ff4d6a) !important;
          color: #ffffff !important;
        }
        .locate-btn:active:not(:disabled) {
          transform: scale(0.98);
        }
        .locate-btn:disabled {
          opacity: 0.7;
          cursor: wait;
        }
        .register-form-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
        }
        .register-span-full {
          grid-column: 1 / -1;
        }
        .register-map {
          height: 180px;
          border: 1px solid var(--border-medium);
          border-radius: 12px;
          margin-top: 2px;
          overflow: hidden;
          z-index: 1;
        }
        [data-theme='dark'] .register-map,
        .dark .register-map {
          border: 1px solid rgba(255, 255, 255, 0.12) !important;
        }
        [data-theme='dark'] .register-map .leaflet-tile,
        .dark .register-map .leaflet-tile {
          filter: brightness(0.6) invert(1) contrast(3) hue-rotate(200deg) saturate(0.3) brightness(0.7);
        }
        .custom-register-marker {
          background: transparent;
          border: 0;
        }
        .custom-register-marker div {
          position: relative;
          width: 18px;
          height: 18px;
          margin: 1px 0 0 3px;
          background: var(--brand-red);
          border: 2px solid var(--bg-card, #111111);
          border-radius: 50% 50% 50% 0;
          box-shadow: 0 6px 16px rgba(247, 55, 79, 0.35);
          font-size: 0 !important;
          line-height: 0 !important;
          text-align: left !important;
          transform: rotate(-45deg);
        }
        .custom-register-marker div::after {
          content: '';
          position: absolute;
          inset: 4px;
          background: #fff;
          border-radius: 999px;
        }
        .spin-icon {
          animation: spin 1s linear infinite;
          display: inline-block;
          vertical-align: middle;
          margin-right: 6px;
        }
        @media (hover: hover) and (pointer: fine) {
          .register-hero:hover img {
            transform: scale(1.05);
          }
          .phone-prefix-select:hover,
          .locate-btn:hover {
            border-color: var(--brand-red);
          }
          .locate-btn:hover {
            color: var(--brand-red);
            background: rgba(247,55,79,0.06);
          }
          .register-submit:hover:not(:disabled) {
            transform: translateY(-2px);
            box-shadow: 0 8px 28px rgba(247, 55, 79, 0.35);
          }
          .register-submit:hover::after {
            transform: translateX(100%);
            transition: transform 0.6s var(--ease-premium);
          }
        }
        @media (max-width: 768px) {
          .register-form-section {
            padding: 24px 16px;
          }
          .register-page {
            min-height: auto;
            display: block;
          }
          .register-form-container {
            padding: 24px 18px;
          }
          .register-form-grid {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 420px) {
          .phone-input-group {
            grid-template-columns: 102px minmax(0, 1fr);
            gap: 8px;
          }
          .phone-prefix-select {
            padding-left: 10px;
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
              <Flame size={16} color="#F7374F" /> Free delivery on your first 5 orders
            </div>
          </div>
        </div>

        <div className="register-form-section">
          <div className="register-form-container">
            <div className="brand-icon">
              <Flame size={22} color="#F7374F" fill="#F7374F" />
              <span style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--text-primary)' }}>ZingBite</span>
            </div>
            <h2>Sign Up</h2>
            <p className="subtitle">
              or <Link to="/login">login to your account</Link>
            </p>

            {error && <div className="register-error" role="alert"><AlertTriangle size={16} /> {error}</div>}

            <form onSubmit={handleSubmit}>
              <div className="register-form-grid">
                <div className={`form-field ${focusedField === 'username' ? 'focused' : ''} ${formData.username ? 'filled' : ''}`}>
                  <User size={16} className="field-icon" />
                  <label>Full Name</label>
                  <input
                    type="text"
                    name="username"
                    value={formData.username}
                    onChange={handleChange}
                    onFocus={() => setFocusedField('username')}
                    onBlur={() => setFocusedField(null)}
                    autoComplete="name"
                    required
                  />
                </div>

                <div className={`form-field ${focusedField === 'email' ? 'focused' : ''} ${formData.email ? 'filled' : ''}`}>
                  <Mail size={16} className="field-icon" />
                  <label>Email address</label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    onFocus={() => setFocusedField('email')}
                    onBlur={() => setFocusedField(null)}
                    autoComplete="email"
                    required
                  />
                </div>

                <div className={`phone-input-group register-span-full ${focusedField === 'mobile' ? 'focused' : ''}`}>
                  <div className="phone-prefix-select-wrapper">
                    <select 
                      value={countryCode} 
                      onChange={e => setCountryCode(e.target.value)}
                      onFocus={() => setFocusedField('mobile')}
                      onBlur={() => setFocusedField(null)}
                      className="phone-prefix-select"
                      aria-label="Country code"
                    >
                      <option value="91">+91 (IN)</option>
                      <option value="1">+1 (US)</option>
                      <option value="44">+44 (UK)</option>
                      <option value="971">+971 (UAE)</option>
                    </select>
                    <ChevronDown size={14} className="select-chevron" />
                  </div>
                  
                  <div className={`form-field ${focusedField === 'mobile' ? 'focused' : ''} ${formData.mobile ? 'filled' : ''}`}>
                    <Phone size={16} className="field-icon" />
                    <label>Mobile Number</label>
                    <input
                      type="tel"
                      name="mobile"
                      value={formData.mobile}
                      onChange={handleChange}
                      onFocus={() => setFocusedField('mobile')}
                      onBlur={() => setFocusedField(null)}
                      autoComplete="tel-national"
                      required
                    />
                  </div>
                </div>

                <div className={`form-field ${focusedField === 'password' ? 'focused' : ''} ${formData.password ? 'filled' : ''}`}>
                  <Lock size={16} className="field-icon" />
                  <label>Password</label>
                  <input
                    type="password"
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}
                    autoComplete="new-password"
                    required
                  />
                </div>

                <div className={`form-field ${focusedField === 'confirmPassword' ? 'focused' : ''} ${formData.confirmPassword ? 'filled' : ''}`}>
                  <Lock size={16} className="field-icon" />
                  <label>Confirm Password</label>
                  <input
                    type="password"
                    name="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    onFocus={() => setFocusedField('confirmPassword')}
                    onBlur={() => setFocusedField(null)}
                    autoComplete="new-password"
                    required
                  />
                </div>

                <div className={`form-field textarea-field register-span-full ${focusedField === 'address' ? 'focused' : ''} ${formData.address ? 'filled' : ''}`}>
                  <MapPin size={16} className="field-icon" />
                  <label>Delivery Address</label>
                  <textarea
                    name="address"
                    value={formData.address}
                    onChange={handleChange}
                    onFocus={() => setFocusedField('address')}
                    onBlur={() => setFocusedField(null)}
                    autoComplete="street-address"
                    required
                  />
                </div>

                <button type="button" onClick={detectLocation} disabled={geocoding} className="locate-btn register-span-full">
                  <MapPin size={12} style={{ color: 'var(--brand-red)' }} />
                  {geocoding ? 'Detecting Location...' : 'Auto-Detect Address'}
                </button>
                
                {leafletLoaded && formData.latitude != null && <div ref={mapRef} className="register-map" />}
                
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

                <button type="submit" className="register-submit register-span-full" disabled={loading}>
                  {loading ? <><Loader size={16} className="spin-icon" /> Creating...</> : 'CREATE ACCOUNT'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </>
  );
};

export default Register;
