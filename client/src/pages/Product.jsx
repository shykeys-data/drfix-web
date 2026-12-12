import { useState } from 'react';
import { Link, cartApi, naira, showToast, useApi, useConfig, waLink } from '../lib.js';
import { ConditionTag, Empty, Icon, Thumb } from '../ui.jsx';

export default function Product({ slug }) {
  const cfg = useConfig();
  const { data: p, error, loading } = useApi(`/products/${encodeURIComponent(slug)}`);
  const [qty, setQty] = useState(1);

  if (loading) return <main className="wrap" style={{ paddingTop: 48 }}><p className="muted">Loading…</p></main>;
  if (error || !p) return <main className="wrap" style={{ paddingTop: 48 }}><Empty title="Product not found"><Link to="/shop">Back to the shop</Link></Empty></main>;

  const full = [p.name, p.storage].filter(Boolean).join(' ');
  const max = Math.min(Math.max(p.stock, 1), 20);

  return (
    <main className="wrap" style={{ paddingTop: 28 }}>
      <nav aria-label="Breadcrumb" className="muted" style={{ fontSize: 14, marginBottom: 20 }}>
        <Link to="/" style={{ color: '#A3A3A9' }}>Home</Link> / <Link to={`/shop?category=${p.category.slug}`} style={{ color: '#A3A3A9' }}>{p.category.name}</Link> / <span style={{ color: '#F5F5F6' }}>{full}</span>
      </nav>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 44, alignItems: 'flex-start' }}>
        <div className="shell" style={{ flex: '1 1 420px', minWidth: 0, borderRadius: 30 }}><div className="core" style={{ borderRadius: 24 }}><Thumb p={p} size={120} /></div></div>
        <div style={{ flex: '1 1 420px', minWidth: 0 }}>
          <ConditionTag p={p} />
          <h1 style={{ fontSize: 'clamp(32px,4.5vw,46px)', lineHeight: 1.05, margin: '14px 0 8px', fontWeight: 700 }}>{full}</h1>
          <div>
            {p.price !== null ? <span className="price" style={{ fontSize: 32, color: '#FCB040' }}>{naira(p.price)}</span> : <span className="muted" style={{ fontSize: 18 }}>Price on request</span>}
            {p.oldPrice && p.price !== null ? <span className="old" style={{ fontSize: 16 }}>{naira(p.oldPrice)}</span> : null}
          </div>
          <p className="muted" style={{ fontSize: 14, margin: '6px 0 0' }}>{p.inStock ? (p.stock <= 3 ? `Only ${p.stock} left` : 'In stock') : 'Out of stock'}</p>

          <div className="row" style={{ marginTop: 24 }}>
            {p.price !== null && p.inStock && (
              <>
                <div className="qty"><button type="button" aria-label="Decrease quantity" onClick={() => setQty(Math.max(1, qty - 1))}>−</button><span>{qty}</span><button type="button" aria-label="Increase quantity" onClick={() => setQty(Math.min(max, qty + 1))}>+</button></div>
                <button type="button" className="btn btn-amber" style={{ flex: '1 1 180px' }} onClick={() => { cartApi.add(p, qty); showToast({ title: full, text: 'added', action: { to: '/cart', label: 'Checkout' } }); }}>Add to cart</button>
              </>
            )}
          </div>
          <a className="btn btn-ghost btn-block" style={{ marginTop: 12 }} href={waLink(cfg && cfg.whatsapp, `Hi DrFix, is the ${full} available?`)}>{Icon.chat} Ask about this on WhatsApp</a>

          <div className="panel" style={{ marginTop: 24, padding: '6px 22px' }}>
            {p.condition === 'pre-owned' && <div style={{ padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,.07)' }}><strong>1-month DrFix warranty</strong><div className="muted" style={{ fontSize: 14 }}>Covers faults not caused by damage or water.</div></div>}
            <div style={{ padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,.07)' }}><strong>Delivery nationwide, or collect in store</strong><div className="muted" style={{ fontSize: 14 }}>Delivery fee shows at checkout.</div></div>
            <div style={{ padding: '14px 0' }}><strong>Pay by card or bank transfer</strong><div className="muted" style={{ fontSize: 14 }}>Card payments go through Paystack.</div></div>
          </div>

          {p.description && <p style={{ marginTop: 24, color: '#C9C9CE' }}>{p.description}</p>}
          {p.specs.length > 0 && (
            <>
              <h2 style={{ fontSize: 22, margin: '24px 0 12px' }}>Specs</h2>
              <dl style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.6fr)', gap: '10px 14px', margin: 0, fontSize: 15 }}>
                {p.specs.map((s, i) => [<dt key={`t${i}`} className="muted">{s.label}</dt>, <dd key={`d${i}`} style={{ margin: 0 }}>{s.value}</dd>])}
              </dl>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
