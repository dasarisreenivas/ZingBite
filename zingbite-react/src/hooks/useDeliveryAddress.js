import { useMemo, useSyncExternalStore } from 'react';

const changed = 'zingbite:delivery-address';

function subscribe(refresh) {
  window.addEventListener(changed, refresh);
  window.addEventListener('storage', refresh);
  return () => {
    window.removeEventListener(changed, refresh);
    window.removeEventListener('storage', refresh);
  };
}

function read(key) {
  try { return key ? localStorage.getItem(key) : null; }
  catch { return null; }
}

export function useDeliveryAddress(user) {
  const addressKey = user?.email && 'addresses_' + user.email;
  const selectionKey = addressKey && 'selected_' + addressKey;
  const raw = useSyncExternalStore(subscribe, () => read(addressKey));
  const selectedId = useSyncExternalStore(subscribe, () => read(selectionKey));
  const addresses = useMemo(() => {
    try {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved)) return saved.filter(item => item?.address);
    } catch {
      // Keep malformed storage intact until the user explicitly saves.
    }
    return user?.address ? [{
      id: 1, type: user.role === 'restaurant_admin' ? 'Primary Kitchen' : 'Home',
      address: user.address, city: user.city, latitude: user.latitude, longitude: user.longitude
    }] : [];
  }, [raw, user]);
  const selected = addresses.find(item => String(item.id) === selectedId);

  function save(next, active = selected) {
    if (!addressKey) throw new Error('Missing address book');
    if (next !== addresses) localStorage.setItem(addressKey, JSON.stringify(next));
    try {
      if (active && next.includes(active)) localStorage.setItem(selectionKey, String(active.id));
      else localStorage.removeItem(selectionKey);
    } finally {
      window.dispatchEvent(new Event(changed));
    }
  }

  return { addresses, selected, save };
}
