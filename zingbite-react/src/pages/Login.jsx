import { useState, useContext, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import { AlertTriangle, Loader, Mail, Lock, Flame, Eye, EyeOff, ArrowRight } from 'lucide-react';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
          background: #0d0f13;
          color: #ffffff;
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
          filter: brightness(0.65) contrast(1.1);
          transition: transform 8s ease;
        }

        .login-hero:hover img {
          transform: scale(1.04);
        }

        .login-hero-overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, rgba(255, 42, 95, 0.28) 0%, rgba(13, 15, 19, 0.92) 100%);
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          text-align: center;
          padding: 40px;
        }

        .login-hero-overlay::before {
          content: '';
          position: absolute;
          inset: 0;
          background: radial-gradient(ellipse at 50% 75%, rgba(255, 42, 95, 0.18) 0%, transparent 65%);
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
          margin-top: 24px;
          padding: 9px 20px;
          border-radius: 30px;
          background: rgba(18, 20, 26, 0.75);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45), inset 0 1px 4px rgba(255, 255, 255, 0.12);
          color: #ffffff;
          font-size: 0.86rem;
          font-weight: 600;
          position: relative;
          backdrop-filter: blur(10px);
        }

        /* ── Form Section & Molded Neumorphic Card ── */
        .login-form-section {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px 20px 28px;
          background: #0d0f13;
          position: relative;
        }

        .login-card-wrapper {
          perspective: 1200px;
          width: 100%;
          max-width: 420px;
          display: flex;
          justify-content: center;
          margin-top: -12px;
        }

        .login-form-container {
          width: 100%;
          max-width: 420px;
          border-radius: 38px;
          padding: 30px 30px 26px;
          position: relative;
          transform-style: preserve-3d;
          border: none !important;
          outline: none !important;
          
          /* Smooth bulged convex surface */
          background:
            radial-gradient(ellipse at 50% 16%, #1f232b 0%, #171a20 48%, #13151a 80%, #0f1115 100%);
          
          /* Soft diffuse outer drop shadow and subtle inner convex rim */
          box-shadow:
            0 28px 65px rgba(0, 0, 0, 0.7),
            0 10px 25px rgba(0, 0, 0, 0.45),
            inset 0 1.5px 10px rgba(255, 255, 255, 0.06),
            inset 0 -12px 22px rgba(0, 0, 0, 0.5);
          
          animation: fadeInScale 0.45s ease-out both;
        }

        @keyframes fadeInScale {
          from { opacity: 0; transform: scale(0.96) translateY(12px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }

        /* ── Brand Header Dome ── */
        .login-brand-header {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          margin-bottom: 16px;
        }

        .login-logo-dome {
          width: 52px;
          height: 52px;
          border-radius: 18px;
          background: linear-gradient(145deg, #1e222a, #13161c);
          box-shadow:
            0 8px 20px rgba(0, 0, 0, 0.6),
            inset 0 1px 2px rgba(255, 255, 255, 0.1),
            inset 0 -2px 4px rgba(0, 0, 0, 0.5);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.25s ease, box-shadow 0.25s ease;
        }

        .login-logo-dome:hover {
          transform: translateY(-2px);
          box-shadow:
            0 12px 24px rgba(0, 0, 0, 0.68),
            inset 0 1px 3px rgba(255, 255, 255, 0.14);
        }

        .login-logo-icon {
          color: #ff2a5f;
          filter: drop-shadow(0 2px 8px rgba(255, 42, 95, 0.45));
        }

        .login-brand-title {
          font-size: 1.55rem;
          font-weight: 800;
          letter-spacing: -0.4px;
          color: #ffffff;
        }

        .login-brand-title .accent {
          color: #ff2a5f;
        }

        /* ── Header Title & Subtitle ── */
        .login-title-wrap {
          text-align: center;
          margin-bottom: 22px;
        }

        .login-title-wrap h1 {
          font-size: 2.05rem;
          font-weight: 800;
          color: #ffffff;
          margin: 0 0 4px;
          letter-spacing: -0.4px;
        }

        .login-title-wrap .subtitle {
          font-size: 0.88rem;
          color: #717680;
          margin: 0;
          font-weight: 500;
        }

        .login-title-wrap .subtitle a {
          color: #ff2a5f;
          font-weight: 700;
          text-decoration: none;
          margin-left: 4px;
          transition: opacity 0.2s ease;
        }

        .login-title-wrap .subtitle a:hover {
          opacity: 0.85;
          text-decoration: underline;
        }

        /* ── Error Banner ── */
        .login-error {
          background: #181114;
          box-shadow:
            inset 3px 4px 8px rgba(0, 0, 0, 0.55),
            inset -2px -2px 5px rgba(255, 42, 95, 0.15);
          color: #ff2a5f;
          padding: 10px 14px;
          border-radius: 16px;
          margin-bottom: 16px;
          font-size: 0.86rem;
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

        /* ── Recessed Inputs & Static Labels ── */
        .login-input-group {
          margin-bottom: 16px;
        }

        .login-input-label {
          display: block;
          font-size: 0.83rem;
          font-weight: 500;
          color: #8b929f;
          margin-bottom: 7px;
          padding-left: 6px;
          letter-spacing: 0.1px;
        }

        .login-input-recessed {
          position: relative;
          width: 100%;
          height: 52px;
          border-radius: 26px !important;
          background: #0f1115 !important;
          overflow: hidden !important;
          box-shadow:
            inset 4px 5px 10px rgba(0, 0, 0, 0.75),
            inset -2px -2px 6px rgba(255, 255, 255, 0.03) !important;
          display: flex;
          align-items: center;
          transition: box-shadow 0.25s ease;
          border: none !important;
          outline: none !important;
        }

        .login-input-recessed.focused {
          box-shadow:
            inset 5px 6px 12px rgba(0, 0, 0, 0.85),
            inset -2px -2px 6px rgba(255, 42, 95, 0.08) !important;
        }

        .login-input-icon {
          position: absolute;
          left: 18px;
          color: #5a6270;
          pointer-events: none;
          transition: color 0.25s ease, filter 0.25s ease;
          z-index: 2;
        }

        .login-input-recessed.focused .login-input-icon {
          color: #ff2a5f;
          filter: drop-shadow(0 0 6px rgba(255, 42, 95, 0.35));
        }

        /* Pure unbordered, rounded input styling with complete autofill neutralization */
        .login-input-recessed input,
        .login-page .login-input-recessed input {
          width: 100% !important;
          height: 100% !important;
          padding: 0 48px 0 48px !important;
          background: transparent !important;
          border: none !important;
          outline: none !important;
          border-radius: 26px !important;
          font-size: 0.94rem !important;
          color: #ffffff !important;
          font-family: inherit !important;
          box-shadow: none !important;
          box-sizing: border-box !important;
        }

        .login-input-recessed input:focus,
        .login-page .login-input-recessed input:focus {
          border: none !important;
          outline: none !important;
          box-shadow: none !important;
          background: transparent !important;
        }

        .login-input-recessed input::placeholder {
          color: #4f5765 !important;
        }

        /* Counter Chrome / Edge Autofill rectangular highlight & enforce dark rounded theme */
        .login-input-recessed input:-webkit-autofill,
        .login-input-recessed input:-webkit-autofill:hover,
        .login-input-recessed input:-webkit-autofill:focus,
        .login-input-recessed input:-webkit-autofill:active,
        .login-page .login-input-recessed input:-webkit-autofill,
        .login-page .login-input-recessed input:-webkit-autofill:hover,
        .login-page .login-input-recessed input:-webkit-autofill:focus,
        .login-page .login-input-recessed input:-webkit-autofill:active {
          -webkit-box-shadow: 0 0 0 1000px #0f1115 inset !important;
          -webkit-text-fill-color: #ffffff !important;
          box-shadow: 0 0 0 1000px #0f1115 inset !important;
          color: #ffffff !important;
          caret-color: #ffffff !important;
          border: none !important;
          outline: none !important;
          border-radius: 26px !important;
          transition: background-color 5000s ease-in-out 0s;
        }

        .login-password-toggle {
          position: absolute;
          right: 16px;
          background: transparent;
          border: none;
          color: #5a6270;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 6px;
          border-radius: 50%;
          transition: color 0.2s ease;
          z-index: 2;
        }

        .login-password-toggle:hover {
          color: #d1d5db;
        }

        /* ── Tactile Raised LOGIN Button ── */
        .login-submit-btn {
          position: relative;
          width: 100%;
          height: 52px;
          border-radius: 26px;
          background: linear-gradient(180deg, #1e2229 0%, #15181e 100%);
          box-shadow:
            0 10px 22px rgba(0, 0, 0, 0.5),
            inset 0 1px 2px rgba(255, 255, 255, 0.09),
            inset 0 -2px 4px rgba(0, 0, 0, 0.4);
          border: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-top: 20px;
          transition: transform 0.2s ease, box-shadow 0.25s ease;
        }

        .login-submit-btn:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow:
            0 14px 28px rgba(0, 0, 0, 0.6),
            inset 0 1px 2px rgba(255, 255, 255, 0.12),
            inset 0 -2px 4px rgba(0, 0, 0, 0.4);
        }

        .login-submit-btn:active:not(:disabled) {
          transform: translateY(0);
          box-shadow:
            inset 4px 5px 10px rgba(0, 0, 0, 0.75),
            inset -1px -1px 3px rgba(255, 255, 255, 0.04);
        }

        .login-submit-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .login-submit-text {
          color: #ffffff;
          font-size: 0.94rem;
          font-weight: 700;
          letter-spacing: 1.4px;
          text-transform: uppercase;
        }

        .login-submit-arrow {
          position: absolute;
          right: 22px;
          color: #ff2a5f;
          display: flex;
          align-items: center;
          transition: transform 0.2s ease;
        }

        .login-submit-btn:hover:not(:disabled) .login-submit-arrow {
          transform: translateX(3px);
        }

        .spin-icon {
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        /* ── Divider & Social Buttons ── */
        .login-divider-row {
          display: flex;
          align-items: center;
          gap: 14px;
          margin: 22px 0 18px;
          color: #5a6270;
          font-size: 0.78rem;
          font-weight: 500;
        }

        .login-divider-row::before,
        .login-divider-row::after {
          content: '';
          flex: 1;
          height: 1px;
          background: rgba(255, 255, 255, 0.06);
        }

        .login-social-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
        }

        .login-social-pill {
          height: 46px;
          border-radius: 23px;
          background: linear-gradient(180deg, #1c2026 0%, #14171c 100%);
          box-shadow:
            0 8px 18px rgba(0, 0, 0, 0.45),
            inset 0 1px 2px rgba(255, 255, 255, 0.08),
            inset 0 -2px 4px rgba(0, 0, 0, 0.35);
          border: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          color: #d1d5db;
          font-size: 0.86rem;
          font-weight: 600;
          transition: transform 0.2s ease, box-shadow 0.25s ease, color 0.2s ease;
        }

        .login-social-pill:hover {
          transform: translateY(-2px);
          color: #ffffff;
          box-shadow:
            0 12px 24px rgba(0, 0, 0, 0.55),
            inset 0 1px 2px rgba(255, 255, 255, 0.1);
        }

        .login-social-pill:active {
          transform: translateY(0);
          box-shadow:
            inset 4px 4px 8px rgba(0, 0, 0, 0.65),
            inset -1px -1px 3px rgba(255, 255, 255, 0.04);
        }

        @media (max-width: 768px) {
          .login-form-section {
            padding: 20px 14px;
          }
          .login-form-container {
            padding: 26px 18px 22px;
            border-radius: 34px;
            width: calc(100% - 8px);
          }
          .login-title-wrap h1 {
            font-size: 1.8rem;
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
              <Flame size={16} color="#ff2a5f" /> 50% OFF your first order
            </div>
          </div>
        </div>

        <div className="login-form-section">
          <div className="login-card-wrapper">
            <div className="login-form-container">
              {/* Brand Header Dome */}
              <div className="login-brand-header">
                <div className="login-logo-dome">
                  <Flame size={26} className="login-logo-icon" fill="#ff2a5f" />
                </div>
                <div className="login-brand-title">
                  Zing<span className="accent">Bite</span>
                </div>
              </div>

              {/* Login Title */}
              <div className="login-title-wrap">
                <h1>Login</h1>
                <p className="subtitle">
                  or <Link to="/register">create an account</Link>
                </p>
              </div>

              {error && (
                <div className="login-error" role="alert">
                  <AlertTriangle size={16} />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate>
                {/* Email Address */}
                <div className="login-input-group">
                  <label className="login-input-label">Email address</label>
                  <div className={`login-input-recessed ${focusedField === 'email' ? 'focused' : ''}`}>
                    <Mail size={17} className="login-input-icon" />
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      onFocus={() => setFocusedField('email')}
                      onBlur={() => setFocusedField(null)}
                      placeholder="name@email.com"
                      autoComplete="email"
                      required
                    />
                  </div>
                </div>

                {/* Password */}
                <div className="login-input-group">
                  <label className="login-input-label">Password</label>
                  <div className={`login-input-recessed ${focusedField === 'password' ? 'focused' : ''}`}>
                    <Lock size={17} className="login-input-icon" />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      onFocus={() => setFocusedField('password')}
                      onBlur={() => setFocusedField(null)}
                      placeholder="••••••••"
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      className="login-password-toggle"
                      onClick={() => setShowPassword(prev => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                {/* Submit Button */}
                <button type="submit" className="login-submit-btn" disabled={loading}>
                  {loading ? (
                    <span className="login-submit-text" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Loader size={16} className="spin-icon" /> Signing in...
                    </span>
                  ) : (
                    <>
                      <span className="login-submit-text">LOGIN</span>
                      <span className="login-submit-arrow">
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
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Login;
