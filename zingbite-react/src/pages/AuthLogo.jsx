import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Flame } from 'lucide-react';
import './AuthLogo.css';

function BrandMark() {
  return (
    <div className="auth-emblem" aria-hidden="true">
      <div className="auth-fire">
        <div className="auth-flare" />
        {Array.from({ length: 16 }, (_, i) => (
          <i key={i} style={{ '--angle': (i * 137.5) + 'deg', '--delay': (i % 6) * 65 + 'ms' }} />
        ))}
        <div className="auth-badge">
          <Flame fill="currentColor" strokeWidth={1.2} />
        </div>
        <svg viewBox="0 0 300 300" className="auth-trails" fill="none">
          <path pathLength="1" d="M90 290C390 162 270 232 105 180S-15 92 183 41" />
          <path pathLength="1" d="M205 280C-120 165 303 195 267 95Q255 61 113 14" />
        </svg>
      </div>
      <div className="auth-wordmark">
        {Array.from('ZingBite', (letter, i) => (
          <span key={i} style={{ animationDelay: (970 + i * 28) + 'ms' }}>{letter}</span>
        ))}
      </div>
    </div>
  );
}

export default function AuthLogo() {
  return <div className="auth-poster"><BrandMark /></div>;
}

const introKey = 'zingbite.homeIntroSeen';
let seenInMemory = false;

export function HomeIntro() {
  const [intro, setIntro] = useState(() => {
    if (seenInMemory || !window.matchMedia?.('(prefers-reduced-motion: no-preference)')?.matches) return false;
    try {
      return !sessionStorage.getItem(introKey);
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (!intro) return;
    seenInMemory = true;
    try {
      sessionStorage.setItem(introKey, '1');
    } catch {
      // In-memory tracking still covers navigation when storage is blocked.
    }
    const dismiss = () => setIntro(false);
    // Fallback if a motion preference change cancels the exit animation.
    const timer = window.setTimeout(dismiss, 2100);
    window.addEventListener('keydown', dismiss);
    window.addEventListener('focusin', dismiss);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', dismiss);
      window.removeEventListener('focusin', dismiss);
    };
  }, [intro]);

  if (!intro) return null;

  return createPortal(
    <button
      type="button"
      className="home-intro"
      aria-label="Skip ZingBite intro"
      onClick={() => setIntro(false)}
      onAnimationEnd={event => {
        if (event.target === event.currentTarget) setIntro(false);
      }}
    >
      <BrandMark />
    </button>,
    document.body
  );
}
