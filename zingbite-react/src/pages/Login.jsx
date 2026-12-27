import AuthLogo from './AuthLogo';
import './Auth.css';
import { useState, useContext, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import { AlertTriangle, Loader, Mail, Lock, Eye, EyeOff, ArrowRight } from 'lucide-react';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  
  const { user, loading: authLoading, login } = useContext(AuthContext);
  const { showAlert } = useModal();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/';
  const submitting = useRef(false);

  // Auto-redirect already authenticated users
  useEffect(() => {
    if (authLoading || submitting.current) return;
    if (!user) return;
    // User is already logged in — redirect immediately
    const target = resolveRedirect(user, redirect);
    navigate(target, { replace: true });
  }, [user, authLoading, redirect, navigate]);

  function resolveRedirect(loggedUser, redirectPath) {
    if (loggedUser.role === 'delivery_partner') {
      return redirectPath.startsWith('/info/') ? redirectPath : '/delivery';
    } else if (loggedUser.role === 'restaurant_admin') {
      return redirectPath.startsWith('/info/') ? redirectPath : '/restaurant-admin';
    } else if (loggedUser.role === 'super_admin') {
      return redirectPath.startsWith('/info/') ? redirectPath : '/admin';
    }
    return redirectPath;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    submitting.current = true;
    const result = await login(email, password);
    setLoading(false);
    if (result.success) {
      const targetRedirect = resolveRedirect(result.user, redirect);
      navigate(targetRedirect, { state: { authSuccess: 'login' } });
    } else {
      submitting.current = false;
      setError(result.error || 'Login failed');
    }
  };

  return (
    <div className="auth-page login-page">
      <AuthLogo />
      <section className="auth-panel">
        <h1>Welcome back</h1>
        <p>New to ZingBite? <Link to="/register">Sign up</Link></p>
        {error && (
          <div className="auth-error" role="alert">
            <AlertTriangle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          {/* Email Address */}
          <div className="auth-input-group">
            <label htmlFor="login-email" className="auth-input-label">Email address</label>
            <div className={`auth-input-recessed ${focusedField === 'email' ? 'focused' : ''}`}>
              <Mail size={17} className="auth-input-icon" />
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                onFocus={() => setFocusedField('email')}
                onBlur={() => setFocusedField(null)}
                placeholder="name@email.com"
                id="login-email" autoComplete="email"
                required
              />
            </div>
          </div>

          {/* Password */}
          <div className="auth-input-group">
            <label htmlFor="login-password" className="auth-input-label">Password</label>
            <div className={`auth-input-recessed ${focusedField === 'password' ? 'focused' : ''}`}>
              <Lock size={17} className="auth-input-icon" />
              <input
                type={showPassword ? "text" : "password"}
                id="login-password" value={password}
                onChange={e => setPassword(e.target.value)}
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField(null)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword(prev => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {/* Remember Me & Forgot Password */}
          <div className="login-options-row">
            <label className="remember-me-toggle">
              <input type="checkbox" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} />
              <span>Remember me</span>
            </label>

            <button
              type="button"
              className="forgot-password-link"
              onClick={() => showAlert("Password reset instructions will be sent to your email.", "info")}
            >
              Forgot password?
            </button>
          </div>

          {/* Submit Button */}
          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? (
              <span className="auth-submit-text" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Loader size={16} className="spin-icon" /> Signing in...
              </span>
            ) : (
              <>
                <span className="auth-submit-text">Log in</span>
                <span className="auth-submit-arrow">
                  <ArrowRight size={18} />
                </span>
              </>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="login-divider-row">or continue with</div>

        {/* Social Login Buttons */}
        <div className="login-social-grid">
          <button type="button" className="login-social-pill" onClick={() => showAlert("Google sign-in coming soon!", "info")}>
            <svg width="17" height="17" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            <span>Google</span>
          </button>
          <button type="button" className="login-social-pill" onClick={() => showAlert("GitHub sign-in coming soon!", "info")}>
            <svg width="17" height="17" viewBox="0 0 24 24"><path fill="currentColor" d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.2 11.39.6.11.82-.26.82-.58 0-.29-.01-1.24-.02-2.24-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.17 0 0 1.01-.32 3.3 1.23.96-.27 1.98-.4 3-.4s2.04.13 3 .4c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.87.12 3.17.77.84 1.24 1.91 1.24 3.22 0 4.61-2.8 5.63-5.48 5.93.43.37.82 1.1.82 2.22 0 1.6-.01 2.89-.01 3.28 0 .32.22.7.83.58C20.56 21.8 24 17.3 24 12 24 5.37 18.63 0 12 0z"/></svg>
            <span>GitHub</span>
          </button>
        </div>
      </section>
    </div>
  );
};

export default Login;
