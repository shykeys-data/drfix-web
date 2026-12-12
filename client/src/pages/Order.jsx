import { useEffect, useState } from 'react';
import { Link, api, naira, useConfig, waLink } from '../lib.js';
import { Empty } from '../ui.jsx';

const LABEL = { pending: 'Waiting for payment', paid: 'Paid', processing: 'Being prepared', shipped: 'On its way', completed: 'Completed', cancelled: 'Cancelled' };

export default function Order({ code: orderRef }) {
  const cfg = useConfig();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const fromPaystack = new URLSearchParams(location.search).has('reference');
        if (fromPaystack) await api(`/payments/verify/${orderRef}`, { method: 'POST' }).catch(() => null);
        const o = await api(`/orders/${orderRef}`);
        if (alive) setOrder(o);
      } catch (e) { if (alive) setError(e.message); }
    })();
    return () => { alive = false; };
  }, [orderRef]);

  if (error) return <main className="wrap" style={{ paddingTop: 48 }}><Empty title="Order not found">{error}</Empty></main>;
  if (!order) return <main className="wrap" style={{ paddingTop: 48 }}><p className="muted">Loading your order…</p></main>;

  const paid = order.status !== 'pending' && order.status !== 'cancelled';
  return (
    <main className="wrap" style={{ paddingTop: 48, maxWidth: 680 }}>
      <div className="in" style={{ textAlign: 'center' }}>
        <div style={{ width: 84, height: 84, borderRadius: 42, margin: '0 auto', background: 'rgba(252,176,64,.14)', border: '1px solid rgba(252,176,64,.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#FCB040" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </div>
        <h1 style={{ fontSize: 40, margin: '22px 0 8px' }}>{paid ? 'Payment received' : 'Order placed'}</h1>
        <p className="muted">Order <strong style={{ color: '#F5F5F6' }}>{order.ref}</strong> · <span className="status">{LABEL[order.status]}</span></p>
      </div>

      {order.payment === 'transfer' && order.status === 'pending' && (
        <div className="panel" style={{ marginTop: 26 }}>
          <h2 style={{ fontSize: 20, marginBottom: 10 }}>Pay by bank transfer</h2>
          {order.bank && order.bank.accountNumber ? (
            <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 16px', margin: 0 }}>
              <dt className="muted">Bank</dt><dd style={{ margin: 0 }}>{order.bank.name}</dd>
              <dt className="muted">Account name</dt><dd style={{ margin: 0 }}>{order.bank.accountName}</dd>
              <dt className="muted">Account number</dt><dd style={{ margin: 0, fontWeight: 700, fontSize: 20, letterSpacing: '.04em' }}>{order.bank.accountNumber}</dd>
              <dt className="muted">Amount</dt><dd style={{ margin: 0, fontWeight: 700 }}>{naira(order.total)}</dd>
              <dt className="muted">Reference</dt><dd style={{ margin: 0 }}>{order.ref}</dd>
            </dl>
          ) : <p className="muted" style={{ margin: 0 }}>We'll send our account details on WhatsApp.</p>}
          <p className="muted" style={{ fontSize: 14, marginBottom: 0 }}>Use your order reference as the transfer description. We ship once the money arrives.</p>
        </div>
      )}

      <div className="panel" style={{ marginTop: 18 }}>
        {order.items.map((i) => (
          <div key={i.name} className="between" style={{ alignItems: 'center', padding: '8px 0' }}><span>{i.name} × {i.qty}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{naira(i.unitPrice * i.qty)}</span></div>
        ))}
        <div className="between" style={{ alignItems: 'center', paddingTop: 12, borderTop: '1px solid rgba(255,255,255,.08)', fontWeight: 700 }}><span>Total</span><span style={{ color: '#FCB040' }}>{naira(order.total)}</span></div>
      </div>

      <div className="row" style={{ justifyContent: 'center', marginTop: 26 }}>
        <a className="btn btn-amber" href={waLink(cfg && cfg.whatsapp, `Hi DrFix, I'm checking on order ${order.ref}`)}>Message us on WhatsApp</a>
        <Link to="/shop" className="btn btn-ghost">Continue shopping</Link>
      </div>
    </main>
  );
}
