// Shared building blocks for the back office.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, naira, navigate, useLocation, Link } from '../lib.js';

export { naira, Link, navigate };

// ---------- Data ----------
export function useAdmin(path) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return undefined;
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    api(path).then(
      (data) => alive && setState({ data, error: null, loading: false }),
      (error) => alive && setState((s) => ({ data: s.data, error, loading: false }))
    );
    return () => { alive = false; };
  }, [path, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload, setData: (data) => setState((s) => ({ ...s, data })) };
}

export const qs = (obj) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
};

// Filters live in the address bar, so a filtered list can be bookmarked or shared and Back works.
export function useFilters(defaults = {}) {
  const loc = useLocation();
  const [pathname, search = ''] = loc.split('?');
  const params = new URLSearchParams(search);
  const values = { ...defaults };
  for (const [k, v] of params) values[k] = v;
  const set = (patch) => {
    const next = { ...values, ...patch };
    if (!('page' in patch)) next.page = '';
    for (const k of Object.keys(next)) if (next[k] === defaults[k]) next[k] = '';
    navigate(pathname + qs(next), { replace: true });
  };
  return [values, set];
}

// ---------- Formatting ----------
const dtf = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' });
const df = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' });
export const when = (d) => (d ? dtf.format(new Date(d)) : '—');
export const day = (d) => (d ? df.format(new Date(d)) : '—');
export function ago(d) {
  if (!d) return '—';
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return day(d);
}
export const int = (n) => new Intl.NumberFormat('en-NG').format(n || 0);
export const shortNaira = (n) => {
  const a = Math.abs(n);
  if (a >= 1e9) return `₦${(n / 1e9).toFixed(1)}bn`;
  if (a >= 1e6) return `₦${(n / 1e6).toFixed(1)}m`;
  if (a >= 1e3) return `₦${Math.round(n / 1e3)}k`;
  return naira(n);
};
export const waLink = (phone, text = '') => {
  const digits = String(phone || '').replace(/\D/g, '').replace(/^0/, '234');
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
};
export const lagosToday = () => new Date(Date.now() + 3600e3).toISOString().slice(0, 10);
export const daysAgo = (n) => new Date(Date.now() + 3600e3 - n * 864e5).toISOString().slice(0, 10);

// ---------- Layout ----------
export function PageHead({ title, sub, children, back }) {
  return (
    <div className="ad-head">
      <div style={{ minWidth: 0 }}>
        {back && <Link to={back.to} className="ad-back">← {back.label}</Link>}
        <h1>{title}</h1>
        {sub && <p className="muted ad-sub">{sub}</p>}
      </div>
      {children && <div className="row ad-head-actions">{children}</div>}
    </div>
  );
}

export function Card({ title, action, children, className = '', pad = true }) {
  return (
    <section className={`ad-card ${className}`}>
      {(title || action) && (
        <div className="ad-card-head">
          {title && <h2>{title}</h2>}
          {action}
        </div>
      )}
      <div className={pad ? 'ad-card-body' : ''}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, tone, to }) {
  const body = (
    <>
      <span className="ad-stat-label">{label}</span>
      <strong className={`ad-stat-value${tone ? ` tone-${tone}` : ''}`}>{value}</strong>
      {hint && <span className="ad-stat-hint">{hint}</span>}
    </>
  );
  return to ? <Link to={to} className="ad-stat ad-stat-link">{body}</Link> : <div className="ad-stat">{body}</div>;
}

const STATUS_TONE = {
  pending: 'amber', paid: 'blue', processing: 'blue', shipped: 'violet', completed: 'green', cancelled: 'grey',
  new: 'amber', contacted: 'blue', in_progress: 'violet', done: 'green', closed: 'grey',
  ok: 'green', low: 'amber', out: 'red', owner: 'amber', sales: 'blue', technician: 'violet'
};
const LABEL = { in_progress: 'In progress', custom_pc: 'Custom PC', in_store_sale: 'In-store sale', cancelled_order: 'Order cancelled', to_fulfil: 'To fulfil' };
export const label = (s) => LABEL[s] || (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : '');
export function Badge({ status, children }) {
  return <span className={`ad-badge tone-${STATUS_TONE[status] || 'grey'}`}>{children || label(status)}</span>;
}

export function Pager({ page, pages, total, onPage }) {
  if (!pages || pages <= 1) return total !== undefined ? <p className="muted ad-pager-note">{int(total)} total</p> : null;
  return (
    <nav className="ad-pager" aria-label="Pages">
      <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span className="muted">Page {page} of {pages} · {int(total)} total</span>
      <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </nav>
  );
}

export function SearchInput({ value, onChange, placeholder }) {
  const [v, setV] = useState(value || '');
  const t = useRef(null);
  useEffect(() => { setV(value || ''); }, [value]);
  return (
    <input
      className="input ad-search" type="search" value={v} placeholder={placeholder} aria-label={placeholder}
      onChange={(e) => { setV(e.target.value); clearTimeout(t.current); const x = e.target.value; t.current = setTimeout(() => onChange(x), 300); }}
    />
  );
}

export function Select({ value, onChange, options, label: lbl }) {
  return (
    <select className="input ad-select" value={value} aria-label={lbl} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

export function Loading({ text = 'Loading…' }) {
  return <div className="ad-loading" role="status"><span className="ad-spin" aria-hidden="true" />{text}</div>;
}

export function ErrorNote({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="ad-alert tone-red" role="alert">
      {error.message}
      {onRetry && <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function EmptyState({ title, children }) {
  return <div className="ad-empty"><strong>{title}</strong>{children && <div className="muted">{children}</div>}</div>;
}

// ---------- Modal ----------
export function Modal({ title, onClose, children, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    const el = ref.current;
    const first = el && el.querySelector('input, select, textarea, button:not(.ad-modal-x)');
    if (first) first.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && el) {
        const f = [...el.querySelectorAll('a[href], button:not([disabled]), input, select, textarea')];
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; if (prev && prev.focus) prev.focus(); };
  }, [onClose]);
  return (
    <div className="ad-modal-wrap" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`ad-modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="ad-modal-head">
          <h2>{title}</h2>
          <button type="button" className="ad-modal-x" aria-label="Close" onClick={onClose}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------- Forms ----------
export function useSubmit(fn) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (...args) => {
    setBusy(true); setError('');
    try { return await fn(...args); } catch (err) { setError(err.message); return undefined; } finally { setBusy(false); }
  };
  return { run, busy, error, setError };
}

export function Toggle({ checked, onChange, children }) {
  return (
    <label className="ad-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="ad-toggle-ui" aria-hidden="true" />
      {children}
    </label>
  );
}

export const numOrNull = (v) => (v === '' || v === null || v === undefined ? null : Number(String(v).replace(/[₦,\s]/g, '')));

// Shrinks a photo in the browser to WebP (max 1600px) before upload: much smaller files, faster pages on mobile data.
export async function shrinkImage(file, max = 1600) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) throw new Error('Choose a JPG, PNG or WebP photo');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error("That photo couldn't be opened")); i.src = url; });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    let data = canvas.toDataURL('image/webp', 0.82);
    if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', 0.85);
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function uploadPhoto(file) {
  const dataUrl = await shrinkImage(file);
  const { url } = await api('/admin/uploads', { method: 'POST', body: { dataUrl } });
  return url;
}

export function ExportLink({ href, children = 'Export CSV' }) {
  return <a className="btn btn-ghost btn-sm" href={`/api${href}`} download>{children}</a>;
}
