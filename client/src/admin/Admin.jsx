// DrFix back office: sign-in, layout and page routing for everything under /admin.
import { useEffect, useState } from 'react';
import { api, useLocation, Link } from '../lib.js';
import { Field } from '../ui.jsx';
import { Loading, useSubmit, Badge } from './kit.jsx';
import Dashboard from './Dashboard.jsx';
import { OrderDetail, OrderInvoice, Orders } from './Orders.jsx';
import { CustomerDetail, Customers } from './Customers.jsx';
import { ProductEdit, Products } from './Products.jsx';
import Inventory from './Inventory.jsx';
import { RequestDetail, Requests } from './Requests.jsx';
import Reports from './Reports.jsx';
import Staff from './Staff.jsx';
import { Account, Settings } from './Settings.jsx';
import Activity from './Activity.jsx';

const I = (d) => <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;
const NAV = [
  { to: '/admin', label: 'Dashboard', perm: 'dashboard', icon: I(<><rect x="3" y="3" width="7" height="9" rx="2" /><rect x="14" y="3" width="7" height="5" rx="2" /><rect x="14" y="12" width="7" height="9" rx="2" /><rect x="3" y="16" width="7" height="5" rx="2" /></>) },
  { to: '/admin/orders', label: 'Orders', perm: 'orders.view', icon: I(<><path d="M5 7h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z" /><path d="M9 7a3 3 0 0 1 6 0" /></>) },
  { to: '/admin/customers', label: 'Customers', perm: 'customers', icon: I(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 20a6 6 0 0 0-2.5-4.9" /></>) },
  { to: '/admin/products', label: 'Products', perm: 'products.view', icon: I(<><rect x="6" y="2.5" width="12" height="19" rx="3" /><path d="M11 18.5h2" /></>) },
  { to: '/admin/inventory', label: 'Inventory', perm: 'inventory', icon: I(<><path d="M3 7l9-4 9 4-9 4z" /><path d="M3 7v10l9 4 9-4V7" /><path d="M12 11v10" /></>) },
  { to: '/admin/requests', label: 'Service requests', perm: 'requests', icon: I(<path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z" />) },
  { to: '/admin/reports', label: 'Reports', perm: 'reports', icon: I(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>) },
  { to: '/admin/staff', label: 'Staff', perm: 'staff', icon: I(<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>) },
  { to: '/admin/settings', label: 'Settings', perm: 'settings', icon: I(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>) },
  { to: '/admin/activity', label: 'Activity log', perm: 'audit', icon: I(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>) }
];

function Login({ onIn }) {
  const s = useSubmit(async (email, password) => onIn(await api('/auth/login', { method: 'POST', body: { email, password } })));
  return (
    <main className="ad-auth">
      <form className="ad-card ad-auth-card" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); s.run(f.get('email'), f.get('password')); }}>
        <img src="/assets/logo.png" alt="DrFix" width="74" height="42" />
        <h1>Back office</h1>
        <Field label="Email" id="a-email"><input className="input" id="a-email" name="email" type="email" autoComplete="username" required /></Field>
        <Field label="Password" id="a-pass"><input className="input" id="a-pass" name="password" type="password" autoComplete="current-password" required /></Field>
        {s.error && <div className="error" role="alert">{s.error}</div>}
        <button className="btn btn-amber btn-block" style={{ marginTop: 22 }} disabled={s.busy}>{s.busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}

// First sign-in with a temporary password: choose your own before anything else.
function ForcePassword({ me, onDone, onOut }) {
  const s = useSubmit(async (current, next) => { await api('/auth/password', { method: 'POST', body: { current, next } }); onDone(); });
  return (
    <main className="ad-auth">
      <form className="ad-card ad-auth-card" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        if (f.get('next') !== f.get('again')) { s.setError("The new passwords don't match"); return; }
        s.run(f.get('current'), f.get('next'));
      }}>
        <h1>Choose your password</h1>
        <p className="muted">Hi {me.name}. You signed in with a temporary password. Set your own to continue.</p>
        <Field label="Temporary password" id="fp-cur"><input className="input" id="fp-cur" name="current" type="password" autoComplete="current-password" required /></Field>
        <Field label="New password (12+ characters)" id="fp-new"><input className="input" id="fp-new" name="next" type="password" minLength={12} autoComplete="new-password" required /></Field>
        <Field label="New password again" id="fp-again"><input className="input" id="fp-again" name="again" type="password" minLength={12} autoComplete="new-password" required /></Field>
        {s.error && <div className="error" role="alert">{s.error}</div>}
        <button className="btn btn-amber btn-block" style={{ marginTop: 22 }} disabled={s.busy}>Save and continue</button>
        <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={onOut}>Sign out</button>
      </form>
    </main>
  );
}

function page(path, me) {
  const can = (p) => me.perms.includes(p);
  let m;
  if (path === '/admin') return can('dashboard') ? <Dashboard me={me} /> : <Requests me={me} />;
  if (path === '/admin/orders' && can('orders.view')) return <Orders me={me} />;
  if ((m = path.match(/^\/admin\/orders\/(\d+)\/invoice$/)) && can('orders.view')) return <OrderInvoice id={m[1]} />;
  if ((m = path.match(/^\/admin\/orders\/(\d+)$/)) && can('orders.view')) return <OrderDetail key={m[1]} id={m[1]} me={me} />;
  if (path === '/admin/customers' && can('customers')) return <Customers />;
  if ((m = path.match(/^\/admin\/customers\/(.+)$/)) && can('customers')) return <CustomerDetail phone={decodeURIComponent(m[1])} />;
  if (path === '/admin/products' && can('products.view')) return <Products me={me} />;
  if (path === '/admin/products/new' && can('products.manage')) return <ProductEdit me={me} />;
  if ((m = path.match(/^\/admin\/products\/(\d+)$/)) && can('products.view')) return <ProductEdit key={m[1]} id={m[1]} me={me} />;
  if (path === '/admin/inventory' && can('inventory')) return <Inventory me={me} />;
  if (path === '/admin/requests' && can('requests')) return <Requests me={me} />;
  if ((m = path.match(/^\/admin\/requests\/(\d+)$/)) && can('requests')) return <RequestDetail key={m[1]} id={m[1]} me={me} />;
  if (path === '/admin/reports' && can('reports')) return <Reports me={me} />;
  if (path === '/admin/staff' && can('staff')) return <Staff me={me} />;
  if (path === '/admin/settings' && can('settings')) return <Settings />;
  if (path === '/admin/activity' && can('audit')) return <Activity />;
  if (path === '/admin/account') return <Account me={me} />;
  return <div className="ad-empty"><strong>This page doesn't exist or your account can't open it.</strong><Link to="/admin">Back to the start</Link></div>;
}

export default function Admin() {
  const [me, setMe] = useState(undefined);
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  const path = loc.split('?')[0].replace(/\/$/, '') || '/admin';
  useEffect(() => { api('/auth/me').then(setMe, () => setMe(null)); }, []);
  useEffect(() => { setMenu(false); }, [path]);
  // Any 401 from an admin call (session expired or account changed) sends you back to sign-in.
  useEffect(() => {
    const onUnauth = () => setMe(null);
    window.addEventListener('drfix:unauthorised', onUnauth);
    return () => window.removeEventListener('drfix:unauthorised', onUnauth);
  }, []);

  const signOut = async () => { await api('/auth/logout', { method: 'POST' }).catch(() => {}); setMe(null); };
  if (me === undefined) return <main className="ad-auth"><Loading /></main>;
  if (!me) return <Login onIn={setMe} />;
  if (me.mustChangePassword) return <ForcePassword me={me} onDone={() => api('/auth/me').then(setMe)} onOut={signOut} />;
  if (/\/invoice$/.test(path)) return page(path, me);

  const nav = NAV.filter((n) => me.perms.includes(n.perm));
  const here = path === '/admin' && !me.perms.includes('dashboard') ? '/admin/requests' : path;
  const active = (to) => (to === '/admin' ? here === '/admin' : here === to || here.startsWith(`${to}/`));
  return (
    <div className={`ad-shell${menu ? ' menu-open' : ''}`}>
      <aside className="ad-side" aria-label="Back office">
        <Link to="/admin" className="ad-brand"><img src="/assets/logo.png" alt="DrFix" width="60" height="34" /><span>Back office</span></Link>
        <nav className="ad-nav">
          {nav.map((n) => (
            <Link key={n.to} to={n.to} className={`ad-nav-item${active(n.to) ? ' on' : ''}`} aria-current={active(n.to) ? 'page' : undefined}>{n.icon}<span>{n.label}</span></Link>
          ))}
        </nav>
        <div className="ad-side-foot">
          <Link to="/admin/account" className={`ad-me${active('/admin/account') ? ' on' : ''}`}>
            <span className="ad-avatar" aria-hidden="true">{(me.name || me.email).slice(0, 1).toUpperCase()}</span>
            <span className="ad-me-text"><strong>{me.name || me.email}</strong><Badge status={me.role} /></span>
          </Link>
          <div className="row" style={{ gap: 8 }}>
            <a href="/" className="btn btn-ghost btn-sm" target="_blank" rel="noopener">View shop</a>
            <button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </aside>
      <div className="ad-top">
        <button type="button" className="ad-burger" aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} onClick={() => setMenu(!menu)}><span /><span /></button>
        <Link to="/admin" className="ad-brand"><img src="/assets/logo.png" alt="DrFix" width="56" height="32" /></Link>
        <Link to="/admin/account" className="ad-avatar" aria-label="My account">{(me.name || me.email).slice(0, 1).toUpperCase()}</Link>
      </div>
      <button type="button" className="ad-scrim" aria-label="Close menu" tabIndex={-1} onClick={() => setMenu(false)} />
      <main className="ad-main" id="main">{page(path, me)}</main>
    </div>
  );
}
