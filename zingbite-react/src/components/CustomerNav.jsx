import { useDeliveryAddress } from '../hooks/useDeliveryAddress';
import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, ChevronDown, CircleHelp, Flame, Heart, House, LogOut, Mail,
  MapPin, Moon, ReceiptText, Search, ShoppingCart, Sparkles, Sun, Tag, UserRound,
} from 'lucide-react';
import './CustomerNav.css';

export default function CustomerNav({ user, count, onLogout, darkMode, toggleTheme, scrolled }) {
  const { selected } = useDeliveryAddress(user);
  const { pathname, hash, search } = useLocation();
  const navigate = useNavigate();
  const input = useRef(null);
  const menu = useRef(null);
  const compact = ['/checkout', '/track-order'].includes(pathname);
  const home = pathname === '/' || pathname === '/home';
  const query = pathname === '/restaurants' ? new URLSearchParams(search).get('q') || '' : '';
  const orders = '/track-order';
  const close = () => { if (menu.current) menu.current.open = false; };

  useEffect(() => {
    close();
    function outside(event) {
      if (!menu.current?.contains(event.target)) close();
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [pathname, hash, search]);

  function submit(event) {
    event.preventDefault();
    const value = input.current.value.trim();
    navigate(value ? '/restaurants?q=' + encodeURIComponent(value) : '/restaurants');
    input.current.blur();
  }

  const badge = count > 0 && <span className="zb-count">{count > 99 ? '99+' : count}</span>;
  const help = <Link to="/help-faq"><CircleHelp />Help</Link>;
  const offers = <Link to="/home#offers" aria-current={home && hash === '#offers' ? 'location' : undefined}><Tag />Offers</Link>;
  const cart = <Link to="/cart" aria-current={pathname === '/cart' ? 'page' : undefined}><ShoppingCart />Cart{badge}</Link>;
  const account = (
    <details className="zb-account" ref={menu} onKeyDown={event => {
      if (event.key === 'Escape') {
        close();
        menu.current.querySelector('summary').focus();
      }
    }} onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
    }}>
      <summary aria-label="Profile and settings"><UserRound /><span>Profile</span><ChevronDown /></summary>
      <div className="zb-popover" onClick={close}>
        {user ? <Link to="/profile"><UserRound />My profile</Link> : (
          <>
            <Link to="/login"><UserRound />Sign in</Link>
            <Link to="/register">Create account</Link>
          </>
        )}
        <Link to={orders}><ReceiptText />Track order</Link>
        {user && <Link to="/wishlist"><Heart />Wishlist</Link>}
        {user && <Link to="/mail-inbox"><Mail />Mail inbox</Link>}
        {help}
        <button type="button" onClick={toggleTheme}>{darkMode ? <Sun /> : <Moon />}{darkMode ? 'Light mode' : 'Dark mode'}</button>
        {user && <button type="button" onClick={onLogout}><LogOut />Sign out</button>}
      </div>
    </details>
  );

  return (
    <>
      <header className={'zb-header' + (scrolled ? ' is-scrolled' : '')}>
        <nav className={compact ? 'zb-top' : 'zb-top zb-browse'} aria-label="Primary navigation">
          <Link className="zb-brand" to="/home" aria-label="ZingBite home">
            <Flame aria-hidden="true" />
          </Link>
          {compact ? (
            <>
              <Link className="zb-back" to={pathname === '/checkout' ? '/cart' : '/home'}>
                <ArrowLeft />{pathname === '/checkout' ? 'Cart' : 'Home'}
              </Link>
              {help}
            </>
          ) : (
            <>
              <Link className="zb-place" to={user ? '/profile/delivery' : '/login?redirect=/profile/delivery'}>
                <MapPin /><span><small>Deliver to</small><span>{selected?.address || user?.address || 'Set location'}</span></span><ChevronDown />
              </Link>
              <form role="search" className="zb-search" onSubmit={submit}>
                <label>
                  <Search aria-hidden="true" />
                  <input key={query} ref={input} type="search" defaultValue={query} enterKeyHint="search"
                    aria-label="Search restaurants or cuisines" placeholder="Search restaurants or cuisines" />
                </label>
                <button type="submit" aria-label="Find restaurants"><ArrowRight /></button>
              </form>
              <div className="zb-links">{offers}{help}{cart}</div>
              {account}
            </>
          )}
          <button type="button" className="zb-open-assistant" aria-label="Open ZingBot assistant"
            title="ZingBot" aria-haspopup="dialog" onClick={event => {
              event.currentTarget.dispatchEvent(new Event('zingbite:open-assistant', { bubbles: true }));
            }}>
            <Sparkles aria-hidden="true" />
          </button>
        </nav>
      </header>
      {!compact && (
        <nav className="zb-dock" aria-label="Mobile navigation">
          <Link to="/home" aria-current={home && !hash ? 'page' : undefined}><House />Home</Link>
          {offers}
          <Link to={orders}><ReceiptText />Orders</Link>
          {cart}
        </nav>
      )}
    </>
  );
}
