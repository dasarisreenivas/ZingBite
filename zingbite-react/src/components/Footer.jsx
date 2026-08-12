import React from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  FaArrowRight,
  FaGlobe,
  FaInstagram,
  FaLinkedinIn,
  FaWhatsapp,
} from 'react-icons/fa6';
import { Flame } from 'lucide-react';

const footerColumns = [
  {
    title: 'Explore',
    links: [
      { label: 'Restaurants', to: '/restaurants' },
      { label: 'Browse menu', to: '/menu' },
      { label: 'Track an order', to: '/track-order' },
      { label: 'Your wishlist', to: '/wishlist' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About us', to: '/about-us' },
      { label: 'Careers', to: '/careers' },
      { label: 'Our team', to: '/team' },
      { label: 'Blog', to: '/blog' },
    ],
  },
  {
    title: 'Partner',
    links: [
      { label: 'Partner with us', to: '/partner-with-us' },
      { label: 'Ride with us', to: '/ride-with-us' },
      { label: 'Help & FAQ', to: '/help-faq' },
      { label: 'Contact us', to: '/contact-us' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Terms & conditions', to: '/terms' },
      { label: 'Privacy policy', to: '/privacy' },
      { label: 'Cookie policy', to: '/cookies' },
      { label: 'Refund policy', to: '/refunds' },
    ],
  },
];

const socialLinks = [
  { label: 'ZingBite website', href: 'https://zingbite.com', icon: FaGlobe },
  { label: 'WhatsApp', href: 'https://wa.me/918044556677', icon: FaWhatsapp },
  { label: 'Instagram', href: 'https://instagram.com/zingbite', icon: FaInstagram },
  { label: 'LinkedIn', href: 'https://linkedin.com/company/zingbite', icon: FaLinkedinIn },
];

const footerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      delayChildren: 0.06,
      staggerChildren: 0.09,
    },
  },
};

const riseItem = {
  hidden: { opacity: 0, y: 22, filter: 'blur(9px)' },
  visible: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: 0.62, ease: [0.16, 1, 0.3, 1] },
  },
};

const brandItem = {
  hidden: {
    opacity: 0,
    y: 48,
    filter: 'blur(14px)',
  },
  visible: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: 0.86, ease: [0.16, 1, 0.3, 1] },
  },
};

const Footer = ({ onSubscribe }) => {
  const reduceMotion = useReducedMotion();

  const handleSubmit = (event) => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email') || '').trim();
    onSubscribe?.(email);
  };

  const pressMotion = reduceMotion ? undefined : { scale: 0.96 };

  return (
    <>
      <style>{`
        .zb-footer {
          position: relative;
          isolation: isolate;
          overflow: hidden;
          margin-top: auto;
          padding: 64px 0 28px;
          background:
            radial-gradient(circle at 12% 0%, rgba(247, 55, 79, 0.2), transparent 31%),
            radial-gradient(circle at 88% 100%, rgba(247, 55, 79, 0.08), transparent 28%),
            #242122;
          color: #fbfaf8;
        }

        .zb-footer::before {
          content: '';
          position: absolute;
          inset: 0 0 auto;
          height: 1px;
          background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.32), transparent);
        }

        .zb-footer::after {
          content: '';
          position: absolute;
          z-index: -1;
          top: -190px;
          left: 50%;
          width: min(720px, 82vw);
          aspect-ratio: 1;
          transform: translateX(-50%);
          border: 1px solid rgba(247, 55, 79, 0.12);
          border-radius: 50%;
        }

        .zb-footer-shell {
          width: min(92%, 1440px);
          min-height: 500px;
          margin: 0 auto;
        }

        .zb-footer-top {
          display: grid;
          grid-template-columns: minmax(280px, 390px) minmax(0, 1fr);
          gap: clamp(48px, 7vw, 110px);
        }

        .zb-footer-newsletter {
          max-width: 390px;
        }

        .zb-footer-newsletter h2 {
          max-width: 19ch;
          margin: 0;
          font-family: 'Outfit', sans-serif;
          font-size: clamp(1.25rem, 2vw, 1.65rem);
          font-weight: 600;
          letter-spacing: -0.02em;
          line-height: 1.12;
          text-wrap: balance;
        }

        .zb-footer-newsletter p {
          max-width: 36ch;
          margin: 14px 0 0;
          color: #c9c0bd;
          font-size: 0.9rem;
          line-height: 1.6;
        }

        .zb-footer-form {
          margin-top: 24px;
        }

        .zb-footer .zb-footer-input {
          width: 100%;
          height: 52px;
          border: 1px solid rgba(255, 255, 255, 0.08) !important;
          border-radius: 10px;
          outline: 2px solid transparent;
          outline-offset: 2px;
          background: #ded8d3 !important;
          padding: 0 18px;
          color: #211e1f !important;
          caret-color: var(--brand-red);
          font: inherit;
          font-size: 0.9rem;
          transition: background-color 180ms ease, border-color 180ms ease, outline-color 180ms ease;
        }

        .zb-footer .zb-footer-input::placeholder {
          color: #655f5d;
        }

        .zb-footer .zb-footer-input:hover {
          background: #ebe7e3 !important;
        }

        .zb-footer .zb-footer-input:focus-visible {
          border-color: rgba(247, 55, 79, 0.7) !important;
          outline-color: rgba(247, 55, 79, 0.32);
          background: #fff !important;
        }

        .zb-footer-submit {
          display: inline-flex;
          min-height: 42px;
          align-items: center;
          gap: 10px;
          margin-top: 16px;
          border: 0;
          border-radius: 999px;
          outline: 2px solid transparent;
          outline-offset: 3px;
          background: #f4f0ec;
          padding: 0 18px;
          color: #242122;
          box-shadow: inset 0 2px 1px rgba(255, 255, 255, 0.9), 0 8px 24px rgba(0, 0, 0, 0.18);
          cursor: pointer;
          font: inherit;
          font-size: 0.9rem;
          font-weight: 700;
          transition: background-color 180ms ease, color 180ms ease, box-shadow 220ms ease;
        }

        .zb-footer-submit svg {
          transition: transform 220ms var(--ease-premium);
        }

        .zb-footer-submit:hover {
          background: #fff;
          color: var(--brand-red);
          box-shadow: inset 0 2px 1px #fff, 0 12px 30px rgba(0, 0, 0, 0.24);
        }

        .zb-footer-submit:hover svg {
          transform: translateX(3px);
        }

        .zb-footer-submit:focus-visible,
        .zb-footer-link:focus-visible,
        .zb-footer-social:focus-visible {
          outline-color: #ff6a7d;
        }

        .zb-footer-nav {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 36px;
        }

        .zb-footer-column h3 {
          margin: 0 0 22px;
          color: #fff;
          font-size: 0.8rem;
          font-weight: 700;
          letter-spacing: 0.12em;
          line-height: 1;
          text-transform: uppercase;
        }

        .zb-footer-column ul {
          display: grid;
          gap: 13px;
          margin: 0;
          padding: 0;
          list-style: none;
        }

        .zb-footer-link {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          border-radius: 4px;
          outline: 2px solid transparent;
          outline-offset: 3px;
          color: #d5ceca;
          font-size: 0.88rem;
          font-weight: 400;
          line-height: 1.35;
          text-decoration-color: transparent;
          text-decoration-thickness: 1px;
          text-underline-offset: 4px;
          transition: color 180ms ease, text-decoration-color 180ms ease, transform 220ms var(--ease-premium);
        }

        .zb-footer-link svg {
          flex: 0 0 auto;
          opacity: 0;
          transform: translateX(-5px);
          color: #ff6a7d;
          transition: opacity 180ms ease, transform 220ms var(--ease-premium);
        }

        .zb-footer-link:hover {
          transform: translateX(3px);
          color: #fff;
          text-decoration-color: rgba(255, 255, 255, 0.34);
        }

        .zb-footer-link:hover svg {
          opacity: 1;
          transform: translateX(0);
        }

        .zb-footer-brand {
          --zb-wordmark-size: clamp(5.6rem, 17vw, 14.5rem);
          display: flex;
          align-items: flex-end;
          justify-content: center;
          gap: clamp(10px, 1.5vw, 22px);
          width: 100%;
          margin: clamp(34px, 4.5vw, 64px) auto 0;
          user-select: none;
        }

        .zb-footer-logo-wrap {
          position: relative;
          flex: 0 0 auto;
          width: calc(var(--zb-wordmark-size) * 0.78);
          height: calc(var(--zb-wordmark-size) * 0.78);
          margin-bottom: calc(var(--zb-wordmark-size) * 0.12);
        }

        .zb-footer-brand-mark {
          width: 100%;
          height: 100%;
          color: var(--brand-red);
        }

        .zb-footer-brand-mark-shimmer {
          position: absolute;
          inset: 0;
          color: #fff;
          filter: drop-shadow(0 0 8px rgba(255, 255, 255, 0.8));
          animation: zbFooterOutlineSweep 7.5s ease-in-out infinite;
        }

        .zb-footer-wordmark {
          display: inline-flex;
          isolation: isolate;
          align-items: baseline;
          overflow: visible;
          padding-bottom: 0.14em;
          font-family: 'Outfit', sans-serif;
          font-size: var(--zb-wordmark-size);
          font-weight: 700;
          letter-spacing: -0.04em;
          line-height: 0.9;
          white-space: nowrap;
        }

        .zb-footer-wordmark-zing {
          --zb-shimmer-color: var(--brand-red);
          position: relative;
          z-index: 2;
          color: #fff;
          -webkit-text-stroke: 0.006em rgba(255, 255, 255, 0.24);
        }

        .zb-footer-wordmark-bite {
          --zb-shimmer-color: #fff;
          position: relative;
          z-index: 1;
          margin-left: -0.035em;
          color: var(--brand-red);
          -webkit-text-stroke: 0.006em rgba(255, 255, 255, 0.16);
        }

        .zb-footer-wordmark-zing::after,
        .zb-footer-wordmark-bite::after {
          content: attr(data-text);
          position: absolute;
          inset: 0;
          color: transparent;
          -webkit-text-fill-color: transparent;
          -webkit-text-stroke: 0.012em var(--zb-shimmer-color);
          filter: drop-shadow(0 0 8px var(--zb-shimmer-color));
          pointer-events: none;
          animation: zbFooterOutlineSweep 7.5s ease-in-out infinite;
        }

        .zb-footer-wordmark-zing::after {
          animation-delay: 0.45s;
        }

        .zb-footer-wordmark-bite::after {
          animation-delay: 0.9s;
        }

        .zb-footer-brand-mark-shimmer,
        .zb-footer-wordmark-zing::after,
        .zb-footer-wordmark-bite::after {
          -webkit-mask-image: linear-gradient(90deg, transparent, #000 42%, #000 58%, transparent);
          mask-image: linear-gradient(90deg, transparent, #000 42%, #000 58%, transparent);
          -webkit-mask-repeat: no-repeat;
          mask-repeat: no-repeat;
          -webkit-mask-size: 40% 100%;
          mask-size: 40% 100%;
        }

        @keyframes zbFooterOutlineSweep {
          0%, 62% {
            opacity: 0;
            -webkit-mask-position: -70% 0;
            mask-position: -70% 0;
          }
          64% {
            opacity: 1;
            -webkit-mask-position: -70% 0;
            mask-position: -70% 0;
          }
          82% {
            opacity: 1;
            -webkit-mask-position: 170% 0;
            mask-position: 170% 0;
          }
          84%, 100% {
            opacity: 0;
            -webkit-mask-position: 170% 0;
            mask-position: 170% 0;
          }
        }

        .zb-footer-bottom {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 24px;
          margin-top: clamp(46px, 6vw, 78px);
          padding-top: 22px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
        }

        .zb-footer-bottom p {
          margin: 0;
          color: #bdb4b0;
          font-size: 0.82rem;
          line-height: 1.5;
        }

        .zb-footer-socials {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .zb-footer-social {
          display: inline-flex;
          width: 40px;
          height: 40px;
          align-items: center;
          justify-content: center;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 50%;
          outline: 2px solid transparent;
          outline-offset: 3px;
          background: rgba(255, 255, 255, 0.06);
          color: #ddd6d2;
          transition: background-color 180ms ease, border-color 180ms ease, color 180ms ease, box-shadow 220ms ease;
        }

        .zb-footer-social:hover {
          border-color: rgba(247, 55, 79, 0.72);
          background: var(--brand-red);
          color: #fff;
          box-shadow: 0 10px 24px rgba(247, 55, 79, 0.22);
        }

        .zb-footer ::selection {
          background: rgba(247, 55, 79, 0.78);
          color: #fff;
        }

        @media (max-width: 1040px) {
          .zb-footer-top {
            grid-template-columns: 1fr;
          }

          .zb-footer-newsletter {
            max-width: 520px;
          }
        }

        @media (max-width: 720px) {
          .zb-footer {
            padding-top: 48px;
          }

          .zb-footer-shell {
            width: min(90%, 1440px);
          }

          .zb-footer-nav {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 38px 24px;
          }

          .zb-footer-brand {
            --zb-wordmark-size: clamp(4.4rem, 20vw, 8.6rem);
            justify-content: flex-start;
          }

          .zb-footer-bottom {
            align-items: flex-start;
            flex-direction: column;
          }
        }

        @media (max-width: 430px) {
          .zb-footer-nav {
            grid-template-columns: 1fr 1fr;
            gap: 34px 18px;
          }

          .zb-footer-brand {
            --zb-wordmark-size: clamp(3.75rem, 19vw, 5rem);
            gap: 8px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .zb-footer *,
          .zb-footer *::before,
          .zb-footer *::after {
            scroll-behavior: auto !important;
            transition-duration: 0.01ms !important;
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
          }
        }
      `}</style>

      <motion.footer
        className="zb-footer"
        variants={footerContainer}
        initial={reduceMotion ? false : 'hidden'}
        whileInView="visible"
        viewport={{ once: true, amount: 0.18 }}
      >
        <div className="zb-footer-shell">
          <div className="zb-footer-top">
            <motion.section className="zb-footer-newsletter" variants={riseItem} aria-labelledby="footer-newsletter-title">
              <h2 id="footer-newsletter-title">Good food travels fast. So do the best updates.</h2>
              <p>Get fresh restaurant drops, local favorites, and offers worth opening.</p>
              <form className="zb-footer-form" onSubmit={handleSubmit}>
                <label className="sr-only" htmlFor="footer-email">Email address</label>
                <input
                  className="zb-footer-input"
                  id="footer-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Enter your email"
                  required
                />
                <motion.button className="zb-footer-submit" type="submit" whileTap={pressMotion}>
                  <span>Subscribe</span>
                  <FaArrowRight aria-hidden="true" />
                </motion.button>
              </form>
            </motion.section>

            <motion.nav className="zb-footer-nav" variants={footerContainer} aria-label="Footer navigation">
              {footerColumns.map((column) => (
                <motion.div className="zb-footer-column" key={column.title} variants={riseItem}>
                  <h3>{column.title}</h3>
                  <ul>
                    {column.links.map((link) => (
                      <li key={link.label}>
                        <Link className="zb-footer-link" to={link.to}>
                          <span>{link.label}</span>
                          <FaArrowRight aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              ))}
            </motion.nav>
          </div>

          <motion.div className="zb-footer-brand" variants={brandItem} role="img" aria-label="ZingBite">
            <span className="zb-footer-logo-wrap" aria-hidden="true">
              <Flame className="zb-footer-brand-mark" strokeWidth={1.7} />
              <Flame className="zb-footer-brand-mark zb-footer-brand-mark-shimmer" strokeWidth={1.7} />
            </span>
            <span className="zb-footer-wordmark" aria-hidden="true">
              <span className="zb-footer-wordmark-zing" data-text="Zing">Zing</span>
              <span className="zb-footer-wordmark-bite" data-text="Bite">Bite</span>
            </span>
          </motion.div>

          <motion.div className="zb-footer-bottom" variants={riseItem}>
            <p>&copy; 2026 ZingBite. Fresh, fast, and made for food lovers.</p>
            <div className="zb-footer-socials" aria-label="ZingBite social links">
              {socialLinks.map((link) => {
                const Icon = link.icon;

                return (
                  <motion.a
                    className="zb-footer-social"
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={link.label}
                    whileHover={reduceMotion ? undefined : { y: -3, scale: 1.04 }}
                    whileTap={pressMotion}
                  >
                    <Icon aria-hidden="true" />
                  </motion.a>
                );
              })}
            </div>
          </motion.div>
        </div>
      </motion.footer>
    </>
  );
};

export default React.memo(Footer);
