import { useState, useContext, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import { AlertTriangle, Loader, Mail, Lock, Flame } from 'lucide-react';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  
  const { user, loading: authLoading, login } = useContext(AuthContext);
  const { showAlert } = useModal();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/';

  // Auto-redirect already authenticated users
  useEffect(() => {
    if (authLoading) return;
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
    const result = await login(email, password);
    setLoading(false);
    if (result.success) {
      const targetRedirect = resolveRedirect(result.user, redirect);
      navigate(targetRedirect);
    } else {
      setError(result.error || 'Login failed');
    }
  };

  return (
    <>
      <style>{`
        .login-page {
          display: flex;
          min-height: calc(100vh - 72px);
          background: #111111;
          color: #E8E8E8;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, 'Outfit', sans-serif;
          overflow-x: hidden;
        }

        .login-hero {
          flex: 1.15;
          position: relative;
          overflow: hidden;
          display: none;
        }

        @media (min-width: 960px) {
          .login-hero { display: block; }
        }

        .login-hero img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          filter: brightness(0.68) contrast(1.08);
          transition: transform 8s ease;
        }

        .login-hero:hover img {
          transform: scale(1.04);
        }

        .login-hero-overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, rgba(255, 49, 95, 0.26) 0%, rgba(17, 17, 17, 0.9) 100%);
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          text-align: center;
          padding: 48px;
        }

        .login-hero-overlay::before {
          content: '';
          position: absolute;
          inset: 0;
          background: radial-gradient(ellipse at 50% 75%, rgba(255, 49, 95, 0.16) 0%, transparent 65%);
        }

        .login-hero-overlay h2 {
          font-size: 3.2rem;
          font-weight: 800;
          color: #ffffff;
          margin-bottom: 14px;
          line-height: 1.1;
          position: relative;
        }

        .login-hero-overlay p {
          color: rgba(255, 255, 255, 0.82);
          font-size: 1.1rem;
          max-width: 400px;
          position: relative;
        }

        .hero-flame {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          margin-top: 28px;
          padding: 10px 22px;
          border-radius: 30px;
          background: rgba(20, 20, 20, 0.7);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45), inset 0 1px 4px rgba(255, 255, 255, 0.12);
          color: #ffffff;
          font-size: 0.88rem;
          font-weight: 600;
          position: relative;
          backdrop-filter: blur(10px);
        }

        /* ── Form Section & Molded Convex Login Card ── */
        .login-form-section {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 48px 24px;
          background: #111111;
          position: relative;
        }

        .login-card-wrapper {
          perspective: 1200px;
          width: 100%;
          max-width: 430px;
          display: flex;
          justify-content: center;
        }

        .login-form-container {
          width: 100%;
          max-width: 430px;
          border-radius: 46px;
          padding: 44px 38px 40px;
          position: relative;
          transform-style: preserve-3d;
          border: none !important;
          outline: none;
          
          /* Smooth convex bulged surface: raised front (#1d1d1d/#171717) smoothly falling off to (#121212/#101010) */
          background:
            radial-gradient(ellipse at 48% 26%, #1d1d1d 0%, #171717 46%, #131313 78%, #101010 100%);
          
          /* Shady, diffuse neumorphic falloff and soft inner curvature */
          box-shadow:
            0 35px 70px rgba(0, 0, 0, 0.55),
            0 14px 32px rgba(0, 0, 0, 0.35),
            inset 0 2px 18px rgba(55, 55, 55, 0.14),
            inset 0 -16px 28px rgba(0, 0, 0, 0.45);
          
          animation: fadeInScale 0.45s ease-out both;
        }

        @keyframes fadeInScale {
          from { opacity: 0; transform: scale(0.96) translateY(14px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }

        /* ── Raised Circular Icon Avatar Dome ── */
        .login-avatar-dome {
          width: 72px;
          height: 72px;
          border-radius: 50%;
          margin: 0 auto 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: radial-gradient(circle at 36% 32%, #222222 0%, #171717 60%, #121212 100%);
          box-shadow:
            0 12px 26px rgba(0, 0, 0, 0.45),
            0 4px 10px rgba(0, 0, 0, 0.25),
            inset 0 2px 6px rgba(60, 60, 60, 0.22),
            inset 0 -4px 10px rgba(0, 0, 0, 0.45);
          transition: transform 0.25s ease, box-shadow 0.25s ease;
        }

        .login-avatar-dome:hover {
          transform: translateY(-2px);
          box-shadow:
            0 16px 30px rgba(0, 0, 0, 0.5),
            0 6px 14px rgba(0, 0, 0, 0.3),
            inset 0 2px 6px rgba(70, 70, 70, 0.25),
            inset 0 -4px 10px rgba(0, 0, 0, 0.45);
        }

        .login-avatar-icon {
          color: #FF315F;
          filter: drop-shadow(0 2px 6px rgba(255, 49, 95, 0.35));
        }

        .login-header-text {
          text-align: center;
          margin-bottom: 28px;
        }

        .login-header-text h2 {
          font-size: 1.75rem;
          font-weight: 700;
          color: #E8E8E8;
          margin: 0 0 6px;
          letter-spacing: -0.2px;
        }

        .login-header-text .subtitle {
          color: #777777;
          font-size: 0.92rem;
          margin: 0;
        }

        .login-header-text .subtitle a {
          color: #FF315F;
          font-weight: 600;
          text-decoration: none;
          margin-left: 4px;
          transition: color 0.2s ease;
        }

        .login-header-text .subtitle a:hover {
          color: #ff547a;
          text-decoration: underline;
        }

        /* ── Error Banner ── */
        .login-error {
          background: #161012;
          box-shadow:
            inset 3px 4px 8px rgba(0, 0, 0, 0.5),
            inset -2px -2px 5px rgba(45, 20, 25, 0.2);
          color: #FF315F;
          padding: 12px 16px;
          border-radius: 16px;
          margin-bottom: 22px;
          font-size: 0.88rem;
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

        /* ── Recessed / Molded Inputs ── */
        .form-field {
          position: relative;
          margin-bottom: 18px;
        }

        .form-field-recessed {
          position: relative;
          width: 100%;
          border-radius: 20px;
          background: #101010;
          box-shadow:
            inset 6px 7px 14px rgba(0, 0, 0, 0.55),
            inset -3px -3px 8px rgba(35, 35, 35, 0.15);
          transition: box-shadow 0.25s ease;
        }

        .form-field-recessed.focused {
          box-shadow:
            inset 8px 9px 18px rgba(0, 0, 0, 0.68),
            inset -3px -3px 8px rgba(45, 45, 45, 0.22);
        }

        .form-field input {
          width: 100%;
          padding: 16px 18px 16px 48px;
          background: transparent;
          border: none;
          outline: none;
          border-radius: 20px;
          font-size: 0.95rem;
          font-family: inherit;
          color: #E8E8E8;
          transition: color 0.2s ease;
        }

        .form-field input::placeholder {
          color: #606060;
          font-size: 0.92rem;
        }

        .form-field .field-icon {
          position: absolute;
          left: 18px;
          top: 50%;
          transform: translateY(-50%);
          color: #777777;
          transition: color 0.25s ease, filter 0.25s ease;
          pointer-events: none;
          z-index: 1;
        }

        .form-field-recessed.focused .field-icon {
          color: #FF315F;
          filter: drop-shadow(0 0 6px rgba(255, 49, 95, 0.3));
        }

        /* ── Options Row (Remember Me + Forgot Password) ── */
        .login-options-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin: 12px 4px 22px;
          font-size: 0.85rem;
        }

        .remember-me-toggle {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #777777;
          cursor: pointer;
          user-select: none;
          transition: color 0.2s ease;
        }

        .remember-me-toggle:hover {
          color: #a0a0a0;
        }

        .remember-checkbox {
          width: 17px;
          height: 17px;
          border-radius: 6px;
          background: #101010;
          box-shadow:
            inset 2px 2px 5px rgba(0, 0, 0, 0.55),
            inset -1px -1px 3px rgba(35, 35, 35, 0.15);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s ease;
          border: none;
          cursor: pointer;
        }

        .remember-checkbox.is-checked {
          background: #FF315F;
          box-shadow:
            0 2px 8px rgba(255, 49, 95, 0.4),
            inset 0 1px 3px rgba(255, 255, 255, 0.25);
        }

        .forgot-password-link {
          color: #FF315F;
          font-weight: 600;
          text-decoration: none;
          background: none;
          border: none;
          cursor: pointer;
          padding: 0;
          font-size: 0.85rem;
          font-family: inherit;
          transition: color 0.2s ease;
        }

        .forgot-password-link:hover {
          text-decoration: underline;
          color: #ff547a;
        }

        /* ── Raised Molded Sign In Button ── */
        .login-submit {
          width: 100%;
          padding: 16px 20px;
          background: linear-gradient(145deg, #1a1a1a 0%, #131313 100%);
          color: #FF315F;
          border: none;
          border-radius: 20px;
          font-size: 1rem;
          font-weight: 700;
          letter-spacing: 0.5px;
          font-family: inherit;
          cursor: pointer;
          box-shadow:
            0 14px 30px rgba(0, 0, 0, 0.35),
            0 4px 13px rgba(0, 0, 0, 0.18),
            inset 0 1px 8px rgba(45, 45, 45, 0.18),
            inset 0 -3px 8px rgba(0, 0, 0, 0.35);
          transition: transform 0.2s ease, box-shadow 0.25s ease, color 0.2s ease;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
        }

        .login-submit:hover:not(:disabled) {
          transform: translateY(-2px);
          color: #ff547a;
          box-shadow:
            0 18px 36px rgba(0, 0, 0, 0.45),
            0 6px 16px rgba(0, 0, 0, 0.22),
            inset 0 1px 10px rgba(55, 55, 55, 0.22),
            inset 0 -3px 8px rgba(0, 0, 0, 0.35);
        }

        .login-submit:active:not(:disabled) {
          transform: translateY(0);
          box-shadow:
            inset 5px 6px 12px rgba(0, 0, 0, 0.55),
            inset -3px -3px 8px rgba(35, 35, 35, 0.16);
        }

        .login-submit:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .spin-icon {
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        /* ── Divider & Social Buttons ── */
        .login-divider {
          display: flex;
          align-items: center;
          gap: 14px;
          margin: 26px 0 18px;
          color: #777777;
          font-size: 0.82rem;
          font-weight: 500;
        }

        .login-divider::before,
        .login-divider::after {
          content: '';
          flex: 1;
          height: 1px;
          background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.07), transparent);
        }

        .social-login-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
        }

        .social-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          padding: 12px 14px;
          border-radius: 18px;
          background: linear-gradient(145deg, #161616, #121212);
          border: none;
          cursor: pointer;
          font-weight: 600;
          font-size: 0.86rem;
          color: #777777;
          box-shadow:
            0 8px 18px rgba(0, 0, 0, 0.28),
            0 2px 6px rgba(0, 0, 0, 0.16),
            inset 0 1px 4px rgba(45, 45, 45, 0.15),
            inset 0 -2px 5px rgba(0, 0, 0, 0.3);
          transition: transform 0.2s ease, box-shadow 0.25s ease, color 0.2s ease;
        }

        .social-btn:hover {
          transform: translateY(-2px);
          color: #E8E8E8;
          box-shadow:
            0 12px 24px rgba(0, 0, 0, 0.38),
            0 4px 10px rgba(0, 0, 0, 0.20),
            inset 0 1px 6px rgba(55, 55, 55, 0.2);
        }

        .social-btn:active {
          transform: translateY(0);
          box-shadow:
            inset 4px 4px 8px rgba(0, 0, 0, 0.5),
            inset -2px -2px 5px rgba(35, 35, 35, 0.15);
        }

        @media (max-width: 768px) {
          .login-form-section {
            padding: 32px 16px;
          }
          .login-form-container {
            padding: 34px 24px 30px;
            border-radius: 38px;
            width: calc(100% - 16px);
          }
          .login-avatar-dome {
            width: 64px;
            height: 64px;
            margin-bottom: 16px;
          }
          .login-header-text h2 {
            font-size: 1.5rem;
          }
        }
      `}</style>

      <div className="login-page page-enter">
        <div className="login-hero">
          <img src="https://images.unsplash.com/photo-1504674900247-0877df9cc836?q=80&w=2070&auto=format&fit=crop" alt="Food" loading="lazy" />
          <div className="login-hero-overlay">
            <h2>Welcome<br/>Back!</h2>
            <p>Order your favorite food from the best restaurants in town</p>
            <div className="hero-flame">
              <Flame size={16} color="#FF315F" /> 50% OFF your first order
            </div>
          </div>
        </div>

        <div className="login-form-section">
          <div className="login-card-wrapper">
            <div className="login-form-container">
              {/* Molded Raised Avatar Dome */}
              <div className="login-avatar-dome">
                <Flame size={32} className="login-avatar-icon" fill="#FF315F" />
              </div>

              <div className="login-header-text">
                <h2>Welcome Back</h2>
                <p className="subtitle">
                  Don't have an account? <Link to="/register">Sign up</Link>
                </p>
              </div>

              {error && (
                <div className="login-error" role="alert">
                  <AlertTriangle size={16} />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate>
                <div className="form-field">
                  <div className={`form-field-recessed ${focusedField === 'email' ? 'focused' : ''}`}>
                    <Mail size={17} className="field-icon" />
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      onFocus={() => setFocusedField('email')}
                      onBlur={() => setFocusedField(null)}
                      placeholder="Email address"
                      autoComplete="email"
                      required
                    />
                  </div>
                </div>

                <div className="form-field">
                  <div className={`form-field-recessed ${focusedField === 'password' ? 'focused' : ''}`}>
                    <Lock size={17} className="field-icon" />
                    <input
                      type="password"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      onFocus={() => setFocusedField('password')}
                      onBlur={() => setFocusedField(null)}
                      placeholder="Password"
                      autoComplete="current-password"
                      required
                    />
                  </div>
                </div>

                <div className="login-options-row">
                  <label className="remember-me-toggle">
                    <span 
                      className={`remember-checkbox ${rememberMe ? 'is-checked' : ''}`}
                      onClick={() => setRememberMe(prev => !prev)}
                      role="checkbox"
                      aria-checked={rememberMe}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === ' ' || e.key === 'Enter') {
                          e.preventDefault();
                          setRememberMe(prev => !prev);
                        }
                      }}
                    >
                      {rememberMe && (
                        <svg width="11" height="9" viewBox="0 0 11 9" fill="none">
                          <path d="M1 4.5L4 7.5L10 1.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      )}
                    </span>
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

                <button type="submit" className="login-submit" disabled={loading}>
                  {loading ? <><Loader size={16} className="spin-icon" /> Signing in...</> : 'Sign In'}
                </button>
              </form>

              <div className="login-divider">or continue with</div>

              <div className="social-login-grid">
                <button type="button" className="social-btn" onClick={() => showAlert("Google sign-in coming soon!", "info")}>
                  <svg width="16" height="16" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
                  <span>Google</span>
                </button>
                <button type="button" className="social-btn" onClick={() => showAlert("GitHub sign-in coming soon!", "info")}>
                  <svg width="16" height="16" viewBox="0 0 24 24"><path fill="currentColor" d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.2 11.39.6.11.82-.26.82-.58 0-.29-.01-1.24-.02-2.24-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.17 0 0 1.01-.32 3.3 1.23.96-.27 1.98-.4 3-.4s2.04.13 3 .4c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.87.12 3.17.77.84 1.24 1.91 1.24 3.22 0 4.61-2.8 5.63-5.48 5.93.43.37.82 1.1.82 2.22 0 1.6-.01 2.89-.01 3.28 0 .32.22.7.83.58C20.56 21.8 24 17.3 24 12 24 5.37 18.63 0 12 0z"/></svg>
                  <span>GitHub</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Login;
