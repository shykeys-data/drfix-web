import { useEffect, useState } from 'react';
import { api, naira } from '../lib.js';
import { Field } from '../ui.jsx';

function Login({ onIn }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <main className="wrap" style={{ paddingTop: 64, maxWidth: 440 }}>
      <form className="panel" onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setBusy(true); setError('');
        try { const me = await api('/auth/login', { method: 'POST', body: { email: f.get('email'), password: f.get('password') } }); onIn(me); } catch (err) { setError(err.message); setBusy(false); }
      }}>
        <h1 style={{ fontSize: 30 }}>DrFix admin</h1>
        <Field label="Email" id="a-email"><input className="input" id="a-email" name="email" type="email" autoComplete="username" required /></Field>
        <Field label="Password" id="a-pass"><input className="input" id="a-pass" name="password" type="password" autoComplete="current-password" required /></Field>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn btn-amber btn-block" style={{ marginTop: 20 }} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}

const ORDER_STATUS = ['pending', 'paid', 'processing', 'shipped', 'completed', 'cancelled'];
function Orders() {
  const [rows, setRows] = useState(null);
  const load = () => api('/admin/orders').then(setRows);
  useEffect(() => { load(); }, []);
  if (!rows) return <p className="muted">Loading…</p>;
  if (!rows.length) return <p className="muted">No orders yet.</p>;
  return (
    <div className="table-scroll"><table>
      <thead><tr><th>Ref</th><th>Customer</th><th>Items</th><th>Total</th><th>Pay / delivery</th><th>Status</th></tr></thead>
      <tbody>{rows.map((o) => (
        <tr key={o.id}>
          <td><strong>{o.ref}</strong><br /><span className="muted">{new Date(o.created_at).toLocaleString('en-NG')}</span></td>
          <td>{o.customer_name}<br /><a href={`tel:${o.phone}`}>{o.phone}</a>{o.email ? <><br /><span className="muted">{o.email}</span></> : null}</td>
          <td>{o.items.map((i) => <div key={i.name}>{i.name} × {i.qty}</div>)}</td>
          <td style={{ fontVariantNumeric: 'tabular-nums' }}>{naira(o.total)}</td>
          <td>{o.payment_method}<br /><span className="muted">{o.delivery_method}{o.address ? `: ${o.address}` : ''}</span></td>
          <td><select className="input" style={{ minWidth: 140 }} value={o.status} aria-label={`Status for ${o.ref}`} onChange={async (e) => { await api(`/admin/orders/${o.id}`, { method: 'PATCH', body: { status: e.target.value } }); load(); }}>{ORDER_STATUS.map((s) => <option key={s}>{s}</option>)}</select></td>
        </tr>))}</tbody>
    </table></div>
  );
}

const REQ_STATUS = ['new', 'contacted', 'in_progress', 'done', 'closed'];
const TYPE = { repair: 'Repair', starlink: 'Starlink', custom_pc: 'Custom PC' };
function Requests() {
  const [rows, setRows] = useState(null);
  const load = () => api('/admin/requests').then(setRows);
  useEffect(() => { load(); }, []);
  if (!rows) return <p className="muted">Loading…</p>;
  if (!rows.length) return <p className="muted">No requests yet.</p>;
  return (
    <div className="table-scroll"><table>
      <thead><tr><th>Ref</th><th>Type</th><th>Customer</th><th>Details</th><th>Status</th></tr></thead>
      <tbody>{rows.map((r) => (
        <tr key={r.id}>
          <td><strong>{r.ref}</strong><br /><span className="muted">{new Date(r.created_at).toLocaleString('en-NG')}</span></td>
          <td>{TYPE[r.type]}</td>
          <td>{r.name}<br /><a href={`https://wa.me/${r.phone.replace(/\D/g, '').replace(/^0/, '234')}`}>{r.phone}</a><br /><span className="muted">via {r.channel}{r.email ? ` · ${r.email}` : ''}</span></td>
          <td style={{ maxWidth: 360 }}>{Object.entries(r.details).filter(([, v]) => v && (!Array.isArray(v) || v.length)).map(([k, v]) => <div key={k}><span className="muted">{k}:</span> {Array.isArray(v) ? v.join(', ') : String(v)}</div>)}</td>
          <td><select className="input" style={{ minWidth: 140 }} value={r.status} aria-label={`Status for ${r.ref}`} onChange={async (e) => { await api(`/admin/requests/${r.id}`, { method: 'PATCH', body: { status: e.target.value } }); load(); }}>{REQ_STATUS.map((s) => <option key={s}>{s}</option>)}</select></td>
        </tr>))}</tbody>
    </table></div>
  );
}

const EMPTY = { name: '', brand: '', category: 'phones', condition: 'new', storage: '', price: '', oldPrice: '', stock: 1, imageUrl: '', description: '', specs: '', featured: false, deal: false, active: true };
function ProductForm({ initial, cats, onDone }) {
  const [p, setP] = useState(initial);
  const [error, setError] = useState('');
  const set = (k) => (e) => setP({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <form className="panel" style={{ marginBottom: 20 }} onSubmit={async (e) => {
      e.preventDefault(); setError('');
      const body = { ...p, price: p.price === '' ? null : Number(p.price), oldPrice: p.oldPrice === '' ? null : Number(p.oldPrice), stock: Number(p.stock || 0) };
      try { await api(p.id ? `/admin/products/${p.id}` : '/admin/products', { method: p.id ? 'PUT' : 'POST', body }); onDone(); } catch (err) { setError(err.message); }
    }}>
      <h2 style={{ fontSize: 22 }}>{p.id ? 'Edit product' : 'Add product'}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: '0 14px' }}>
        <Field label="Name" id="p-name"><input className="input" id="p-name" value={p.name} onChange={set('name')} required /></Field>
        <Field label="Brand" id="p-brand"><input className="input" id="p-brand" value={p.brand} onChange={set('brand')} /></Field>
        <Field label="Category" id="p-cat"><select className="input" id="p-cat" value={p.category} onChange={set('category')}>{cats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></Field>
        <Field label="Condition" id="p-cond"><select className="input" id="p-cond" value={p.condition} onChange={set('condition')}><option value="new">New</option><option value="pre-owned">Pre-owned</option></select></Field>
        <Field label="Storage" id="p-sto"><input className="input" id="p-sto" value={p.storage} onChange={set('storage')} placeholder="e.g. 256GB" /></Field>
        <Field label="Price (₦, blank = ask for price)" id="p-price"><input className="input" id="p-price" inputMode="numeric" value={p.price ?? ''} onChange={set('price')} /></Field>
        <Field label="Old price (₦, optional)" id="p-old"><input className="input" id="p-old" inputMode="numeric" value={p.oldPrice ?? ''} onChange={set('oldPrice')} /></Field>
        <Field label="Stock" id="p-stock"><input className="input" id="p-stock" inputMode="numeric" value={p.stock} onChange={set('stock')} /></Field>
      </div>
      <Field label="Image URL" id="p-img" hint="Upload the photo to the site's assets folder in File Manager, then paste its address here (starts with https:// or /assets/)."><input className="input" id="p-img" value={p.imageUrl || ''} onChange={set('imageUrl')} /></Field>
      <Field label="Description" id="p-desc"><textarea className="input" id="p-desc" rows={2} value={p.description || ''} onChange={set('description')} /></Field>
      <Field label="Specs, one per line as Label: value" id="p-specs"><textarea className="input" id="p-specs" rows={3} value={p.specs || ''} onChange={set('specs')} placeholder={'Display: 6.7" OLED\nBattery health: 89%'} /></Field>
      <div className="row" style={{ marginTop: 14 }}>
        <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={p.featured} onChange={set('featured')} /> Featured</label>
        <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={p.deal} onChange={set('deal')} /> Deal</label>
        <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={p.active} onChange={set('active')} /> Visible in shop</label>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="row" style={{ marginTop: 18 }}><button className="btn btn-amber">Save</button><button type="button" className="btn btn-ghost" onClick={onDone}>Cancel</button></div>
    </form>
  );
}

function Products() {
  const [rows, setRows] = useState(null);
  const [cats, setCats] = useState([]);
  const [editing, setEditing] = useState(null);
  const load = () => api('/admin/products').then(setRows);
  useEffect(() => { load(); api('/categories').then(setCats); }, []);
  if (!rows) return <p className="muted">Loading…</p>;
  return (
    <>
      {editing ? <ProductForm initial={editing} cats={cats} onDone={() => { setEditing(null); load(); }} /> : <button className="btn btn-amber" style={{ marginBottom: 18 }} onClick={() => setEditing(EMPTY)}>Add product</button>}
      <div className="table-scroll"><table>
        <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Flags</th><th /></tr></thead>
        <tbody>{rows.map((p) => (
          <tr key={p.id} style={{ opacity: p.active ? 1 : 0.5 }}>
            <td><strong>{p.name}</strong> {p.storage}<br /><span className="muted">{p.brand} · {p.condition}</span></td>
            <td>{p.category.name}</td>
            <td style={{ fontVariantNumeric: 'tabular-nums' }}>{p.price === null ? <span className="muted">Ask</span> : naira(p.price)}</td>
            <td>{p.stock}</td>
            <td>{[p.featured && 'Featured', p.deal && 'Deal', !p.active && 'Hidden'].filter(Boolean).join(', ')}</td>
            <td><button className="btn btn-ghost btn-sm" onClick={() => { setEditing({ ...p, category: p.category.slug, specs: p.specs.map((s) => (s.label ? `${s.label}: ${s.value}` : s.value)).join('\n') }); window.scrollTo({ top: 0 }); }}>Edit</button></td>
          </tr>))}</tbody>
      </table></div>
    </>
  );
}

function Settings() {
  const [s, setS] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { api('/admin/settings').then(setS); }, []);
  if (!s) return <p className="muted">Loading…</p>;
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value });
  return (
    <form className="panel" style={{ maxWidth: 680 }} onSubmit={async (e) => { e.preventDefault(); setMsg(''); try { await api('/admin/settings', { method: 'PUT', body: s }); setMsg('Saved'); } catch (err) { setMsg(err.message); } }}>
      <Field label="Delivery fee (₦)" id="s-fee"><input className="input" id="s-fee" inputMode="numeric" value={s.delivery_fee || '0'} onChange={set('delivery_fee')} /></Field>
      <Field label="Delivery times and fees (shown in FAQ)" id="s-del"><textarea className="input" id="s-del" rows={2} value={s.delivery_info || ''} onChange={set('delivery_info')} /></Field>
      <Field label="Returns policy" id="s-ret"><textarea className="input" id="s-ret" rows={2} value={s.returns_policy || ''} onChange={set('returns_policy')} /></Field>
      <Field label="Shop address" id="s-addr"><input className="input" id="s-addr" value={s.shop_address || ''} onChange={set('shop_address')} /></Field>
      <div className="row" style={{ marginTop: 18 }}><button className="btn btn-amber">Save settings</button>{msg && <span className="muted">{msg}</span>}</div>
    </form>
  );
}

export default function Admin() {
  const [me, setMe] = useState(undefined);
  const [tab, setTab] = useState('orders');
  useEffect(() => { api('/auth/me').then(setMe, () => setMe(null)); }, []);
  if (me === undefined) return <main className="wrap" style={{ paddingTop: 48 }}><p className="muted">Loading…</p></main>;
  if (!me) return <Login onIn={setMe} />;
  const TABS = [['orders', 'Orders'], ['requests', 'Requests'], ['products', 'Products'], ['settings', 'Settings']];
  return (
    <main className="wrap admin" style={{ paddingTop: 28 }}>
      <div className="between" style={{ marginBottom: 20, alignItems: 'center' }}>
        <h1 style={{ fontSize: 34 }}>Admin</h1>
        <div className="row"><span className="muted" style={{ fontSize: 14 }}>{me.email}</span><button className="btn btn-ghost btn-sm" onClick={async () => { await api('/auth/logout', { method: 'POST' }); setMe(null); }}>Sign out</button></div>
      </div>
      <div className="chips" style={{ margin: '0 0 22px' }}>{TABS.map(([k, l]) => <button key={k} className={`chip${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === 'orders' && <Orders />}
      {tab === 'requests' && <Requests />}
      {tab === 'products' && <Products />}
      {tab === 'settings' && <Settings />}
    </main>
  );
}
