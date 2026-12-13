import { useEffect, useState, useSyncExternalStore } from 'react';

// ---------- API ----------
export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin'
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong. Please try again.');
    err.status = res.status;
    // An admin call that comes back 401 means the session ended: the back office shows the sign-in form again.
    if (res.status === 401 && path.startsWith('/admin')) window.dispatchEvent(new Event('drfix:unauthorised'));
    throw err;
  }
  return data;
}

export function useApi(path, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  useEffect(() => {
    if (!path) return undefined;
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    api(path).then(
      (data) => alive && setState({ data, error: null, loading: false }),
      (error) => alive && setState({ data: null, error, loading: false })
    );
    return () => { alive = false; };
  }, [path, ...deps]);
  return state;
}

// ---------- Money ----------
const fmt = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });
export const naira = (n) => (n === null || n === undefined ? '' : fmt.format(n));

// ---------- Router (pushState) ----------
const routeListeners = new Set();
export function navigate(to, { replace = false } = {}) {
  if (to === location.pathname + location.search) return;
  history[replace ? 'replaceState' : 'pushState']({}, '', to);
  routeListeners.forEach((l) => l());
  if (!to.includes('#')) window.scrollTo({ top: 0 });
}
window.addEventListener('popstate', () => routeListeners.forEach((l) => l()));
export function useLocation() {
  return useSyncExternalStore(
    (cb) => { routeListeners.add(cb); return () => routeListeners.delete(cb); },
    () => location.pathname + location.search
  );
}
export function Link({ to, children, onClick, ...rest }) {
  return (
    <a
      href={to}
      onClick={(e) => {
        if (onClick) onClick(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        if (/^(https?:|mailto:|tel:)/.test(to) || to.startsWith('#')) return;
        e.preventDefault();
        navigate(to);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

// ---------- Cart (localStorage) ----------
const KEY = 'drfix_cart_v1';
const cartListeners = new Set();
let cart = read();
function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}
function write(next) {
  cart = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  cartListeners.forEach((l) => l());
}
export const cartApi = {
  add(p, qty = 1) {
    const found = cart.find((i) => i.id === p.id);
    const limit = Math.max(p.stock || 1, 1);
    if (found) write(cart.map((i) => (i.id === p.id ? { ...i, qty: Math.min(i.qty + qty, limit, 20) } : i)));
    else write([...cart, { id: p.id, slug: p.slug, name: [p.name, p.storage].filter(Boolean).join(' '), price: p.price, imageUrl: p.imageUrl, condition: p.condition, qty: Math.min(qty, limit), max: Math.min(limit, 20) }]);
  },
  setQty(id, qty) { write(cart.map((i) => (i.id === id ? { ...i, qty: Math.max(1, Math.min(qty, i.max || 20)) } : i))); },
  remove(id) { write(cart.filter((i) => i.id !== id)); },
  clear() { write([]); }
};
window.addEventListener('storage', (e) => { if (e.key === KEY) { cart = read(); cartListeners.forEach((l) => l()); } });
export function useCart() {
  return useSyncExternalStore((cb) => { cartListeners.add(cb); return () => cartListeners.delete(cb); }, () => cart);
}

// ---------- Toast ----------
const toastListeners = new Set();
let toast = null;
let toastTimer;
export function showToast(t) {
  toast = { ...t, id: Date.now() };
  toastListeners.forEach((l) => l());
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast = null; toastListeners.forEach((l) => l()); }, 3200);
}
export function useToast() {
  return useSyncExternalStore((cb) => { toastListeners.add(cb); return () => toastListeners.delete(cb); }, () => toast);
}

// ---------- Site config ----------
let configPromise;
export function useConfig() {
  const [cfg, setCfg] = useState(null);
  useEffect(() => {
    configPromise = configPromise || api('/config').catch(() => ({ whatsapp: '2348152342493', supportEmail: 'support@drfix.ng', cardPayments: false, deliveryFee: 0 }));
    configPromise.then(setCfg);
  }, []);
  return cfg;
}

export const waLink = (number, text) => `https://wa.me/${number || '2348152342493'}?text=${encodeURIComponent(text)}`;

export function useReducedMotion() {
  const [r, setR] = useState(() => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setR(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return r;
}
