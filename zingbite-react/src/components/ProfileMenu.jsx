import { useEffect, useId, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Edit3, Ellipsis, Heart, LifeBuoy, MapPin, Package, Settings, User } from 'lucide-react';
import './ProfileMenu.css';

const sections = [
  ['/profile', 'Profile', User],
  ['/profile/edit', 'Edit profile', Edit3],
  ['/profile/orders', 'Orders', Package],
  ['/profile/addresses', 'Addresses', MapPin],
  ['/wishlist', 'Wishlist', Heart],
  ['/profile/preferences', 'Preferences', Settings],
  ['/help-faq', 'Support', LifeBuoy]
];

export default function ProfileMenu({ disabled = false }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open]);

  return (
    <div className="zb-account-menu" ref={root} onKeyDown={event => {
      if (event.key === 'Escape' && open) {
        setOpen(false);
        trigger.current.focus();
      }
    }}>
      <button type="button" ref={trigger} disabled={disabled} aria-label="Profile sections"
        aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <Ellipsis size={26} aria-hidden="true" />
      </button>
      <nav hidden={!open} id={id} aria-label="Profile sections">
        {sections.map(([path, label, Icon]) => (
          <NavLink key={path} to={path} end onClick={() => {
            setOpen(false);
            trigger.current.focus();
          }}>
            <Icon size={18} aria-hidden="true" />{label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
