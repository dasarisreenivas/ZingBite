import AuthLogo from './AuthLogo';
import './Auth.css';
import { useState, useRef, useEffect, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { AlertTriangle, Loader, MapPin, Mail, Lock, User, Phone, Eye, EyeOff, ArrowRight } from 'lucide-react';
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
        navigate('/', { state: { authSuccess: 'register' } });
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
    <div className="auth-page register-page">
      <AuthLogo />
      <section className="auth-panel">
        <h1>Create account</h1>
        <p>Already have an account? <Link to="/login">Log in</Link></p>
        {error && (
          <div className="auth-error" role="alert">
            <AlertTriangle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="register-form-grid">
            {/* Full Name */}
            <div className="auth-input-group">
              <label htmlFor="register-username" className="auth-input-label">Full Name</label>
              <div className={`auth-input-recessed ${focusedField === 'username' ? 'focused' : ''}`}>
                <User size={16} className="auth-input-icon" />
                <input
                  type="text"
                  id="register-username" name="username"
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
            <div className="auth-input-group">
              <label htmlFor="register-email" className="auth-input-label">Email address</label>
              <div className={`auth-input-recessed ${focusedField === 'email' ? 'focused' : ''}`}>
                <Mail size={16} className="auth-input-icon" />
                <input
                  type="email"
                  id="register-email" name="email"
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
            <div className="auth-input-group register-span-full">
              <label htmlFor="register-mobile" className="auth-input-label">Mobile Number</label>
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
                </div>

                <div className={`auth-input-recessed ${focusedField === 'mobile' ? 'focused' : ''}`}>
                  <Phone size={16} className="auth-input-icon" />
                  <input
                    type="tel"
                    id="register-mobile" name="mobile"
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
            <div className="auth-input-group">
              <label htmlFor="register-password" className="auth-input-label">Password</label>
              <div className={`auth-input-recessed ${focusedField === 'password' ? 'focused' : ''}`}>
                <Lock size={16} className="auth-input-icon" />
                <input
                  type={showPassword ? "text" : "password"}
                  id="register-password" name="password"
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
                  className="auth-password-toggle"
                  onClick={() => setShowPassword(prev => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Confirm Password */}
            <div className="auth-input-group">
              <label htmlFor="register-confirmPassword" className="auth-input-label">Confirm Password</label>
              <div className={`auth-input-recessed ${focusedField === 'confirmPassword' ? 'focused' : ''}`}>
                <Lock size={16} className="auth-input-icon" />
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  id="register-confirmPassword" name="confirmPassword"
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
                  className="auth-password-toggle"
                  onClick={() => setShowConfirmPassword(prev => !prev)}
                  aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                >
                  {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Delivery Address */}
            <div className="auth-input-group register-span-full">
              <label htmlFor="register-address" className="auth-input-label">Delivery Address</label>
              <div className={`register-textarea-recessed ${focusedField === 'address' ? 'focused' : ''}`}>
                <MapPin size={16} className="register-textarea-icon" />
                <textarea
                  id="register-address" name="address"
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
            <button type="submit" className="auth-submit-btn register-span-full" disabled={loading}>
              {loading ? (
                <span className="auth-submit-text" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Loader size={16} className="spin-icon" /> Creating Account...
                </span>
              ) : (
                <>
                  <span className="auth-submit-text">Create account</span>
                  <span className="auth-submit-arrow">
                    <ArrowRight size={18} />
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};

export default Register;
