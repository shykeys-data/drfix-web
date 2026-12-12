import { useState } from 'react';
import { Link, api, cartApi, naira, navigate, useCart, useConfig } from '../lib.js';
import { Empty, Field } from '../ui.jsx';

export default function Cart() {
  const cfg = useConfig();
  const items = useCart();
  const [delivery, setDelivery] = useState('deliver');
  const [payment, setPayment] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const cardOn = Boolean(cfg && cfg.cardPayments);
  const pay = payment || (cardOn ? 'card' : 'transfer');
  const subtotal = items.reduce((s, i) => s + (i.price || 0) * i.qty, 0);
  const fee = delivery === 'deliver' ? (cfg ? cfg.deliveryFee : 0) : 0;
  const count = items.reduce((s, i) => s + i.qty, 0);

  async function submit(e) {
    e.preventDefault();
    setError('');
    const f = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const res = await api('/orders', {
        method: 'POST',
        body: {
          items: items.map((i) => ({ id: i.id, qty: i.qty })),
          name: f.get('name'), phone: f.get('phone'), email: f.get('email') || undefined,
          delivery, address: delivery === 'deliver' ? f.get('address') : undefined,
          payment: pay
        }
      });
      cartApi.clear();
      if (res.authorizationUrl) { window.location.assign(res.authorizationUrl); return; }
      navigate(`/order/${res.ref}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  if (!items.length) {
    return <main className="wrap" style={{ paddingTop: 48 }}><Empty title="Your cart is empty"><Link to="/shop">Browse the shop</Link></Empty></main>;
  }

  return (
    <main className="wrap" style={{ paddingTop: 32 }}>
      <h1 style={{ fontSize: 'clamp(34px,5vw,48px)', fontWeight: 700, marginBottom: 24 }}>Cart <span className="muted" style={{ fontWeight: 500 }}>· {count} {count === 1 ? 'item' : 'items'}</span></h1>
      <form onSubmit={submit} style={{ display: 'flex', flexWrap: 'wrap', gap: 26, alignItems: 'flex-start' }}>
        <div style={{ flex: '999 1 540px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="panel">
            <h2 style={{ fontSize: 22, marginBottom: 6 }}>Items</h2>
            {items.map((i) => (
              <div key={i.id} style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '14px 0', borderTop: '1px solid rgba(255,255,255,.07)', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 160 }}>
                  <Link to={`/product/${i.slug}`} style={{ color: '#F5F5F6', fontWeight: 600, overflowWrap: 'anywhere' }}>{i.name}</Link>
                  <div className="muted" style={{ fontSize: 13 }}>{i.condition === 'pre-owned' ? 'Pre-owned · 1-month warranty' : 'New'}</div>
                  <button type="button" onClick={() => cartApi.remove(i.id)} style={{ border: 0, background: 'none', color: '#A3A3A9', textDecoration: 'underline', padding: '6px 0', fontSize: 13 }}>Remove</button>
                </div>
                <div className="qty"><button type="button" aria-label="Decrease quantity" onClick={() => cartApi.setQty(i.id, i.qty - 1)}>−</button><span>{i.qty}</span><button type="button" aria-label="Increase quantity" onClick={() => cartApi.setQty(i.id, i.qty + 1)}>+</button></div>
                <div className="price" style={{ fontSize: 18, minWidth: 110, textAlign: 'right' }}>{naira(i.price * i.qty)}</div>
              </div>
            ))}
          </section>

          <section className="panel">
            <h2 style={{ fontSize: 22, marginBottom: 14 }}>Delivery</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10 }}>
              <button type="button" className={`opt${delivery === 'deliver' ? ' on' : ''}`} aria-pressed={delivery === 'deliver'} onClick={() => setDelivery('deliver')}><strong>Deliver</strong><small>Anywhere in Nigeria</small></button>
              <button type="button" className={`opt${delivery === 'collect' ? ' on' : ''}`} aria-pressed={delivery === 'collect'} onClick={() => setDelivery('collect')}><strong>Collect in store</strong><small>Mon–Sat, 9am–6pm · Free</small></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: '0 14px' }}>
              <Field label="Full name" id="name"><input className="input" id="name" name="name" autoComplete="name" required minLength={2} maxLength={120} /></Field>
              <Field label="Phone number" id="phone"><input className="input" id="phone" name="phone" type="tel" autoComplete="tel" placeholder="+234" required /></Field>
            </div>
            <Field label={pay === 'card' ? 'Email (for your Paystack receipt)' : 'Email (optional)'} id="email"><input className="input" id="email" name="email" type="email" autoComplete="email" required={pay === 'card'} /></Field>
            {delivery === 'deliver' && <Field label="Delivery address" id="address"><textarea className="input" id="address" name="address" rows={2} autoComplete="street-address" placeholder="House number, street, city, state" required minLength={8} /></Field>}
          </section>

          <section className="panel">
            <h2 style={{ fontSize: 22, marginBottom: 14 }}>Payment</h2>
            <div role="radiogroup" aria-label="Payment method" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {cardOn && <button type="button" role="radio" aria-checked={pay === 'card'} className={`opt${pay === 'card' ? ' on' : ''}`} onClick={() => setPayment('card')}><strong>Card</strong><small>Visa, Mastercard, Verve via Paystack</small></button>}
              <button type="button" role="radio" aria-checked={pay === 'transfer'} className={`opt${pay === 'transfer' ? ' on' : ''}`} onClick={() => setPayment('transfer')}><strong>Bank transfer</strong><small>We show our account details after you place the order</small></button>
            </div>
          </section>
        </div>

        <aside style={{ flex: '1 1 300px', minWidth: 0, position: 'sticky', top: 140 }}>
          <div className="shell" style={{ borderRadius: 30, padding: 7 }}><div className="core" style={{ borderRadius: 24, padding: 24 }}>
            <h2 style={{ fontSize: 22, marginBottom: 14 }}>Order summary</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontVariantNumeric: 'tabular-nums' }}>
              <div className="between" style={{ alignItems: 'center' }}><span className="muted">Items ({count})</span><span>{naira(subtotal)}</span></div>
              <div className="between" style={{ alignItems: 'center' }}><span className="muted">Delivery</span><span>{delivery === 'collect' ? 'Free' : fee ? naira(fee) : 'Confirmed after order'}</span></div>
              <div className="between" style={{ alignItems: 'center', paddingTop: 12, borderTop: '1px solid rgba(255,255,255,.08)', fontWeight: 700, fontSize: 20 }}><span>Total</span><span style={{ color: '#FCB040' }}>{naira(subtotal + fee)}</span></div>
            </div>
            {error && <div className="error" role="alert">{error}</div>}
            <button className="btn btn-amber btn-block" type="submit" disabled={busy} style={{ marginTop: 18 }}>{busy ? 'Placing order…' : pay === 'card' ? `Pay ${naira(subtotal + fee)}` : 'Place order'}</button>
            <p className="muted" style={{ fontSize: 13, margin: '14px 0 0' }}>Pre-owned devices include a 1-month DrFix warranty. {(cfg && cfg.returnsPolicy) || ''}</p>
          </div></div>
        </aside>
      </form>
    </main>
  );
}
