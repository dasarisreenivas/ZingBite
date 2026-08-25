import { useState, useContext, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import { AlertTriangle, Loader, User, Lock, Flame, Eye, EyeOff } from 'lucide-react';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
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
        /* ── Skeuomorphic Neumorphic Card Design Tokens ── */
        .login-page {
          --login-bg: #0e1014;
          --login-card-bg: radial-gradient(
            ellipse 120% 100% at 30% 15%,
            #23272f 0%,
            #1a1d24 35%,
            #13151a 70%,
            #0e1014 100%
          );
          --login-card-shadow:
            28px 34px 68px rgba(0, 0, 0, 0.85),
            -16px -18px 40px rgba(255, 255, 255, 0.025),
            inset 0 1px 1.5px rgba(255, 255, 255, 0.08),
            inset 0 -2px 4px rgba(0, 0, 0, 0.6);
          --login-card-blur: radial-gradient(
            ellipse at center,
            rgba(20, 23, 29, 0.6) 0%,
            rgba(20, 23, 29, 0.2) 45%,
            transparent 75%
          );
          --login-card-border: rgba(255, 255, 255, 0.05);
          --login-text: #ffffff;
          --login-text-secondary: #808893;
          --login-placeholder: #5a626f;
          --login-input-bg: linear-gradient(180deg, #0b0d10 0%, #121419 100%);
          --login-input-border: rgba(0, 0, 0, 0.8);
          --login-input-shadow:
            inset 0 3px 6px rgba(0, 0, 0, 0.8),
            inset 3px 0 6px rgba(0, 0, 0, 0.4),
            inset 0 -1px 1px rgba(255, 255, 255, 0.04),
            0 1px 0 rgba(255, 255, 255, 0.025);
          --login-input-focus-shadow:
            0 0 0 3px rgba(255, 87, 34, 0.16),
            inset 0 3px 6px rgba(0, 0, 0, 0.8),
            inset 0 -1px 1px rgba(255, 255, 255, 0.06);
          --login-input-color: #ffffff;
          --login-accent: #ff5722;
          --login-btn-bg: linear-gradient(145deg, #1f232b 0%, #13151a 100%);
          --login-btn-shadow:
            0 10px 24px rgba(0, 0, 0, 0.7),
            0 2px 4px rgba(0, 0, 0, 0.5),
            inset 0 1.5px 1px rgba(255, 255, 255, 0.12),
            inset 0 -2px 2px rgba(0, 0, 0, 0.5);
          --login-btn-shadow-hover:
            0 14px 30px rgba(0, 0, 0, 0.8),
            0 3px 6px rgba(0, 0, 0, 0.6),
            inset 0 1.5px 1px rgba(255, 255, 255, 0.18),
            inset 0 -2px 2px rgba(0, 0, 0, 0.5);
          --login-btn-shadow-active:
            0 3px 8px rgba(0, 0, 0, 0.5),
            inset 0 2px 4px rgba(0, 0, 0, 0.6);
          --login-social-bg: linear-gradient(145deg, #1d2128 0%, #121419 100%);
          --login-social-border: 1px solid rgba(255, 255, 255, 0.05);
          --login-social-shadow:
            0 6px 14px rgba(0, 0, 0, 0.55),
            inset 0 1.2px 1px rgba(255, 255, 255, 0.1),
            inset 0 -1.5px 1px rgba(0, 0, 0, 0.4);
          --login-social-shadow-hover:
            0 10px 20px rgba(0, 0, 0, 0.7),
            inset 0 1.5px 1px rgba(255, 255, 255, 0.15);
          --login-divider-line: linear-gradient(90deg, transparent, #22262e, transparent);
          --login-divider-text: #5a626f;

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
            box-shadow 250ms ease;
        }

        [data-theme='light'] .login-page {
          --login-bg: #e7e5e1;
          --login-card-bg: radial-gradient(
            ellipse 105% 92% at 28% 18%,
            #f6f4f1 0%,
            #efede9 24%,
            #e8e6e2 52%,
            #e2e0dc 78%,
            #dcdad6 100%
          );
          --login-card-shadow:
            22px 26px 50px rgba(163, 158, 151, 0.4),
            -16px -18px 38px rgba(255, 255, 255, 0.95),
            inset 0 1.5px 1px rgba(255, 255, 255, 0.9),
            inset 14px 14px 26px rgba(255, 255, 255, 0.35),
            inset -14px -16px 28px rgba(163, 158, 151, 0.18),
            inset 0 -2px 3px rgba(163, 158, 151, 0.25);
          --login-card-blur: radial-gradient(
            ellipse at center,
            rgba(231, 229, 225, 0.7) 0%,
            rgba(231, 229, 225, 0.35) 45%,
            rgba(231, 229, 225, 0) 75%
          );
          --login-card-border: rgba(255, 255, 255, 0.6);
          --login-text: #242629;
          --login-text-secondary: #6e7075;
          --login-placeholder: #8e9095;
          --login-input-bg: linear-gradient(180deg, #dddbd7 0%, #e5e3df 100%);
          --login-input-border: rgba(163, 158, 151, 0.3);
          --login-input-shadow:
            inset 0 2.5px 5px rgba(163, 158, 151, 0.35),
            inset 2.5px 0 5px rgba(163, 158, 151, 0.25),
            inset 0 -1px 1px rgba(255, 255, 255, 0.85),
            0 1px 0 rgba(255, 255, 255, 0.9);
          --login-input-focus-shadow:
            0 0 0 3px rgba(255, 87, 34, 0.15),
            inset 0 2.5px 5px rgba(163, 158, 151, 0.35);
          --login-input-color: #242629;
          --login-accent: #ff5722;
          --login-btn-bg: linear-gradient(145deg, #f7f6f3 0%, #e0deda 100%);
          --login-btn-shadow:
            0 8px 20px rgba(163, 158, 151, 0.35),
            0 2px 4px rgba(163, 158, 151, 0.25),
            inset 0 1.5px 1px rgba(255, 255, 255, 0.95),
            inset 0 -1.5px 1px rgba(163, 158, 151, 0.25);
          --login-btn-shadow-hover:
            0 12px 26px rgba(163, 158, 151, 0.45),
            inset 0 1.5px 1px rgba(255, 255, 255, 1);
          --login-btn-shadow-active:
            0 2px 4px rgba(163, 158, 151, 0.25),
            inset 0 2px 4px rgba(163, 158, 151, 0.3);
          --login-social-bg: linear-gradient(145deg, #f7f6f3 0%, #e4e2de 100%);
          --login-social-border: 1px solid rgba(255, 255, 255, 0.8);
          --login-social-shadow:
            0 5px 12px rgba(163, 158, 151, 0.32),
            inset 0 1.2px 1px rgba(255, 255, 255, 0.95);
          --login-social-shadow-hover:
            0 8px 16px rgba(163, 158, 151, 0.4);
          --login-divider-line: linear-gradient(90deg, transparent, #d3d1cd, transparent);
          --login-divider-text: #86888d;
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
          padding: 40px;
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
          font-size: 2.8rem;
          font-weight: 800;
          color: #ffffff;
          margin-bottom: 10px;
          line-height: 1.1;
          position: relative;
          letter-spacing: -0.5px;
          text-shadow: 0 4px 18px rgba(0, 0, 0, 0.45);
        }

        .login-hero-overlay p {
          color: rgba(255, 255, 255, 0.9);
          font-size: 1.05rem;
          max-width: 380px;
          position: relative;
          line-height: 1.45;
          text-shadow: 0 2px 10px rgba(0, 0, 0, 0.4);
        }

        .hero-flame-badge {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          margin-top: 20px;
          padding: 8px 18px;
          border-radius: 30px;
          background: rgba(255, 255, 255, 0.12);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #ffffff;
          font-size: 0.84rem;
          font-weight: 650;
          position: relative;
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          box-shadow: 0 8px 20px rgba(0, 0, 0, 0.25);
        }

        /* ── Right Form Section ── */
        .login-form-section {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 32px 20px;
          position: relative;
          box-sizing: border-box;
        }

        @media (max-width: 960px) {
          .login-page {
            flex-direction: column;
          }
          .login-form-section {
            padding: 24px 16px;
            width: 100%;
          }
        }

        /* ── Exact Reference Skeuomorphic Neumorphic Card ── */
        .login-form-container {
          position: relative;
          width: min(390px, calc(100vw - 32px));
          padding: 36px 32px 30px;
          border-radius: 36px;
          background: var(--login-card-bg);
          box-shadow: var(--login-card-shadow);
          border: 1px solid var(--login-card-border);
          animation: neumorphicCardEnter 500ms cubic-bezier(0.22, 1, 0.36, 1) both;
          z-index: 1;
          box-sizing: border-box;
          text-align: center;
          transition:
            background 250ms ease,
            box-shadow 250ms ease,
            border-color 250ms ease;
        }

        /* Ambient Outer Blur (seamlessly merges with page background) */
        .login-form-container::before {
          content: "";
          position: absolute;
          inset: -36px;
          background: var(--login-card-blur);
          filter: blur(32px);
          z-index: -1;
          pointer-events: none;
          border-radius: 50px;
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
            padding: 28px 20px 24px;
            border-radius: 28px;
          }
        }

        /* ── Top Header with ZingBite Emblem ── */
        .login-brand-header {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin-bottom: 20px;
        }

        .login-brand-badge {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 34px;
          height: 34px;
          border-radius: 11px;
          background: linear-gradient(145deg, #22262e 0%, #121419 100%);
          border: 1px solid rgba(255, 255, 255, 0.08);
          box-shadow:
            0 4px 10px rgba(0, 0, 0, 0.4),
            inset 0 1px 1.5px rgba(255, 255, 255, 0.15),
            inset 0 -1px 1px rgba(0, 0, 0, 0.5);
        }

        .login-brand-name {
          font-family: 'Outfit', sans-serif;
          font-weight: 750;
          font-size: 1.25rem;
          letter-spacing: -0.3px;
          color: var(--login-text);
          transition: color 250ms ease;
        }

        .login-brand-icon {
          color: var(--login-accent);
          filter: drop-shadow(0 2px 6px rgba(255, 87, 34, 0.45));
        }

        /* ── Headings ── */
        .login-title {
          font-family: 'Outfit', sans-serif;
          font-size: 26px;
          font-weight: 750;
          letter-spacing: -0.5px;
          color: var(--login-text);
          margin: 0 0 6px;
          line-height: 1.15;
          transition: color 250ms ease;
          text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
        }

        [data-theme='light'] .login-title {
          text-shadow: 0 1px 0 rgba(255, 255, 255, 0.8);
        }

        .login-subtitle {
          color: var(--login-text-secondary);
          font-size: 0.85rem;
          margin-bottom: 22px;
          line-height: 1.35;
          transition: color 250ms ease;
        }

        /* ── Error Banner ── */
        .login-error-banner {
          background: rgba(226, 55, 68, 0.08);
          border: 1px solid rgba(226, 55, 68, 0.25);
          color: var(--danger, #ff4757);
          padding: 10px 14px;
          border-radius: 14px;
          margin-bottom: 16px;
          font-size: 0.84rem;
          font-weight: 500;
          animation: shakeError 0.4s ease-in-out;
          display: flex;
          align-items: center;
          gap: 8px;
          text-align: left;
          box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.05);
        }

        @keyframes shakeError {
          0%, 100% { transform: translateX(0); }
          20%, 60% { transform: translateX(-4px); }
          40%, 80% { transform: translateX(4px); }
        }

        /* ── Recessed Debossed Input Fields ── */
        .login-field-group {
          margin-bottom: 14px;
          width: 100%;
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
          height: 52px;
          border-radius: 20px;
          padding: 0 46px 0 48px;
          background: var(--login-input-bg);
          border: 1px solid var(--login-input-border);
          box-shadow: var(--login-input-shadow);
          color: var(--login-input-color);
          font-size: 14px;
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
          border-color: rgba(255, 87, 34, 0.35);
        }

        .login-field-group:focus-within .login-input-icon {
          color: var(--login-accent);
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

        /* ── Remember Me & Forgot Password Row ── */
        .login-options-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin: 4px 4px 22px 4px;
          font-size: 13px;
        }

        .remember-me-label {
          display: flex;
          align-items: center;
          gap: 9px;
          cursor: pointer;
          color: var(--login-text-secondary);
          user-select: none;
          transition: color 200ms ease;
        }

        .remember-me-label:hover {
          color: var(--login-text);
        }

        .custom-checkbox-btn {
          width: 17px;
          height: 17px;
          border-radius: 50%;
          background: linear-gradient(145deg, #101216 0%, #1a1d24 100%);
          box-shadow:
            inset 1px 1px 3px rgba(0, 0, 0, 0.8),
            inset -1px -1px 2px rgba(255, 255, 255, 0.05),
            0 1px 0 rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.06);
          cursor: pointer;
          position: relative;
          display: inline-block;
          flex-shrink: 0;
          transition: background 200ms ease, border-color 200ms ease;
        }

        [data-theme='light'] .custom-checkbox-btn {
          background: linear-gradient(145deg, #dbd9d5 0%, #eceae6 100%);
          box-shadow:
            inset 1px 1px 3px rgba(163, 158, 151, 0.4),
            inset -1px -1px 2px rgba(255, 255, 255, 0.8);
          border-color: rgba(163, 158, 151, 0.3);
        }

        .custom-checkbox-btn.checked {
          background: var(--login-accent);
          border-color: var(--login-accent);
          box-shadow:
            0 0 8px rgba(255, 87, 34, 0.4),
            inset 0 1px 1px rgba(255, 255, 255, 0.3);
        }

        .custom-checkbox-btn.checked::after {
          content: '';
          position: absolute;
          inset: 4px;
          background: #ffffff;
          border-radius: 50%;
        }

        .forgot-password-link {
          color: var(--login-accent);
          font-weight: 600;
          text-decoration: none;
          cursor: pointer;
          background: none;
          border: none;
          padding: 0;
          font-size: 13px;
          font-family: inherit;
          transition: opacity 200ms ease;
        }

        .forgot-password-link:hover {
          opacity: 0.85;
          text-decoration: underline;
        }

        /* ── Convex Raised Dark Login Button ── */
        .login-submit-btn {
          width: 100%;
          height: 52px;
          border-radius: 20px;
          background: var(--login-btn-bg);
          color: #ffffff;
          border: 1px solid rgba(255, 255, 255, 0.07);
          font-size: 15.5px;
          font-weight: 700;
          letter-spacing: 0.2px;
          font-family: inherit;
          cursor: pointer;
          box-shadow: var(--login-btn-shadow);
          text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
          transition:
            transform 160ms cubic-bezier(0.16, 1, 0.3, 1),
            box-shadow 160ms cubic-bezier(0.16, 1, 0.3, 1),
            opacity 160ms ease,
            color 200ms ease;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          position: relative;
          overflow: hidden;
        }

        [data-theme='light'] .login-submit-btn {
          color: #242629;
          border: 1px solid rgba(255, 255, 255, 0.9);
          text-shadow: 0 1px 0 rgba(255, 255, 255, 0.8);
        }

        .login-submit-btn:hover:not(:disabled) {
          transform: translateY(-1.5px);
          box-shadow: var(--login-btn-shadow-hover);
        }

        .login-submit-btn:active:not(:disabled) {
          transform: translateY(1.5px);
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

        /* ── Debossed Divider ── */
        .login-divider {
          display: flex;
          align-items: center;
          gap: 12px;
          margin: 24px 0 18px;
          color: var(--login-divider-text);
          font-size: 12px;
          font-weight: 500;
          user-select: none;
          justify-content: center;
          transition: color 250ms ease;
          text-shadow: 0 1px 1px rgba(0, 0, 0, 0.3);
        }

        [data-theme='light'] .login-divider {
          text-shadow: 0 1px 0 rgba(255, 255, 255, 0.8);
        }

        .login-divider::before,
        .login-divider::after {
          content: '';
          flex: 1;
          height: 1px;
          background: var(--login-divider-line);
        }

        /* ── Circular Neumorphic Social Buttons ── */
        .login-social-row {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 18px;
          margin-bottom: 24px;
        }

        .social-circle-btn {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          background: var(--login-social-bg);
          border: var(--login-social-border);
          box-shadow: var(--login-social-shadow);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition:
            transform 160ms cubic-bezier(0.16, 1, 0.3, 1),
            box-shadow 160ms cubic-bezier(0.16, 1, 0.3, 1);
          outline: none;
        }

        .social-circle-btn:hover {
          transform: translateY(-2px);
          box-shadow: var(--login-social-shadow-hover);
        }

        .social-circle-btn:active {
          transform: translateY(1.5px);
          box-shadow: var(--login-btn-shadow-active);
        }

        .social-circle-btn svg {
          flex-shrink: 0;
          filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3));
        }

        /* ── Footer / Sign Up Link ── */
        .login-footer-text {
          font-size: 13px;
          color: var(--login-text-secondary);
          margin: 0;
          text-align: center;
          transition: color 250ms ease;
        }

        .login-footer-text a {
          color: var(--login-accent);
          font-weight: 700;
          text-decoration: none;
          margin-left: 4px;
          transition: opacity 200ms ease;
        }

        .login-footer-text a:hover {
          opacity: 0.85;
          text-decoration: underline;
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
              <Flame size={15} color="#F7374F" fill="#F7374F" />
              <span>50% OFF your first order</span>
            </div>
          </div>
        </div>

        {/* Right Side Form Section */}
        <div className="login-form-section">
          {/* Exact Reference Skeuomorphic Neumorphic Card */}
          <div className="login-form-container">
            {/* 1. ZingBite Logo Branding with Embossed Emblem */}
            <div className="login-brand-header">
              <div className="login-brand-badge">
                <Flame size={18} className="login-brand-icon" fill="currentColor" />
              </div>
              <span className="login-brand-name">ZingBite</span>
            </div>

            {/* 2. Welcome Back Title & Subtitle */}
            <h2 className="login-title">Welcome Back</h2>
            <p className="login-subtitle">Login to continue to your account</p>

            {/* 3. Error Banner */}
            {error && (
              <div className="login-error-banner" role="alert">
                <AlertTriangle size={15} />
                <span>{error}</span>
              </div>
            )}

            {/* 4. Login Form */}
            <form onSubmit={handleSubmit} noValidate>
              {/* Email / Phone Field */}
              <div className="login-field-group">
                <div className="login-input-wrapper">
                  <User size={18} className="login-input-icon" />
                  <input
                    id="login-email"
                    type="email"
                    placeholder="Email or Phone Number"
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
                <div className="login-input-wrapper">
                  <Lock size={18} className="login-input-icon" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Password"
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

              {/* 5. Remember Me & Forgot Password Row */}
              <div className="login-options-row">
                <label className="remember-me-label" onClick={() => setRememberMe(prev => !prev)}>
                  <span className={`custom-checkbox-btn ${rememberMe ? 'checked' : ''}`} />
                  <span>Remember me</span>
                </label>
                <button
                  type="button"
                  className="forgot-password-link"
                  onClick={() => showAlert("Password reset link sent to your registered email!", "info")}
                >
                  Forgot password?
                </button>
              </div>

              {/* 6. Convex Raised Dark Login Button */}
              <button type="submit" className="login-submit-btn" disabled={loading}>
                {loading ? (
                  <>
                    <Loader size={16} className="spin-icon" />
                    <span>Logging in...</span>
                  </>
                ) : (
                  'Login'
                )}
              </button>
            </form>

            {/* 7. Debossed Divider */}
            <div className="login-divider">or continue with</div>

            {/* 8. Circular Neumorphic Social Buttons (Google, Apple, Facebook) */}
            <div className="login-social-row">
              {/* Google */}
              <button
                type="button"
                className="social-circle-btn"
                onClick={() => showAlert("Google sign-in coming soon!", "info")}
                aria-label="Sign in with Google"
              >
                <svg width="20" height="20" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
              </button>

              {/* Apple */}
              <button
                type="button"
                className="social-circle-btn"
                onClick={() => showAlert("Apple sign-in coming soon!", "info")}
                aria-label="Sign in with Apple"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="#808893">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.85c.62-.75 1.04-1.8 0.92-2.85-.9.04-2 .6-2.65 1.35-.58.67-1.09 1.74-.95 2.77.99.08 2.04-.52 2.68-1.27z"/>
                </svg>
              </button>

              {/* Facebook */}
              <button
                type="button"
                className="social-circle-btn"
                onClick={() => showAlert("Facebook sign-in coming soon!", "info")}
                aria-label="Sign in with Facebook"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="#1877F2">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                </svg>
              </button>
            </div>

            {/* 9. Footer Sign Up Callout */}
            <p className="login-footer-text">
              Don't have an account?
              <Link to="/register">Sign up</Link>
            </p>
          </div>
        </div>
      </div>
    </>
  );
};

export default Login;
