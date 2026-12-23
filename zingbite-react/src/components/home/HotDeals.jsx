import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { gsap } from 'gsap';
import '@fontsource/kanit/latin-400.css';
import '@fontsource/kanit/latin-600.css';
import './HotDeals.css';

const defaults = [
  { title: '50% OFF', description: 'Save up to ₹150', code: 'ZING50' },
  { title: 'Free Delivery', description: 'Skip the delivery fee', code: 'FREEDEL' },
  { title: '₹20 OFF', description: 'Flat discount on your order', code: 'WELCOME20' },
];

function edge(direction) {
  // Each panel spans 104% of its column to make room for the seam.
  const step = direction / 1.04 / 48;
  return Array.from({ length: 12 }, () =>
    `q ${step} -.036 ${2 * step} 0 q ${step} .036 ${2 * step} 0`
  ).join(' ');
}

const seam = 'c .05 .08 .05 .16 0 .24 s -.05 .16 0 .24 .05 .16 0 .24 -.05 .16 0 .24';
const top = edge(1);
const bottom = edge(-1);

function Artwork({ title, code }) {
  if (/delivery|freedel/i.test(title + code)) {
    return (
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <ellipse cx="100" cy="178" rx="65" ry="9" fill="#390933" opacity=".32" />
        <g transform="rotate(-9 100 100)" strokeLinejoin="round">
          <path fill="#ffa314" d="M32 71l78 22v88l-73-24q-5-2-5-9Z" />
          <path fill="#e6640d" d="M110 93l58-22v77q0 5-5 8l-53 25Z" />
          <path fill="#b73814" opacity=".5" d="M32 88l78 23 58-26v15l-58 26-78-24Z" />
          <path fill="#ffdd54" d="M24 65l83 24v27L24 91Z" />
          <path fill="#ff9414" d="M107 89l69-28v26l-69 29Z" />
          <path fill="#fff094" d="M24 65l67-25 85 21-69 28Z" />
          <path fill="#fb2557" d="M58 99l20 6v66l-20-7Z" />
          <path fill="#ab1044" d="M132 106l16-7v64l-16 8Z" />
          <path fill="#ff4770" d="M55 74l64-27 21 5-64 28v27l-21-7Z" />
          <path fill="#d90945" d="M130 80L49 56l19-7 80 23v27l-18 8Z" />
          <path fill="none" stroke="#fffaca" strokeWidth="3" d="M26 66l81 24 67-28" />
          <path fill="#ad0039" stroke="#ff315a" strokeWidth="10" d="M98 64C14 62 47-19 98 64C147-22 184 50 98 64Z" />
          <path fill="none" stroke="#ff95ac" strokeLinecap="round" strokeWidth="4" d="M50 35q9-26 43 16m16-4q26-37 39-19" />
          <rect x="85" y="49" width="29" height="24" rx="10" fill="#f91355" />
          <path stroke="#ff9caa" strokeWidth="4" strokeLinecap="round" d="M92 56h13" />
        </g>
        <path fill="#fff7c1" d="M22 24q2 15 14 17-12 2-14 17-2-15-14-17 12-2 14-17M179 123q2 12 12 14-10 2-12 14-2-12-12-14 10-2 12-14" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 -7 200 200" aria-hidden="true">
      <ellipse cx="102" cy="173" rx="63" ry="9" fill="#421630" opacity=".22" />
      <g transform="rotate(19 100 100)">
        <path d="M96 14 Q105 9 114 15 L158 52 Q164 57 164 67 V148 Q164 166 146 166 H58 Q43 166 43 150 V64Z" fill="#bb441d" />
        <path d="M90 12 Q99 5 108 12 L151 48 Q157 53 157 63 V141 Q157 157 141 157 H55 Q39 157 39 141 V63 Q39 53 46 48Z" fill="#ffe594" />
        <path d="M91 17 Q99 11 107 17 L148 52 Q153 56 153 63 V141 Q153 153 141 153 H55 Q43 153 43 141 V63 Q43 56 49 52Z" fill="#ffb619" />
        <circle cx="98" cy="38" r="12" fill="#ffefbe" />
        <circle cx="98" cy="38" r="8" fill="#802241" />
        <path d="M99 38 C135 6 58 -16 86 16" fill="none" stroke="#fff6da" strokeWidth="6" strokeLinecap="round" />
        {[5, 0].map(offset => (
          <text key={offset} x="98" y={126 + offset} fontSize="87" fontWeight="600" textAnchor="middle"
            fill={offset ? '#bd521b' : '#fff9ed'}>{title.includes('%') ? '%' : '₹'}</text>
        ))}
      </g>
      <path fill="#fff2b6" d="M32 22q2 16 15 18-13 2-15 18-2-16-15-18 13-2 15-18M170 127q2 13 13 15-11 2-13 15-2-13-13-15 11-2 13-15" />
    </svg>
  );
}

function Coupon({ code }) {
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 2400);
    return () => clearTimeout(timer);
  }, [message]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setMessage('Copied!');
    } catch {
      setMessage('Copy manually');
    }
  }

  return (
    <div className="zb-coupon">
      <button type="button" onClick={copy} aria-label={`Copy ${code}`}>
        <span>{code}</span>{message === 'Copied!' ? <Check /> : <Copy />}
      </button>
      <span role="status">{message}</span>
    </div>
  );
}

function Offer({ deal, clip, reduced, onDetails }) {

  const code = deal.code || deal.description?.match(/(?:use code\s*:?|code\s*:)\s*([\w-]+)/i)?.[1];
  const description = code?.toUpperCase() === 'ZING50' ? defaults[0].description : deal.description?.replace(/\s*\|?\s*(?:use code\s*:?|code\s*:)\s*[\w-]+$/i, '');

  function tilt(event) {
    if (reduced || event.pointerType !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - .5;
    const y = (event.clientY - box.top) / box.height - .5;
    event.currentTarget.style.setProperty('--reflection', (x * 100) + '%');
    event.currentTarget.style.setProperty('--turn', (x * 12) + 'deg');
    event.currentTarget.style.setProperty('--pitch', (4 - y * 12) + 'deg');
  }

  return (
    <article style={{ '--wave': `url(#${clip})` }} onPointerMove={tilt}
      onPointerLeave={event => {
        event.currentTarget.style.removeProperty('--reflection');
        event.currentTarget.style.removeProperty('--turn');
        event.currentTarget.style.removeProperty('--pitch');
      }}>
      <div className="zb-copy">
        <h3>{deal.title}</h3>
        <p>{description}</p>
        <div className="zb-actions">
          {code && <Coupon key={code} code={code} />}
          <button type="button" onClick={() => onDetails({ ...deal, code, description })} aria-label={`Details for ${deal.title}`}>Details</button>
        </div>
      </div>
      <div className="zb-art"><Artwork title={deal.title} code={code} /></div>
    </article>
  );
}

export default function HotDeals({ deals }) {
  const list = deals?.length ? deals : defaults;
  const [small] = useState(() => window.matchMedia?.('(max-width: 640px)'));
  const [compact, setCompact] = useState(!!small?.matches);
  useEffect(() => {
    const resize = () => setCompact(small.matches);
    small?.addEventListener?.('change', resize);
    return () => small?.removeEventListener?.('change', resize);
  }, [small]);
  const perSlide = compact ? 1 : 2;
  const count = Math.ceil(list.length / perSlide);
  const [page, setPage] = useState(0);
  const current = page % count;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [details, setDetails] = useState(null);
  const [media] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)'));
  const [reduced, setReduced] = useState(!!media?.matches);
  const root = useRef(null);
  const dialog = useRef(null);
  const touch = useRef(null);
  const id = useId();
  const move = delta => setPage(value => (value + delta + count) % count);

  useEffect(() => {
    const change = () => setReduced(media.matches);
    media?.addEventListener?.('change', change);
    return () => media?.removeEventListener?.('change', change);
  }, [media]);

  useEffect(() => {
    if (count < 2 || reduced || details || focused || hovered) return;
    const timer = setTimeout(() => setPage(value => (value + 1) % count), 7000);
    return () => clearTimeout(timer);
  }, [count, current, reduced, details, focused, hovered]);

  useLayoutEffect(() => {
    if (reduced) return;
    const context = gsap.context(() => {
      gsap.from('.zb-strip h3, .zb-strip p, .zb-art > *, .zb-actions', {
        opacity: 0, y: 12, duration: .42, stagger: .036, ease: 'power2.out', clearProps: 'opacity,transform',
      });
    }, root);
    return () => context.revert();
  }, [current, reduced, compact]);

  function swipe(event) {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > Math.max(40, Math.abs(end.clientY - start.clientY))) move(dx < 0 ? 1 : -1);
  }

  return (
    <section ref={root} className="zb-deals" aria-label="Hot Deals & Offers" aria-roledescription="carousel"
      tabIndex={count > 1 ? 0 : undefined}
      onFocus={() => setFocused(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onKeyDown={event => {
        if (details || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        move(event.key === 'ArrowRight' ? 1 : -1);
      }}>
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <clipPath id={id + 'banner'} clipPathUnits="objectBoundingBox">
          <path transform="scale(1.04 1)" d={'M0 .02 ' + top + ' V.98 ' + bottom + ' Z'} />
        </clipPath>
        <clipPath id={id + 0} clipPathUnits="objectBoundingBox">
          <path d={'M0 .02 ' + top + ' h.001 ' + seam + ' h-.001 ' + bottom + ' Z'} />
        </clipPath>
        <clipPath id={id + 1} clipPathUnits="objectBoundingBox">
          <path d={'M.03846154 .02 ' + top + ' V.98 ' + bottom + ' c -.05 -.08 -.05 -.16 0 -.24 s .05 -.16 0 -.24 -.05 -.16 0 -.24 .05 -.16 0 -.24 Z'} />
        </clipPath>
      </svg>
      <h2>Hot Deals &amp; Offers</h2>
      <div className="zb-strip grid grid-cols-2" data-phase={current % 3}
        onTouchStart={event => { touch.current = event.touches[0]; }} onTouchEnd={swipe}>
        {(compact ? [0] : [0, 1]).map(side => <Offer key={side} clip={id + (compact ? 'banner' : side)} reduced={reduced}
          deal={list.length === 1 && side ? defaults.find(item => item.code !== list[0].code && item.title !== list[0].title) : list[(perSlide * current + side) % list.length]} onDetails={offer => {
            setDetails(offer);
            dialog.current.showModal();
          }} />)}
      </div>
      <dialog ref={dialog} aria-labelledby={id + 'title'} onClose={() => setDetails(null)}>
        <button type="button" className="float-right" aria-label="Close details" onClick={() => dialog.current.close()}><X /></button>
        <h3 id={id + 'title'}>{details?.title}</h3>
        <p>{details?.description}</p>
        {details?.code?.toUpperCase() === 'ZING50' && (
          <p>Apply ZING50 in your cart for 50% off the item subtotal, up to ₹150.
            The cart confirms availability before checkout.
            {!details.terms && !details.expiry && ' No expiry date provided.'}</p>
        )}
        {details?.expiry && <p>Expires {details.expiry}</p>}
        {details?.terms && <p>{details.terms}</p>}
        {details?.code && <Coupon code={details.code} />}
      </dialog>
    </section>
  );
}
