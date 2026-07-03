import React from 'react';
import { Link } from 'react-router-dom';
import { Globe, MessageCircle, Camera, Briefcase, Heart, ArrowUpRight, Flame } from 'lucide-react';

const Footer = () => {

  return (
    <>
      <style>{`
        .site-footer {
          background:
            radial-gradient(circle at 20% 0%, rgba(247,55,79,0.12), transparent 40%),
            radial-gradient(circle at 80% 100%, rgba(247,55,79,0.05), transparent 30%),
            linear-gradient(180deg, #09090b 0%, #000000 100%);
          color: #fff;
          padding: 64px 20px 30px;
          margin-top: auto;
          position: relative;
          overflow: hidden;
        }
        .site-footer::before {
          content: '';
          position: absolute;
          top: 0;
          left: 50%;
          width: min(320px, 48vw);
          height: 22px;
          transform: translateX(-50%);
          border-top: 1px solid rgba(247,55,79,0.42);
          border-radius: 50% 50% 0 0;
          background: radial-gradient(ellipse at top, rgba(247,55,79,0.08), transparent 62%);
        }
        .site-footer::after {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 1px;
          background: linear-gradient(90deg, transparent, rgba(247,55,79,0.3), transparent);
        }
        .footer-inner {
          max-width: 1400px;
          width: 92%;
          margin: 0 auto;
          display: grid;
          grid-template-columns: 2fr 1fr 1fr 1fr;
          gap: 40px;
          position: relative;
          z-index: 1;
        }
        .footer-brand-section h2 {
          font-family: 'Outfit', sans-serif;
          font-size: 1.8rem;
          font-weight: 800;
          margin-bottom: 12px;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .footer-brand-section h2 span {
          color: var(--brand-red);
        }
        .footer-brand-icon {
          display: inline-flex;
          animation: footerFlame 2s ease-in-out infinite;
        }
        @keyframes footerFlame {
          0%, 100% { transform: scale(1) rotate(0deg); }
          25% { transform: scale(1.1) rotate(-3deg); }
          75% { transform: scale(1.05) rotate(3deg); }
        }
        .footer-brand-section p {
          color: #777;
          font-size: 0.95rem;
          line-height: 1.7;
          max-width: 300px;
        }
        .footer-col h3 {
          font-size: 0.85rem;
          text-transform: uppercase;
          letter-spacing: 1.5px;
          color: #666;
          margin-bottom: 20px;
          font-weight: 600;
          position: relative;
          display: inline-block;
        }
        .footer-col h3::after {
          content: '';
          position: absolute;
          bottom: -4px;
          left: 0;
          width: 24px;
          height: 2px;
          background: var(--brand-red);
          border-radius: 2px;
          transition: width 0.3s var(--ease-premium);
        }
        .footer-col:hover h3::after {
          width: 40px;
        }
        .footer-link {
          display: flex;
          align-items: center;
          gap: 6px;
          color: #999;
          text-decoration: none;
          padding: 7px 0;
          font-size: 0.92rem;
          transition: all 0.3s var(--ease-premium);
          position: relative;
          width: fit-content;
        }
        .footer-link .link-arrow {
          opacity: 0;
          transform: translateX(-6px);
          transition: all 0.3s var(--ease-premium);
          color: var(--brand-red);
        }
        .footer-link:hover {
          color: #fff;
          padding-left: 4px;
        }
        .footer-link:hover .link-arrow {
          opacity: 1;
          transform: translateX(0);
        }
        .footer-link::before {
          content: '';
          position: absolute;
          bottom: 4px;
          left: 0;
          width: 0;
          height: 1px;
          background: var(--brand-red);
          transition: width 0.3s var(--ease-premium);
        }
        .footer-link:hover::before {
          width: 100%;
        }
        .footer-bottom {
          max-width: 1400px;
          width: 92%;
          margin: 40px auto 0;
          padding-top: 24px;
          border-top: 1px solid rgba(255,255,255,0.06);
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
          position: relative;
          z-index: 1;
        }
        .footer-bottom p {
          color: #555;
          font-size: 0.85rem;
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .footer-bottom p .brand-dot {
          color: var(--brand-red);
        }
        .footer-socials {
          display: flex;
          gap: 10px;
        }
        .footer-social-btn {
          width: 38px;
          height: 38px;
          border-radius: 50%;
          background: rgba(255,255,255,0.06);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.9rem;
          transition: all 0.35s var(--ease-premium);
          cursor: pointer;
          border: none;
          color: #888;
          position: relative;
          overflow: hidden;
        }
        .footer-social-btn::before {
          content: '';
          position: absolute;
          inset: 0;
          border-radius: 50%;
          background: linear-gradient(135deg, var(--brand-red), #ff6b7a);
          opacity: 0;
          transition: opacity 0.35s var(--ease-premium);
        }
        .footer-social-btn:hover {
          color: #fff;
          transform: translateY(-3px);
        }
        .footer-social-btn:hover::before {
          opacity: 1;
        }
        .footer-social-btn svg {
          position: relative;
          z-index: 1;
        }
        @media (max-width: 768px) {
          .footer-inner {
            grid-template-columns: 1fr;
            text-align: center;
          }
          .footer-brand-section p {
            max-width: 100%;
          }
          .footer-col h3::after {
            left: 50%;
            transform: translateX(-50%);
          }
          .footer-link {
            justify-content: center;
            width: 100%;
          }
          .footer-link .link-arrow {
            display: none;
          }
          .footer-bottom {
            flex-direction: column;
            text-align: center;
          }
          .footer-socials {
            justify-content: center;
          }
          .footer-link:hover {
            padding-left: 0;
          }
        }
      `}</style>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-brand-section">
            <h2>
              <span className="footer-brand-icon"><Flame size={22} color="var(--brand-red)" /></span>
              Zing<span>Bite</span>
            </h2>
            <p>Delivering happiness and delicious food to your door. Fresh, fast, and always satisfying.</p>
          </div>
          <div className="footer-col">
            <h3>Company</h3>
            <Link to="/about-us" className="footer-link">
              About Us <ArrowUpRight size={12} className="link-arrow" />
            </Link>
            <Link to="/info/careers" className="footer-link">
              Careers <ArrowUpRight size={12} className="link-arrow" />
            </Link>
            <Link to="/team" className="footer-link">
              Team <ArrowUpRight size={12} className="link-arrow" />
            </Link>
            <Link to="/blog" className="footer-link">
              Blog <ArrowUpRight size={12} className="link-arrow" />
            </Link>
          </div>
          <div className="footer-col">
            <h3>Support</h3>
            <Link to="/help-faq" className="footer-link">
              Help &amp; FAQ <ArrowUpRight size={12} className="link-arrow" />
            </Link>
            <Link to="/contact-us" className="footer-link">
              Contact Us <ArrowUpRight size={12} className="link-arrow" />
            </Link>
            <Link to="/partner-with-us" className="footer-link">
              Partner With Us <ArrowUpRight size={12} className="link-arrow" />
            </Link>
            <Link to="/ride-with-us" className="footer-link">
              Ride With Us <ArrowUpRight size={12} className="link-arrow" />
            </Link>
          </div>
          <div className="footer-col">
            <h3>Legal</h3>
            <Link to="/terms" className="footer-link">
              Terms &amp; Conditions <ArrowUpRight size={12} className="link-arrow" />
            </Link>
            <Link to="/privacy" className="footer-link">
              Privacy Policy <ArrowUpRight size={12} className="link-arrow" />
            </Link>
            <Link to="/cookies" className="footer-link">
              Cookie Policy <ArrowUpRight size={12} className="link-arrow" />
            </Link>
            <Link to="/refunds" className="footer-link">
              Refund Policy <ArrowUpRight size={12} className="link-arrow" />
            </Link>
          </div>
        </div>
        <div className="footer-bottom">
          <p>&copy; 2026 ZingBite. Made with <Heart size={13} fill="var(--brand-red)" color="var(--brand-red)" style={{ display:'inline' }} /> for food lovers</p>
          <div className="footer-socials">
            <button type="button" className="footer-social-btn" aria-label="Website" onClick={() => window.open('https://zingbite.com', '_blank')}><Globe size={15} /></button>
            <button type="button" className="footer-social-btn" aria-label="Chat" onClick={() => window.open('https://wa.me/918044556677', '_blank')}><MessageCircle size={15} /></button>
            <button type="button" className="footer-social-btn" aria-label="Instagram" onClick={() => window.open('https://instagram.com/zingbite', '_blank')}><Camera size={15} /></button>
            <button type="button" className="footer-social-btn" aria-label="LinkedIn" onClick={() => window.open('https://linkedin.com/company/zingbite', '_blank')}><Briefcase size={15} /></button>
          </div>
        </div>
      </footer>
    </>
  );
};

export default React.memo(Footer);
