import { useState, useContext, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import { AlertTriangle, Loader, Mail, Lock, Flame, Eye, EyeOff, ArrowRight } from 'lucide-react';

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
        /* ── Base Layout ── */
        .login-page {
          display: flex;
          min-height: calc(100vh - 72px);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, 'Outfit', sans-serif;
          overflow-x: hidden;
          background: #f4f5f8;
          color: #111827;
          transition: background-color 0.25s ease, color 0.25s ease;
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
          background: linear-gradient(135deg, rgba(255, 42, 95, 0.35) 0%, rgba(20, 20, 20, 0.78) 100%);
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
          background: radial-gradient(ellipse at 50% 75%, rgba(255, 42, 95, 0.2) 0%, transparent 65%);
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

        /* ── Form Section & Container Sizing ── */
        .login-form-section {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px 20px 28px;
          background:
            radial-gradient(circle at 80% 12%, rgba(247, 55, 79, 0.08), transparent 280px),
            linear-gradient(180deg, rgba(247, 55, 79, 0.035) 0%, #f4f5f8 42%);
          position: relative;
          transition: background 0.25s ease;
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
          background: linear-gradient(145deg, #ffffff 0%, #f0f2f6 100%);
          box-shadow:
            0 24px 55px rgba(28, 28, 28, 0.08),
            0 8px 20px rgba(28, 28, 28, 0.04),
            inset 0 2px 4px rgba(255, 255, 255, 0.95),
            inset 0 -2px 4px rgba(0, 0, 0, 0.03);
          animation: fadeInScale 0.45s ease-out both;
          transition: background 0.25s ease, box-shadow 0.25s ease;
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

        .login-logo-dome:hover {
          transform: translateY(-2px);
          box-shadow:
            0 12px 22px rgba(0, 0, 0, 0.12),
            inset 0 1px 3px rgba(255, 255, 255, 0.95);
        }

        .login-logo-icon {
          color: #ff2a5f;
          filter: drop-shadow(0 2px 8px rgba(255, 42, 95, 0.45));
        }

        .login-brand-title {
          font-size: 1.55rem;
          font-weight: 800;
          letter-spacing: -0.4px;
          color: #111827;
          transition: color 0.25s ease;
        }

        .login-brand-title .accent {
          color: #ff2a5f;
        }

        /* ── Header Title & Subtitle ── */
        .login-title-wrap {
          text-align: center;
          margin-bottom: 20px;
        }

        .login-title-wrap h1 {
          font-size: 2.05rem;
          font-weight: 800;
          color: #111827;
          margin: 0 0 4px;
          letter-spacing: -0.4px;
          transition: color 0.25s ease;
        }

        .login-title-wrap .subtitle {
          font-size: 0.88rem;
          color: #6b7280;
          margin: 0;
          font-weight: 500;
          transition: color 0.25s ease;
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
          background: rgba(255, 42, 95, 0.08);
          box-shadow: inset 1px 1px 3px rgba(255, 42, 95, 0.15);
          color: #e01e50;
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

        /* ── Inputs & Labels (Light Theme Default) ── */
        .login-input-group {
          margin-bottom: 14px;
        }

        .login-input-label {
          display: block;
          font-size: 0.83rem;
          font-weight: 500;
          color: #4b5563;
          margin-bottom: 6px;
          padding-left: 6px;
          letter-spacing: 0.1px;
          transition: color 0.25s ease;
        }

        .login-input-recessed {
          position: relative;
          width: 100%;
          height: 50px;
          border-radius: 25px !important;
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

        .login-input-recessed.focused {
          box-shadow:
            inset 4px 5px 9px rgba(0, 0, 0, 0.16),
            inset -2px -2px 5px rgba(255, 42, 95, 0.15) !important;
        }

        .login-input-icon {
          position: absolute;
          left: 16px;
          color: #6b7280;
          pointer-events: none;
          transition: color 0.25s ease, filter 0.25s ease;
          z-index: 2;
        }

        .login-input-recessed.focused .login-input-icon {
          color: #ff2a5f;
          filter: drop-shadow(0 0 6px rgba(255, 42, 95, 0.35));
        }

        .login-input-recessed input,
        .login-page .login-input-recessed input {
          width: 100% !important;
          height: 100% !important;
          padding: 0 44px 0 44px !important;
          background: transparent !important;
          border: none !important;
          outline: none !important;
          border-radius: 25px !important;
          font-size: 0.93rem !important;
          color: #111827 !important;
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
          color: #9ca3af !important;
        }

        .login-input-recessed input:-webkit-autofill,
        .login-input-recessed input:-webkit-autofill:hover,
        .login-input-recessed input:-webkit-autofill:focus,
        .login-input-recessed input:-webkit-autofill:active,
        .login-page .login-input-recessed input:-webkit-autofill,
        .login-page .login-input-recessed input:-webkit-autofill:hover,
        .login-page .login-input-recessed input:-webkit-autofill:focus,
        .login-page .login-input-recessed input:-webkit-autofill:active {
          -webkit-box-shadow: 0 0 0 1000px #ebedf2 inset !important;
          -webkit-text-fill-color: #111827 !important;
          box-shadow: 0 0 0 1000px #ebedf2 inset !important;
          color: #111827 !important;
          caret-color: #111827 !important;
          border: none !important;
          outline: none !important;
          border-radius: 25px !important;
          transition: background-color 5000s ease-in-out 0s;
        }

        .login-password-toggle {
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

        .login-password-toggle:hover {
          color: #111827;
        }

        /* ── Options Row (Remember Me + Forgot Password) ── */
        .login-options-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin: 12px 4px 18px;
          font-size: 0.83rem;
        }

        .remember-me-toggle {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #4b5563;
          cursor: pointer;
          user-select: none;
          transition: color 0.2s ease;
          font-weight: 500;
        }

        .remember-me-toggle:hover {
          color: #111827;
        }

        .remember-checkbox {
          width: 17px;
          height: 17px;
          border-radius: 6px;
          background: #ebedf2;
          box-shadow:
            inset 2px 2px 4px rgba(0, 0, 0, 0.12),
            inset -1px -1px 3px rgba(255, 255, 255, 0.9);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s ease;
          border: none;
          cursor: pointer;
          flex-shrink: 0;
        }

        .remember-checkbox.is-checked {
          background: #ff2a5f;
          box-shadow:
            0 2px 6px rgba(255, 42, 95, 0.4),
            inset 0 1px 2px rgba(255, 255, 255, 0.3);
        }

        .forgot-password-link {
          color: #ff2a5f;
          font-weight: 600;
          text-decoration: none;
          background: none;
          border: none;
          cursor: pointer;
          padding: 0;
          font-size: 0.83rem;
          font-family: inherit;
          transition: color 0.2s ease, opacity 0.2s ease;
        }

        .forgot-password-link:hover {
          opacity: 0.85;
          text-decoration: underline;
        }

        /* ── Submit Button ── */
        .login-submit-btn {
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

        .login-submit-btn:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow:
            0 14px 26px rgba(0, 0, 0, 0.25),
            inset 0 1px 2px rgba(255, 255, 255, 0.25);
        }

        .login-submit-btn:active:not(:disabled) {
          transform: translateY(0);
          box-shadow:
            inset 4px 5px 10px rgba(0, 0, 0, 0.4),
            inset -1px -1px 3px rgba(255, 255, 255, 0.1);
        }

        .login-submit-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .login-submit-text {
          color: #ffffff;
          font-size: 0.93rem;
          font-weight: 700;
          letter-spacing: 1.4px;
          text-transform: uppercase;
        }

        .login-submit-arrow {
          position: absolute;
          right: 20px;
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

        /* ── Divider & Social Buttons (Light Theme Default) ── */
        .login-divider-row {
          display: flex;
          align-items: center;
          gap: 14px;
          margin: 20px 0 16px;
          color: #8b929f;
          font-size: 0.78rem;
          font-weight: 500;
        }

        .login-divider-row::before,
        .login-divider-row::after {
          content: '';
          flex: 1;
          height: 1px;
          background: rgba(0, 0, 0, 0.08);
        }

        .login-social-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
        }

        .login-social-pill {
          height: 44px;
          border-radius: 22px;
          background: linear-gradient(145deg, #ffffff, #f0f2f6);
          box-shadow:
            0 6px 14px rgba(0, 0, 0, 0.07),
            inset 0 1px 2px rgba(255, 255, 255, 0.95);
          border: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          color: #374151;
          font-size: 0.85rem;
          font-weight: 600;
          transition: transform 0.2s ease, box-shadow 0.25s ease, color 0.2s ease, background 0.25s ease;
        }

        .login-social-pill:hover {
          transform: translateY(-2px);
          color: #111827;
          box-shadow:
            0 10px 20px rgba(0, 0, 0, 0.12),
            inset 0 1px 2px rgba(255, 255, 255, 0.95);
        }

        .login-social-pill:active {
          transform: translateY(0);
          box-shadow:
            inset 3px 3px 6px rgba(0, 0, 0, 0.15),
            inset -1px -1px 3px rgba(255, 255, 255, 0.6);
        }

        /* ========================================================= */
        /* ── DARK THEME EXPLICIT OVERRIDES ──                       */
        /* ========================================================= */
        [data-theme='dark'] .login-page,
        .dark .login-page {
          background: #0d0f13 !important;
          color: #ffffff !important;
        }

        [data-theme='dark'] .login-hero-overlay,
        .dark .login-hero-overlay {
          background: linear-gradient(135deg, rgba(255, 42, 95, 0.28) 0%, rgba(13, 15, 19, 0.92) 100%) !important;
        }

        [data-theme='dark'] .login-hero-overlay::before,
        .dark .login-hero-overlay::before {
          background: radial-gradient(ellipse at 50% 75%, rgba(255, 42, 95, 0.18) 0%, transparent 65%) !important;
        }

        [data-theme='dark'] .hero-flame,
        .dark .hero-flame {
          background: rgba(18, 20, 26, 0.75) !important;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45), inset 0 1px 4px rgba(255, 255, 255, 0.12) !important;
        }

        [data-theme='dark'] .login-form-section,
        .dark .login-form-section {
          background: #0d0f13 !important;
        }

        [data-theme='dark'] .login-form-container,
        .dark .login-form-container {
          background: radial-gradient(ellipse at 50% 16%, #1f232b 0%, #171a20 48%, #13151a 80%, #0f1115 100%) !important;
          box-shadow:
            0 28px 65px rgba(0, 0, 0, 0.7),
            0 10px 25px rgba(0, 0, 0, 0.45),
            inset 0 1.5px 10px rgba(255, 255, 255, 0.06),
            inset 0 -12px 22px rgba(0, 0, 0, 0.5) !important;
        }

        [data-theme='dark'] .login-logo-dome,
        .dark .login-logo-dome {
          background: linear-gradient(145deg, #1e222a, #13161c) !important;
          box-shadow:
            0 8px 20px rgba(0, 0, 0, 0.6),
            inset 0 1px 2px rgba(255, 255, 255, 0.1),
            inset 0 -2px 4px rgba(0, 0, 0, 0.5) !important;
        }

        [data-theme='dark'] .login-logo-dome:hover,
        .dark .login-logo-dome:hover {
          box-shadow:
            0 12px 24px rgba(0, 0, 0, 0.68),
            inset 0 1px 3px rgba(255, 255, 255, 0.14) !important;
        }

        [data-theme='dark'] .login-brand-title,
        .dark .login-brand-title {
          color: #ffffff !important;
        }

        [data-theme='dark'] .login-title-wrap h1,
        .dark .login-title-wrap h1 {
          color: #ffffff !important;
        }

        [data-theme='dark'] .login-title-wrap .subtitle,
        .dark .login-title-wrap .subtitle {
          color: #717680 !important;
        }

        [data-theme='dark'] .login-error,
        .dark .login-error {
          background: #181114 !important;
          box-shadow:
            inset 3px 4px 8px rgba(0, 0, 0, 0.55),
            inset -2px -2px 5px rgba(255, 42, 95, 0.15) !important;
          color: #ff2a5f !important;
        }

        [data-theme='dark'] .login-input-label,
        .dark .login-input-label {
          color: #8b929f !important;
        }

        [data-theme='dark'] .login-input-recessed,
        .dark .login-input-recessed {
          background: #0f1115 !important;
          box-shadow:
            inset 4px 5px 10px rgba(0, 0, 0, 0.75),
            inset -2px -2px 6px rgba(255, 255, 255, 0.03) !important;
        }

        [data-theme='dark'] .login-input-recessed.focused,
        .dark .login-input-recessed.focused {
          box-shadow:
            inset 5px 6px 12px rgba(0, 0, 0, 0.85),
            inset -2px -2px 6px rgba(255, 42, 95, 0.08) !important;
        }

        [data-theme='dark'] .login-input-icon,
        .dark .login-input-icon {
          color: #5a6270 !important;
        }

        [data-theme='dark'] .login-input-recessed.focused .login-input-icon,
        .dark .login-input-recessed.focused .login-input-icon {
          color: #ff2a5f !important;
        }

        [data-theme='dark'] .login-input-recessed input,
        .dark .login-input-recessed input,
        [data-theme='dark'] .login-page .login-input-recessed input,
        .dark .login-page .login-input-recessed input {
          color: #ffffff !important;
        }

        [data-theme='dark'] .login-input-recessed input::placeholder,
        .dark .login-input-recessed input::placeholder {
          color: #4f5765 !important;
        }

        [data-theme='dark'] .login-input-recessed input:-webkit-autofill,
        [data-theme='dark'] .login-input-recessed input:-webkit-autofill:hover,
        [data-theme='dark'] .login-input-recessed input:-webkit-autofill:focus,
        [data-theme='dark'] .login-input-recessed input:-webkit-autofill:active,
        .dark .login-input-recessed input:-webkit-autofill,
        .dark .login-input-recessed input:-webkit-autofill:hover,
        .dark .login-input-recessed input:-webkit-autofill:focus,
        .dark .login-input-recessed input:-webkit-autofill:active {
          -webkit-box-shadow: 0 0 0 1000px #0f1115 inset !important;
          -webkit-text-fill-color: #ffffff !important;
          box-shadow: 0 0 0 1000px #0f1115 inset !important;
          color: #ffffff !important;
          caret-color: #ffffff !important;
        }

        [data-theme='dark'] .login-password-toggle,
        .dark .login-password-toggle {
          color: #5a6270 !important;
        }

        [data-theme='dark'] .login-password-toggle:hover,
        .dark .login-password-toggle:hover {
          color: #d1d5db !important;
        }

        /* Dark Mode Options Row */
        [data-theme='dark'] .remember-me-toggle,
        .dark .remember-me-toggle {
          color: #8b929f !important;
        }

        [data-theme='dark'] .remember-me-toggle:hover,
        .dark .remember-me-toggle:hover {
          color: #d1d5db !important;
        }

        [data-theme='dark'] .remember-checkbox,
        .dark .remember-checkbox {
          background: #0f1115 !important;
          box-shadow:
            inset 2px 2px 5px rgba(0, 0, 0, 0.75),
            inset -1px -1px 3px rgba(255, 255, 255, 0.03) !important;
        }

        [data-theme='dark'] .remember-checkbox.is-checked,
        .dark .remember-checkbox.is-checked {
          background: #ff2a5f !important;
          box-shadow:
            0 2px 8px rgba(255, 42, 95, 0.45),
            inset 0 1px 3px rgba(255, 255, 255, 0.25) !important;
        }

        [data-theme='dark'] .forgot-password-link,
        .dark .forgot-password-link {
          color: #ff2a5f !important;
        }

        [data-theme='dark'] .login-submit-btn,
        .dark .login-submit-btn {
          background: linear-gradient(180deg, #1e2229 0%, #15181e 100%) !important;
          box-shadow:
            0 10px 22px rgba(0, 0, 0, 0.5),
            inset 0 1px 2px rgba(255, 255, 255, 0.09),
            inset 0 -2px 4px rgba(0, 0, 0, 0.4) !important;
        }

        [data-theme='dark'] .login-submit-btn:hover:not(:disabled),
        .dark .login-submit-btn:hover:not(:disabled) {
          box-shadow:
            0 14px 28px rgba(0, 0, 0, 0.6),
            inset 0 1px 2px rgba(255, 255, 255, 0.12),
            inset 0 -2px 4px rgba(0, 0, 0, 0.4) !important;
        }

        [data-theme='dark'] .login-submit-btn:active:not(:disabled),
        .dark .login-submit-btn:active:not(:disabled) {
          box-shadow:
            inset 4px 5px 10px rgba(0, 0, 0, 0.75),
            inset -1px -1px 3px rgba(255, 255, 255, 0.04) !important;
        }

        [data-theme='dark'] .login-divider-row,
        .dark .login-divider-row {
          color: #5a6270 !important;
        }

        [data-theme='dark'] .login-divider-row::before,
        [data-theme='dark'] .login-divider-row::after,
        .dark .login-divider-row::before,
        .dark .login-divider-row::after {
          background: rgba(255, 255, 255, 0.06) !important;
        }

        [data-theme='dark'] .login-social-pill,
        .dark .login-social-pill {
          background: linear-gradient(180deg, #1c2026 0%, #14171c 100%) !important;
          box-shadow:
            0 8px 18px rgba(0, 0, 0, 0.45),
            inset 0 1px 2px rgba(255, 255, 255, 0.08),
            inset 0 -2px 4px rgba(0, 0, 0, 0.35) !important;
          color: #d1d5db !important;
        }

        [data-theme='dark'] .login-social-pill:hover,
        .dark .login-social-pill:hover {
          color: #ffffff !important;
          box-shadow:
            0 12px 24px rgba(0, 0, 0, 0.55),
            inset 0 1px 2px rgba(255, 255, 255, 0.1) !important;
        }

        [data-theme='dark'] .login-social-pill:active,
        .dark .login-social-pill:active {
          box-shadow:
            inset 4px 4px 8px rgba(0, 0, 0, 0.65),
            inset -1px -1px 3px rgba(255, 255, 255, 0.04) !important;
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

                {/* Remember Me & Forgot Password */}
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
                        <svg width="10" height="8" viewBox="0 0 11 9" fill="none">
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
