const STORAGE_PREFIX = 'zingbite_checkout_request_';

const storageKey = (userId) => `${STORAGE_PREFIX}${userId ?? 'guest'}`;

const buildSignature = (payload) => JSON.stringify({
  restaurantId: payload.restaurantId ?? null,
  paymentMethod: payload.paymentMethod ?? '',
  deliveryAddress: payload.deliveryAddress ?? '',
  latitude: payload.latitude ?? null,
  longitude: payload.longitude ?? null,
  couponCode: payload.couponCode ?? '',
  items: (payload.items || []).map((item) => ({
    id: item.id,
    qty: item.qty
  }))
});

const generateRequestId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
};

export function withCheckoutRequestId(userId, payload) {
  const signature = buildSignature(payload);
  let requestId = null;

  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage?.getItem(storageKey(userId));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.signature === signature && typeof parsed.requestId === 'string' && parsed.requestId) {
          requestId = parsed.requestId;
        }
      }
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }

  if (!requestId) {
    requestId = generateRequestId();
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage?.setItem(storageKey(userId), JSON.stringify({ signature, requestId }));
      } catch {
        // Ignore storage errors in restricted environments.
      }
    }
  }

  return {
    ...payload,
    requestId
  };
}

export function clearCheckoutRequestId(userId) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.removeItem(storageKey(userId));
  } catch {
    // Ignore storage errors in restricted environments.
  }
}
