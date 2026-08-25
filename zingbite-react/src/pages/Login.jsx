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
        /* ── Skeuomorphic Neumorphic Design System Tokens ── */
        .login-page {
          --login-bg: #111111;
          --login-card-bg: radial-gradient(
            ellipse 110% 95% at 28% 18%,
            #262626 0%,
            #212121 22%,
            #1c1c1c 45%,
            #181818 68%,
            #151515 84%,
            #121212 100%
          );
          --login-card-shadow:
            24px 30px 60px rgba(0, 0, 0, 0.75),
            10px 16px 28px rgba(0, 0, 0, 0.42),
            -14px -16px 36px rgba(45, 45, 45, 0.3),
            inset 0 1.5px 1px rgba(255, 255, 255, 0.12),
            inset 14px 14px 28px rgba(52, 52, 52, 0.18),
            inset -18px -18px 34px rgba(0, 0, 0, 0.48),
            inset 0 -2px 3px rgba(0, 0, 0, 0.6);
          --login-card-blur: radial-gradient(
            ellipse at center,
            rgba(28, 28, 28, 0.5) 0%,
            rgba(28, 28, 28, 0.22) 40%,
            rgba(28, 28, 28, 0) 72%
          );
          --login-card-border: rgba(255, 255, 255, 0.06);
          --login-text: #f5f5f5;
          --login-text-secondary: #9b9b9b;
          --login-placeholder: #686868;
          --login-input-bg: linear-gradient(180deg, #121315 0%, #17181b 100%);
          --login-input-border: rgba(0, 0, 0, 0.5);
          --login-input-shadow:
            inset 0 3px 6px rgba(0, 0, 0, 0.65),
            inset 3px 0 6px rgba(0, 0, 0, 0.35),
            inset 0 -1px 1px rgba(255, 255, 255, 0.05),
            0 1px 0 rgba(255, 255, 255, 0.035);
          --login-input-focus-shadow:
            0 0 0 3px rgba(247, 55, 79, 0.22),
            inset 0 3px 6px rgba(0, 0, 0, 0.65),
            inset 0 -1px 1px rgba(255, 255, 255, 0.08);
          --login-input-color: #ffffff;
          --login-social-bg: linear-gradient(180deg, #222326 0%, #161719 100%);
          --login-social-border: 1px solid rgba(255, 255, 255, 0.05);
          --login-social-shadow:
            0 6px 14px rgba(0, 0, 0, 0.45),
            0 2px 4px rgba(0, 0, 0, 0.3),
            inset 0 1.2px 1px rgba(255, 255, 255, 0.1),
            inset 0 -1.5px 1px rgba(0, 0, 0, 0.4);
          --login-social-shadow-hover:
            0 8px 18px rgba(0, 0, 0, 0.55),
            0 3px 5px rgba(0, 0, 0, 0.35),
            inset 0 1.2px 1px rgba(255, 255, 255, 0.16),
            inset 0 -1.5px 1px rgba(0, 0, 0, 0.5);
          --login-social-shadow-active:
            0 2px 4px rgba(0, 0, 0, 0.35),
            inset 0 2px 3px rgba(0, 0, 0, 0.5),
            inset 0 -1px 0 rgba(255, 255, 255, 0.04);
          --login-social-text: #e2e4e8;
          --login-divider-line: #1d1e20;
          --login-divider-highlight: rgba(255, 255, 255, 0.05);
          --login-divider-text: #6e7075;
          --login-btn-bg: linear-gradient(180deg, #ff4b66 0%, #F7374F 46%, #d8233c 100%);
          --login-btn-shadow:
            0 10px 22px rgba(247, 55, 79, 0.38),
            0 2px 5px rgba(0, 0, 0, 0.4),
            inset 0 1.5px 1px rgba(255, 255, 255, 0.45),
            inset 0 -2px 2px rgba(0, 0, 0, 0.35);
          --login-btn-shadow-hover:
            0 14px 28px rgba(247, 55, 79, 0.48),
            0 3px 6px rgba(0, 0, 0, 0.45),
            inset 0 1.5px 1px rgba(255, 255, 255, 0.55),
            inset 0 -2px 2px rgba(0, 0, 0, 0.4);
          --login-btn-shadow-active:
            0 3px 8px rgba(247, 55, 79, 0.25),
            inset 0 2.5px 4px rgba(0, 0, 0, 0.4),
            inset 0 -1px 1px rgba(255, 255, 255, 0.2);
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
          --login-text: #2c2e32;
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
            0 0 0 3px rgba(247, 55, 79, 0.16),
            inset 0 2.5px 5px rgba(163, 158, 151, 0.35),
            inset 0 -1px 1px rgba(255, 255, 255, 0.85);
          --login-input-color: #242629;
          --login-social-bg: linear-gradient(180deg, #f7f6f3 0%, #e4e2de 100%);
          --login-social-border: 1px solid rgba(255, 255, 255, 0.8);
          --login-social-shadow:
            0 5px 12px rgba(163, 158, 151, 0.32),
            0 2px 3px rgba(163, 158, 151, 0.2),
            inset 0 1.2px 1px rgba(255, 255, 255, 0.95),
            inset 0 -1.2px 1px rgba(163, 158, 151, 0.2);
          --login-social-shadow-hover:
            0 7px 15px rgba(163, 158, 151, 0.4),
            0 2.5px 5px rgba(163, 158, 151, 0.25),
            inset 0 1.2px 1px rgba(255, 255, 255, 1),
            inset 0 -1.2px 1px rgba(163, 158, 151, 0.25);
          --login-social-shadow-active:
            0 2px 3px rgba(163, 158, 151, 0.25),
            inset 0 2px 3px rgba(163, 158, 151, 0.3),
            inset 0 -1px 0 rgba(255, 255, 255, 0.5);
          --login-social-text: #3c3e42;
          --login-divider-line: #d3d1cd;
          --login-divider-highlight: rgba(255, 255, 255, 0.8);
          --login-divider-text: #86888d;
          --login-btn-bg: linear-gradient(180deg, #ff4b66 0%, #F7374F 46%, #d8233c 100%);
          --login-btn-shadow:
            0 10px 22px rgba(247, 55, 79, 0.32),
            0 2px 4px rgba(163, 158, 151, 0.3),
            inset 0 1.5px 1px rgba(255, 255, 255, 0.5),
            inset 0 -2px 2px rgba(0, 0, 0, 0.3);
          --login-btn-shadow-hover:
            0 14px 28px rgba(247, 55, 79, 0.42),
            0 3px 6px rgba(163, 158, 151, 0.35),
            inset 0 1.5px 1px rgba(255, 255, 255, 0.6),
            inset 0 -2px 2px rgba(0, 0, 0, 0.35);
          --login-btn-shadow-active:
            0 3px 8px rgba(247, 55, 79, 0.22),
            inset 0 2.5px 4px rgba(0, 0, 0, 0.4),
            inset 0 -1px 1px rgba(255, 255, 255, 0.3);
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

        /* ── Sleek Compact Skeuomorphic Neumorphic Card ── */
        .login-form-container {
          position: relative;
          width: min(390px, calc(100vw - 32px));
          padding: 28px 30px;
          border-radius: 24px;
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
          inset: -30px;
          background: var(--login-card-blur);
          filter: blur(28px);
          z-index: -1;
          pointer-events: none;
          border-radius: 40px;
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
            padding: 24px 20px;
            border-radius: 22px;
          }
        }

        /* ── Branding Header with Embossed Emblem ── */
        .login-brand-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 14px;
        }

        .login-brand-badge {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 32px;
          height: 32px;
          border-radius: 10px;
          background: linear-gradient(135deg, rgba(247, 55, 79, 0.16) 0%, rgba(247, 55, 79, 0.04) 100%);
          border: 1px solid rgba(247, 55, 79, 0.2);
          box-shadow:
            0 3px 8px rgba(0, 0, 0, 0.2),
            inset 0 1px 1px rgba(255, 255, 255, 0.15);
        }

        .login-brand-name {
          font-family: 'Outfit', sans-serif;
          font-weight: 800;
          font-size: 1.15rem;
          letter-spacing: -0.3px;
          color: var(--login-text);
          transition: color 250ms ease;
        }

        .login-brand-icon {
          color: var(--login-theme);
          filter: drop-shadow(0 2px 5px rgba(247, 55, 79, 0.4));
        }

        /* ── Headings ── */
        .login-title {
          font-family: 'Outfit', sans-serif;
          font-size: 26px;
          font-weight: 750;
          letter-spacing: -0.6px;
          color: var(--login-text);
          margin: 0 0 3px;
          line-height: 1.15;
          transition: color 250ms ease;
          text-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
        }

        [data-theme='light'] .login-title {
          text-shadow: 0 1px 0 rgba(255, 255, 255, 0.8);
        }

        .login-subtitle {
          color: var(--login-text-secondary);
          font-size: 0.88rem;
          margin-bottom: 18px;
          line-height: 1.35;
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
          padding: 10px 14px;
          border-radius: 12px;
          margin-bottom: 14px;
          font-size: 0.84rem;
          font-weight: 500;
          animation: shakeError 0.4s ease-in-out;
          display: flex;
          align-items: center;
          gap: 8px;
          box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.05);
        }

        @keyframes shakeError {
          0%, 100% { transform: translateX(0); }
          20%, 60% { transform: translateX(-4px); }
          40%, 80% { transform: translateX(4px); }
        }

        /* ── Tactile Skeuomorphic Form Fields ── */
        .login-field-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
          margin-bottom: 14px;
          text-align: left;
        }

        .login-label {
          font-size: 12px;
          font-weight: 650;
          color: var(--login-text-secondary);
          display: flex;
          align-items: center;
          justify-content: space-between;
          letter-spacing: 0.1px;
          transition: color 200ms ease;
          user-select: none;
          text-shadow: 0 1px 1px rgba(0, 0, 0, 0.3);
        }

        [data-theme='light'] .login-label {
          text-shadow: 0 1px 0 rgba(255, 255, 255, 0.8);
        }

        .login-input-wrapper {
          position: relative;
          width: 100%;
          display: flex;
          align-items: center;
        }

        .login-input-icon {
          position: absolute;
          left: 15px;
          color: var(--login-placeholder);
          pointer-events: none;
          transition: color 200ms ease;
          z-index: 1;
        }

        .login-input {
          width: 100%;
          height: 48px;
          border-radius: 13px;
          padding: 0 40px 0 42px;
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
          border-color: rgba(247, 55, 79, 0.35);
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
          right: 12px;
          background: transparent;
          border: none;
          cursor: pointer;
          color: var(--login-placeholder);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 6px;
          border-radius: 8px;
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

        /* ── Tactile Skeuomorphic LOGIN CTA Button ── */
        .login-submit-btn {
          width: 100%;
          height: 48px;
          border-radius: 13px;
          background: var(--login-btn-bg);
          color: #ffffff;
          border: 1px solid rgba(0, 0, 0, 0.25);
          font-size: 15px;
          font-weight: 800;
          letter-spacing: 0.5px;
          font-family: inherit;
          cursor: pointer;
          margin-top: 4px;
          box-shadow: var(--login-btn-shadow);
          text-shadow: 0 -1px 1px rgba(0, 0, 0, 0.45);
          transition:
            transform 160ms cubic-bezier(0.16, 1, 0.3, 1),
            box-shadow 160ms cubic-bezier(0.16, 1, 0.3, 1),
            opacity 160ms ease;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          position: relative;
          overflow: hidden;
        }

        .login-submit-btn:hover:not(:disabled) {
          transform: translateY(-1.5px);
          box-shadow: var(--login-btn-shadow-hover);
        }

        .login-submit-btn:active:not(:disabled) {
          transform: translateY(1.5px);
          box-shadow: var(--login-btn-shadow-active);
          text-shadow: 0 1px 1px rgba(0, 0, 0, 0.45);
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

        /* ── Debossed Skeuomorphic Divider ── */
        .login-divider {
          display: flex;
          align-items: center;
          gap: 12px;
          margin: 18px 0 14px;
          color: var(--login-divider-text);
          font-size: 12px;
          font-weight: 500;
          user-select: none;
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
          box-shadow: 0 1px 0 var(--login-divider-highlight);
          transition: background 250ms ease, box-shadow 250ms ease;
        }

        /* ── Tactile Raised Social Buttons ── */
        .login-social-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }

        .social-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          height: 42px;
          border-radius: 12px;
          background: var(--login-social-bg);
          border: var(--login-social-border);
          box-shadow: var(--login-social-shadow);
          cursor: pointer;
          font-weight: 650;
          font-size: 13px;
          color: var(--login-social-text);
          font-family: inherit;
          text-shadow: 0 1px 1px rgba(0, 0, 0, 0.35);
          transition:
            transform 160ms cubic-bezier(0.16, 1, 0.3, 1),
            box-shadow 160ms cubic-bezier(0.16, 1, 0.3, 1),
            color 160ms ease,
            border-color 160ms ease,
            background 250ms ease;
          outline: none;
        }

        [data-theme='light'] .social-btn {
          text-shadow: 0 1px 0 rgba(255, 255, 255, 0.9);
        }

        .social-btn:hover {
          transform: translateY(-1.5px);
          box-shadow: var(--login-social-shadow-hover);
          border-color: rgba(247, 55, 79, 0.3);
          color: var(--login-text);
        }

        .social-btn:active {
          transform: translateY(1.2px);
          box-shadow: var(--login-social-shadow-active);
        }

        .social-btn svg {
          flex-shrink: 0;
          filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.25));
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
          {/* Skeuomorphic Neumorphic Form Card */}
          <div className="login-form-container">
            {/* 1. ZingBite Logo Branding with Embossed Emblem */}
            <div className="login-brand-header">
              <div className="login-brand-badge">
                <Flame size={18} className="login-brand-icon" fill="currentColor" />
              </div>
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
                <AlertTriangle size={15} />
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
                  <Mail size={16} className="login-input-icon" />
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
                  <Lock size={16} className="login-input-icon" />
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
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* 5. Primary Tactile LOGIN Button */}
              <button type="submit" className="login-submit-btn" disabled={loading}>
                {loading ? (
                  <>
                    <Loader size={16} className="spin-icon" />
                    <span>Logging in...</span>
                  </>
                ) : (
                  'LOGIN'
                )}
              </button>
            </form>

            {/* 6. Debossed Skeuomorphic Divider */}
            <div className="login-divider">or continue with</div>

            {/* 7. Raised Tactile Social Login Buttons */}
            <div className="login-social-grid">
              <button
                type="button"
                className="social-btn"
                onClick={() => showAlert("Google sign-in coming soon!", "info")}
              >
                <svg width="16" height="16" viewBox="0 0 24 24">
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
                <svg width="16" height="16" viewBox="0 0 24 24">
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
