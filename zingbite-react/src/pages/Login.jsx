import { useState, useContext, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import { AlertTriangle, Loader, Mail, Lock, Flame, Eye, EyeOff } from 'lucide-react';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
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
        /* ── Convex Neumorphic Design System Tokens ── */
        .login-page {
          --login-bg: #111111;
          --login-card-bg: radial-gradient(
            ellipse 110% 95% at 28% 18%,
            #242424 0%,
            #202020 22%,
            #1c1c1c 45%,
            #191919 68%,
            #161616 84%,
            #141414 100%
          );
          --login-card-shadow:
            30px 36px 70px rgba(0, 0, 0, 0.72),
            12px 20px 38px rgba(0, 0, 0, 0.40),
            -18px -20px 44px rgba(42, 42, 42, 0.32),
            inset 18px 18px 38px rgba(48, 48, 48, 0.18),
            inset -22px -24px 42px rgba(0, 0, 0, 0.38),
            inset 0 2px 2px rgba(255, 255, 255, 0.035);
          --login-card-blur: radial-gradient(
            ellipse at center,
            rgba(26, 26, 26, 0.45) 0%,
            rgba(26, 26, 26, 0.22) 38%,
            rgba(26, 26, 26, 0) 72%
          );
          --login-card-border: rgba(255, 255, 255, 0.045);
          --login-text: #f5f5f5;
          --login-text-secondary: #9b9b9b;
          --login-placeholder: #6f6f6f;
          --login-input-bg: #16181a;
          --login-input-shadow:
            inset 5px 5px 12px rgba(0, 0, 0, 0.36),
            inset -4px -4px 10px rgba(255, 255, 255, 0.025),
            4px 5px 12px rgba(0, 0, 0, 0.16);
          --login-input-focus-shadow:
            0 0 0 3px rgba(247, 55, 79, 0.18),
            inset 5px 5px 12px rgba(0, 0, 0, 0.36),
            inset -4px -4px 10px rgba(255, 255, 255, 0.025);
          --login-input-color: #f1f1f1;
          --login-social-bg: #181818;
          --login-social-border: 1px solid rgba(255, 255, 255, 0.04);
          --login-social-shadow:
            6px 8px 18px rgba(0, 0, 0, 0.4),
            -3px -3px 10px rgba(45, 45, 45, 0.15),
            inset 0 1px 1px rgba(255, 255, 255, 0.04);
          --login-social-shadow-hover:
            4px 6px 12px rgba(0, 0, 0, 0.5),
            -2px -2px 8px rgba(45, 45, 45, 0.2),
            inset 0 1px 1px rgba(255, 255, 255, 0.08);
          --login-social-text: #e0e0e0;
          --login-divider-line: rgba(255, 255, 255, 0.08);
          --login-divider-text: #6f6f6f;
          --login-btn-bg: linear-gradient(135deg, #F7374F 0%, #e02f43 100%);
          --login-btn-shadow:
            0 12px 26px rgba(247, 55, 79, 0.28),
            inset 0 1px 1px rgba(255, 255, 255, 0.22);
          --login-btn-shadow-hover:
            0 16px 32px rgba(247, 55, 79, 0.36),
            inset 0 1px 1px rgba(255, 255, 255, 0.3);
          --login-btn-shadow-active:
            0 6px 16px rgba(247, 55, 79, 0.2),
            inset 0 1px 1px rgba(255, 255, 255, 0.15);
          --login-theme: var(--brand-red, #F7374F);

          display: flex;
          min-height: calc(100vh - 72px);
          width: 100%;
          background: var(--login-bg);
          position: relative;
          overflow-x: hidden;
          transition:
            background-color 250ms ease,
            color 250ms ease,
            border-color 250ms ease,
            box-shadow 250ms ease,
            background 250ms ease;
        }

        [data-theme='light'] .login-page {
          --login-bg: #e7e5e1;
          --login-card-bg: radial-gradient(
            ellipse 105% 92% at 28% 18%,
            #f3f1ee 0%,
            #eeece8 24%,
            #e9e7e3 52%,
            #e4e2de 78%,
            #dedcd8 100%
          );
          --login-card-shadow:
            26px 32px 58px rgba(163, 158, 151, 0.38),
            -18px -20px 46px rgba(255, 255, 255, 0.90),
            inset 16px 16px 32px rgba(255, 255, 255, 0.30),
            inset -18px -20px 34px rgba(163, 158, 151, 0.15);
          --login-card-blur: radial-gradient(
            ellipse at center,
            rgba(231, 229, 225, 0.65) 0%,
            rgba(231, 229, 225, 0.30) 45%,
            rgba(231, 229, 225, 0) 75%
          );
          --login-card-border: rgba(0, 0, 0, 0.035);
          --login-text: #303236;
          --login-text-secondary: #747474;
          --login-placeholder: #8b8b8b;
          --login-input-bg: #e4e2de;
          --login-input-shadow:
            inset 5px 5px 10px rgba(163, 158, 151, 0.22),
            inset -5px -5px 10px rgba(255, 255, 255, 0.85);
          --login-input-focus-shadow:
            0 0 0 3px rgba(247, 55, 79, 0.15),
            inset 5px 5px 10px rgba(163, 158, 151, 0.22),
            inset -5px -5px 10px rgba(255, 255, 255, 0.85);
          --login-input-color: #333538;
          --login-social-bg: #e9e7e3;
          --login-social-border: 1px solid rgba(0, 0, 0, 0.04);
          --login-social-shadow:
            5px 6px 14px rgba(163, 158, 151, 0.28),
            -4px -4px 10px rgba(255, 255, 255, 0.85);
          --login-social-shadow-hover:
            3px 4px 10px rgba(163, 158, 151, 0.35),
            -2px -2px 8px rgba(255, 255, 255, 0.95);
          --login-social-text: #424448;
          --login-divider-line: rgba(0, 0, 0, 0.08);
          --login-divider-text: #8e8e8e;
          --login-btn-bg: linear-gradient(135deg, #F7374F 0%, #e02f43 100%);
          --login-btn-shadow:
            0 12px 26px rgba(247, 55, 79, 0.24),
            inset 0 1px 1px rgba(255, 255, 255, 0.35);
          --login-btn-shadow-hover:
            0 16px 32px rgba(247, 55, 79, 0.32),
            inset 0 1px 1px rgba(255, 255, 255, 0.4);
          --login-btn-shadow-active:
            0 6px 16px rgba(247, 55, 79, 0.18),
            inset 0 1px 1px rgba(255, 255, 255, 0.2);
          --login-theme: var(--brand-red, #F7374F);
        }

        /* ── Left Hero Section ── */
        .login-hero {
          flex: 1.15;
          position: relative;
          overflow: hidden;
          display: none;
        }

        @media (min-width: 960px) {
          .login-hero {
            display: block;
          }
        }

        .login-hero img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 8s ease;
        }

        .login-hero:hover img {
          transform: scale(1.05);
        }

        .login-hero-overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, rgba(247, 55, 79, 0.35) 0%, rgba(0, 0, 0, 0.72) 100%);
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          text-align: center;
          padding: 48px;
          z-index: 1;
        }

        .login-hero-overlay::before {
          content: '';
          position: absolute;
          inset: 0;
          background: radial-gradient(ellipse at 50% 80%, rgba(247, 55, 79, 0.18) 0%, transparent 60%);
        }

        .login-hero-overlay h2 {
          font-family: 'Outfit', sans-serif;
          font-size: 3.4rem;
          font-weight: 800;
          color: #ffffff;
          margin-bottom: 14px;
          line-height: 1.1;
          position: relative;
          letter-spacing: -0.5px;
          text-shadow: 0 4px 18px rgba(0, 0, 0, 0.45);
        }

        .login-hero-overlay p {
          color: rgba(255, 255, 255, 0.9);
          font-size: 1.15rem;
          max-width: 420px;
          position: relative;
          line-height: 1.5;
          text-shadow: 0 2px 10px rgba(0, 0, 0, 0.4);
        }

        .hero-flame-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          margin-top: 26px;
          padding: 10px 22px;
          border-radius: 30px;
          background: rgba(255, 255, 255, 0.12);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #ffffff;
          font-size: 0.9rem;
          font-weight: 650;
          position: relative;
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
        }

        /* ── Right Form Section ── */
        .login-form-section {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 48px 24px;
          position: relative;
          box-sizing: border-box;
        }

        @media (max-width: 960px) {
          .login-page {
            flex-direction: column;
          }
          .login-form-section {
            padding: 32px 16px;
            width: 100%;
          }
        }

        /* ── Convex Card Container ── */
        .login-form-container {
          position: relative;
          width: min(460px, calc(100vw - 32px));
          padding: 48px;
          border-radius: 32px;
          background: var(--login-card-bg);
          box-shadow: var(--login-card-shadow);
          border: 1px solid var(--login-card-border);
          animation: neumorphicCardEnter 500ms cubic-bezier(0.22, 1, 0.36, 1) both;
          z-index: 1;
          box-sizing: border-box;
          transition:
            background 250ms ease,
            box-shadow 250ms ease,
            border-color 250ms ease;
        }

        /* Ambient Outer Blur (seamlessly merges with page background) */
        .login-form-container::before {
          content: "";
          position: absolute;
          inset: -40px;
          background: var(--login-card-blur);
          filter: blur(30px);
          z-index: -1;
          pointer-events: none;
          border-radius: 48px;
          transition: background 250ms ease;
        }

        @keyframes neumorphicCardEnter {
          from {
            opacity: 0;
            transform: translateY(12px) scale(0.985);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @media (max-width: 500px) {
          .login-form-container {
            width: calc(100vw - 32px);
            padding: 32px 22px;
            border-radius: 28px;
          }
        }

        /* ── Branding Header ── */
        .login-brand-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 24px;
        }

        .login-brand-name {
          font-family: 'Outfit', sans-serif;
          font-weight: 800;
          font-size: 1.25rem;
          letter-spacing: -0.3px;
          color: var(--login-text);
          transition: color 250ms ease;
        }

        .login-brand-icon {
          color: var(--login-theme);
          filter: drop-shadow(0 2px 8px rgba(247, 55, 79, 0.35));
        }

        /* ── Headings ── */
        .login-title {
          font-family: 'Outfit', sans-serif;
          font-size: 34px;
          font-weight: 750;
          letter-spacing: -0.8px;
          color: var(--login-text);
          margin: 0 0 8px;
          line-height: 1.15;
          transition: color 250ms ease;
        }

        .login-subtitle {
          color: var(--login-text-secondary);
          font-size: 0.95rem;
          margin-bottom: 28px;
          line-height: 1.4;
          transition: color 250ms ease;
        }

        .login-subtitle a {
          color: var(--login-theme);
          font-weight: 650;
          text-decoration: none;
          transition: opacity 0.2s ease, color 250ms ease;
        }

        .login-subtitle a:hover {
          opacity: 0.85;
          text-decoration: underline;
        }

        /* ── Error Banner ── */
        .login-error-banner {
          background: rgba(226, 55, 68, 0.08);
          border: 1px solid rgba(226, 55, 68, 0.25);
          color: var(--danger, #ff4757);
          padding: 12px 16px;
          border-radius: 14px;
          margin-bottom: 20px;
          font-size: 0.88rem;
          font-weight: 500;
          animation: shakeError 0.4s ease-in-out;
          display: flex;
          align-items: center;
          gap: 10px;
        }

        @keyframes shakeError {
          0%, 100% { transform: translateX(0); }
          20%, 60% { transform: translateX(-5px); }
          40%, 80% { transform: translateX(5px); }
        }

        /* ── Recessed Form Fields ── */
        .login-field-group {
          display: flex;
          flex-direction: column;
          gap: 7px;
          margin-bottom: 20px;
          text-align: left;
        }

        .login-label {
          font-size: 13px;
          font-weight: 650;
          color: var(--login-text-secondary);
          display: flex;
          align-items: center;
          justify-content: space-between;
          letter-spacing: 0.1px;
          transition: color 200ms ease;
          user-select: none;
        }

        .login-input-wrapper {
          position: relative;
          width: 100%;
          display: flex;
          align-items: center;
        }

        .login-input-icon {
          position: absolute;
          left: 18px;
          color: var(--login-placeholder);
          pointer-events: none;
          transition: color 200ms ease;
          z-index: 1;
        }

        .login-input {
          width: 100%;
          height: 64px;
          border-radius: 16px;
          padding: 0 48px 0 50px;
          background: var(--login-input-bg);
          border: 1px solid var(--login-card-border);
          box-shadow: var(--login-input-shadow);
          color: var(--login-input-color);
          font-size: 15px;
          font-weight: 500;
          font-family: inherit;
          outline: none;
          box-sizing: border-box;
          transition:
            box-shadow 200ms ease,
            border-color 200ms ease,
            color 200ms ease,
            background 200ms ease;
        }

        .login-input::placeholder {
          color: var(--login-placeholder);
          font-weight: 400;
          opacity: 1;
          transition: color 200ms ease;
        }

        .login-input:focus {
          box-shadow: var(--login-input-focus-shadow);
          border-color: rgba(247, 55, 79, 0.3);
        }

        .login-field-group:focus-within .login-input-icon {
          color: var(--login-theme);
        }

        .login-field-group:focus-within .login-label {
          color: var(--login-text);
        }

        /* ── Password Visibility Button ── */
        .password-toggle-btn {
          position: absolute;
          right: 14px;
          background: transparent;
          border: none;
          cursor: pointer;
          color: var(--login-placeholder);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 8px;
          border-radius: 10px;
          transition: color 180ms ease, transform 160ms ease;
          outline: none;
          z-index: 1;
        }

        .password-toggle-btn:hover {
          color: var(--login-text);
          transform: scale(1.08);
        }

        .password-toggle-btn:active {
          transform: scale(0.94);
        }

        /* ── Primary Raised LOGIN Button ── */
        .login-submit-btn {
          width: 100%;
          height: 64px;
          border-radius: 16px;
          background: var(--login-btn-bg);
          color: #ffffff;
          border: none;
          font-size: 16px;
          font-weight: 800;
          letter-spacing: 0.4px;
          font-family: inherit;
          cursor: pointer;
          margin-top: 6px;
          box-shadow: var(--login-btn-shadow);
          transition:
            transform 180ms cubic-bezier(0.16, 1, 0.3, 1),
            box-shadow 180ms cubic-bezier(0.16, 1, 0.3, 1),
            opacity 180ms ease;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          position: relative;
          overflow: hidden;
        }

        .login-submit-btn:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: var(--login-btn-shadow-hover);
        }

        .login-submit-btn:active:not(:disabled) {
          transform: translateY(2px);
          box-shadow: var(--login-btn-shadow-active);
        }

        .login-submit-btn:disabled {
          opacity: 0.7;
          cursor: not-allowed;
          transform: none;
        }

        .login-submit-btn .spin-icon {
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        /* ── Muted Divider ── */
        .login-divider {
          display: flex;
          align-items: center;
          gap: 14px;
          margin: 28px 0 20px;
          color: var(--login-divider-text);
          font-size: 13px;
          font-weight: 500;
          user-select: none;
          transition: color 250ms ease;
        }

        .login-divider::before,
        .login-divider::after {
          content: '';
          flex: 1;
          height: 1px;
          background: var(--login-divider-line);
          transition: background 250ms ease;
        }

        /* ── Social Login Buttons ── */
        .login-social-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
        }

        .social-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          height: 52px;
          border-radius: 14px;
          background: var(--login-social-bg);
          border: var(--login-social-border);
          box-shadow: var(--login-social-shadow);
          cursor: pointer;
          font-weight: 600;
          font-size: 14px;
          color: var(--login-social-text);
          font-family: inherit;
          transition:
            transform 180ms cubic-bezier(0.16, 1, 0.3, 1),
            box-shadow 180ms cubic-bezier(0.16, 1, 0.3, 1),
            color 180ms ease,
            border-color 180ms ease,
            background 250ms ease;
          outline: none;
        }

        .social-btn:hover {
          transform: translateY(-1.5px);
          box-shadow: var(--login-social-shadow-hover);
          border-color: rgba(247, 55, 79, 0.25);
          color: var(--login-text);
        }

        .social-btn:active {
          transform: translateY(1.5px);
        }

        .social-btn svg {
          flex-shrink: 0;
        }
      `}</style>

      <div className="login-page page-enter">
        {/* Left Side Hero Banner */}
        <div className="login-hero">
          <img
            src="https://images.unsplash.com/photo-1504674900247-0877df9cc836?q=80&w=2070&auto=format&fit=crop"
            alt="Delicious food spread"
            loading="lazy"
          />
          <div className="login-hero-overlay">
            <h2>Welcome<br/>Back!</h2>
            <p>Order your favorite food from the best restaurants in town</p>
            <div className="hero-flame-badge">
              <Flame size={16} color="#F7374F" fill="#F7374F" />
              <span>50% OFF your first order</span>
            </div>
          </div>
        </div>

        {/* Right Side Form Section */}
        <div className="login-form-section">
          {/* Convex Neumorphic Form Card */}
          <div className="login-form-container">
            {/* 1. ZingBite Logo Branding */}
            <div className="login-brand-header">
              <Flame size={24} className="login-brand-icon" fill="currentColor" />
              <span className="login-brand-name">ZingBite</span>
            </div>

            {/* 2. Login Title & Subtitle */}
            <h2 className="login-title">Login</h2>
            <p className="login-subtitle">
              or <Link to="/register">create an account</Link>
            </p>

            {/* 3. Error Banner */}
            {error && (
              <div className="login-error-banner" role="alert">
                <AlertTriangle size={17} />
                <span>{error}</span>
              </div>
            )}

            {/* 4. Login Form */}
            <form onSubmit={handleSubmit} noValidate>
              {/* Email Field */}
              <div className="login-field-group">
                <label htmlFor="login-email" className="login-label">
                  Email address
                </label>
                <div className="login-input-wrapper">
                  <Mail size={18} className="login-input-icon" />
                  <input
                    id="login-email"
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    className="login-input"
                  />
                </div>
              </div>

              {/* Password Field */}
              <div className="login-field-group">
                <label htmlFor="login-password" className="login-label">
                  Password
                </label>
                <div className="login-input-wrapper">
                  <Lock size={18} className="login-input-icon" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter your password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className="login-input"
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowPassword(prev => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* 5. Primary LOGIN Button */}
              <button type="submit" className="login-submit-btn" disabled={loading}>
                {loading ? (
                  <>
                    <Loader size={18} className="spin-icon" />
                    <span>Logging in...</span>
                  </>
                ) : (
                  'LOGIN'
                )}
              </button>
            </form>

            {/* 6. Muted Divider */}
            <div className="login-divider">or continue with</div>

            {/* 7. Social Login Buttons */}
            <div className="login-social-grid">
              <button
                type="button"
                className="social-btn"
                onClick={() => showAlert("Google sign-in coming soon!", "info")}
              >
                <svg width="18" height="18" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                <span>Google</span>
              </button>
              <button
                type="button"
                className="social-btn"
                onClick={() => showAlert("GitHub sign-in coming soon!", "info")}
              >
                <svg width="18" height="18" viewBox="0 0 24 24">
                  <path fill="currentColor" d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.2 11.39.6.11.82-.26.82-.58 0-.29-.01-1.24-.02-2.24-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.17 0 0 1.01-.32 3.3 1.23.96-.27 1.98-.4 3-.4s2.04.13 3 .4c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.87.12 3.17.77.84 1.24 1.91 1.24 3.22 0 4.61-2.8 5.63-5.48 5.93.43.37.82 1.1.82 2.22 0 1.6-.01 2.89-.01 3.28 0 .32.22.7.83.58C20.56 21.8 24 17.3 24 12 24 5.37 18.63 0 12 0z"/>
                </svg>
                <span>GitHub</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Login;
