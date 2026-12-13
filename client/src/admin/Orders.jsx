import { useState } from 'react';
import { api } from '../lib.js';
import {
  Badge, Card, EmptyState, ErrorNote, ExportLink, Link, Loading, Modal, PageHead, Pager, SearchInput, Select,
  ago, int, label, naira, qs, useAdmin, useFilters, useSubmit, waLink, when, day
} from './kit.jsx';

const STATUS_FILTERS = [['', 'All orders'], ['open', 'Open'], ['pending', 'Awaiting payment'], ['to_fulfil', 'To pack and send'], ['shipped', 'Shipped'], ['completed', 'Completed'], ['cancelled', 'Cancelled']];

export function Orders() {
  const [f, set] = useFilters({ status: '', q: '', payment: '', attention: '', from: '', to: '', page: '1' });
  const query = qs({ status: f.status, q: f.q, payment: f.payment, attention: f.attention, from: f.from, to: f.to });
  const { data, error, reload, loading } = useAdmin(`/admin/orders${qs({ ...Object.fromEntries(new URLSearchParams(query)), page: f.page })}`);
  return (
    <>
      <PageHead title="Orders" sub="Confirm payments, pack and send, and keep customers updated.">
        <ExportLink href={`/admin/reports/export/orders.csv${query}`} />
      </PageHead>
      <div className="ad-tabs" role="tablist" aria-label="Order status">
        {STATUS_FILTERS.map(([v, l]) => (
          <button key={v} role="tab" aria-selected={f.status === v && !f.attention} type="button" className={`chip${f.status === v && !f.attention ? ' on' : ''}`} onClick={() => set({ status: v, attention: '' })}>{l}</button>
        ))}
        <button role="tab" aria-selected={f.attention === '1'} type="button" className={`chip${f.attention === '1' ? ' on' : ''}`} onClick={() => set({ attention: f.attention === '1' ? '' : '1', status: '' })}>Needs attention</button>
      </div>
      <div className="ad-toolbar">
        <SearchInput value={f.q} onChange={(q) => set({ q })} placeholder="Search ref, name, phone or email" />
        <Select label="Payment method" value={f.payment} onChange={(payment) => set({ payment })} options={[['', 'Any payment'], ['transfer', 'Bank transfer'], ['card', 'Card']]} />
        <label className="ad-date"><span className="muted">From</span><input className="input" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} /></label>
        <label className="ad-date"><span className="muted">To</span><input className="input" type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} /></label>
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {!data ? <Loading /> : !data.rows.length ? <EmptyState title="No orders match">Try another filter or clear the search.</EmptyState> : (
        <Card pad={false}>
          <div className="table-scroll">
            <table className="ad-table" aria-busy={loading}>
              <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th className="num">Total</th><th>Payment</th><th>Status</th></tr></thead>
              <tbody>
                {data.rows.map((o) => (
                  <tr key={o.id} className="ad-row-link" onClick={(e) => { if (!e.target.closest('a')) e.currentTarget.querySelector('a').click(); }}>
                    <td><Link to={`/admin/orders/${o.id}`}><strong>{o.ref}</strong></Link><div className="muted small">{ago(o.createdAt)}</div></td>
                    <td>{o.customer}<div className="muted small">{o.phone}</div></td>
                    <td className="ad-clip">{o.items.map((i) => `${i.name} × ${i.qty}`).join(', ')}</td>
                    <td className="num">{naira(o.total)}</td>
                    <td>{o.payment === 'transfer' ? 'Transfer' : 'Card'}<div className="muted small">{o.delivery === 'deliver' ? 'Delivery' : 'Pickup'}</div></td>
                    <td><Badge status={o.status} />{o.attention && <span className="ad-flag" title="Needs attention">!</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={(p) => set({ page: String(p) })} />}
    </>
  );
}

const NEXT_LABEL = { paid: 'Confirm payment received', processing: 'Start processing', shipped: 'Mark as shipped', completed: 'Mark as completed', cancelled: 'Cancel order' };

function customerMessage(o) {
  const first = o.customer.name.split(' ')[0];
  const lines = {
    pending: o.payment === 'transfer' ? `Hi ${first}, thanks for your DrFix order ${o.ref} (${naira(o.total)}). Please send the bank transfer and reply here once done so we can confirm it.` : `Hi ${first}, we noticed your DrFix order ${o.ref} hasn't been paid yet. Need any help?`,
    paid: `Hi ${first}, we've received payment for your DrFix order ${o.ref}. We're getting it ready now.`,
    processing: `Hi ${first}, your DrFix order ${o.ref} is being prepared.`,
    shipped: `Hi ${first}, your DrFix order ${o.ref} is on its way.`,
    completed: `Hi ${first}, thank you for shopping with DrFix. Your order ${o.ref} is complete. Any questions, just reply here.`,
    cancelled: `Hi ${first}, your DrFix order ${o.ref} has been cancelled. Reply here if you have any questions.`
  };
  return lines[o.status] || '';
}

function StatusModal({ order, to, onClose, onDone }) {
  const [note, setNote] = useState('');
  const s = useSubmit(async () => { const r = await api(`/admin/orders/${order.id}/status`, { method: 'POST', body: { status: to, note: note || undefined } }); onDone(r.order, r.short); });
  const warn = to === 'cancelled' && order.status !== 'pending'
    ? 'This order was paid. Its items go back into stock. Refund the customer separately (Paystack dashboard or bank transfer).'
    : to === 'paid' ? `Only confirm once ${naira(order.total)} has arrived in the DrFix account. Items are taken out of stock now.` : null;
  return (
    <Modal title={NEXT_LABEL[to]} onClose={onClose}>
      {warn && <div className={`ad-alert tone-${to === 'cancelled' ? 'red' : 'amber'}`}>{warn}</div>}
      <label className="lbl" htmlFor="st-note">Note for the order history (optional)</label>
      <textarea id="st-note" className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={to === 'shipped' ? 'e.g. Sent with GIG Logistics, waybill 123456' : to === 'paid' ? 'e.g. Seen on GTBank statement, 13 Dec' : ''} />
      {s.error && <div className="error" role="alert">{s.error}</div>}
      <div className="ad-modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>Back</button>
        <button type="button" className={`btn ${to === 'cancelled' ? 'btn-danger' : 'btn-amber'}`} disabled={s.busy} onClick={() => s.run()}>{s.busy ? 'Saving…' : NEXT_LABEL[to]}</button>
      </div>
    </Modal>
  );
}

export function OrderDetail({ id, me }) {
  const { data: o, error, reload, setData } = useAdmin(`/admin/orders/${id}`);
  const [action, setAction] = useState(null);
  const [note, setNote] = useState('');
  const [notice, setNotice] = useState('');
  const canManage = me.perms.includes('orders.manage');
  const addNote = useSubmit(async () => { const r = await api(`/admin/orders/${id}/note`, { method: 'POST', body: { note } }); setData(r.order); setNote(''); });
  const resolve = useSubmit(async () => { const r = await api(`/admin/orders/${id}/resolve`, { method: 'POST', body: {} }); setData(r.order); });
  if (error && !o) return <ErrorNote error={error} onRetry={reload} />;
  if (!o) return <Loading />;
  const msg = customerMessage(o);
  const rest = o.cost !== undefined ? 2 : 1;
  return (
    <>
      <PageHead title={`Order ${o.ref}`} sub={`Placed ${when(o.createdAt)}`} back={{ to: '/admin/orders', label: 'Orders' }}>
        <Badge status={o.status} />
        <Link className="btn btn-ghost btn-sm" to={`/admin/orders/${o.id}/invoice`}>Invoice</Link>
      </PageHead>
      {notice && <div className="ad-alert tone-amber" role="status">{notice}</div>}
      {o.attention && (
        <div className="ad-alert tone-red" role="alert">
          <div><strong>Needs attention.</strong> {o.attentionReason}</div>
          {canManage && <button type="button" className="btn btn-ghost btn-sm" disabled={resolve.busy} onClick={() => resolve.run()}>Mark resolved</button>}
        </div>
      )}
      {canManage && o.next.length > 0 && (
        <div className="ad-actions-bar">
          {o.next.filter((s) => s !== 'cancelled').map((s) => <button key={s} type="button" className="btn btn-amber btn-sm" onClick={() => setAction(s)}>{NEXT_LABEL[s]}</button>)}
          {o.next.includes('cancelled') && (o.status === 'pending' || me.perms.includes('orders.cancel_paid')) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAction('cancelled')}>Cancel order</button>}
        </div>
      )}
      <div className="ad-grid-2 ad-detail">
        <Card title="Items" className="span-2" pad={false}>
          <div className="table-scroll">
            <table className="ad-table">
              <thead><tr><th>Item</th><th className="num">Price</th><th className="num">Qty</th><th className="num">Total</th>{o.cost !== undefined && <th className="num">Cost</th>}<th className="num">Stock now</th></tr></thead>
              <tbody>
                {o.items.map((i) => (
                  <tr key={i.id}>
                    <td><Link to={`/admin/products/${i.productId}`}>{i.name}</Link>{i.sku && <div className="muted small">{i.sku}</div>}</td>
                    <td className="num">{naira(i.unitPrice)}</td><td className="num">{i.qty}</td><td className="num">{naira(i.lineTotal)}</td>
                    {o.cost !== undefined && <td className="num">{i.unitCost === null || i.unitCost === undefined ? '—' : naira(i.unitCost * i.qty)}</td>}
                    <td className="num">{i.stockNow ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><td colSpan={3}>Subtotal</td><td className="num">{naira(o.subtotal)}</td><td colSpan={rest} /></tr>
                <tr><td colSpan={3}>Delivery</td><td className="num">{naira(o.deliveryFee)}</td><td colSpan={rest} /></tr>
                <tr className="ad-total"><td colSpan={3}>Total</td><td className="num">{naira(o.total)}</td><td colSpan={rest} /></tr>
                {o.profit !== undefined && <tr><td colSpan={3} className="tone-green">Profit on items</td><td className="num tone-green">{naira(o.profit)}</td><td colSpan={rest} /></tr>}
              </tfoot>
            </table>
          </div>
        </Card>

        <Card title="Customer" action={<Link className="ad-link" to={`/admin/customers/${encodeURIComponent(o.customer.phone)}`}>{o.customer.orders} order{o.customer.orders === 1 ? '' : 's'}</Link>}>
          <p className="ad-kv"><strong>{o.customer.name}</strong></p>
          <p className="ad-kv"><a href={`tel:${o.customer.phone}`}>{o.customer.phone}</a>{o.customer.email && <> · <a href={`mailto:${o.customer.email}`}>{o.customer.email}</a></>}</p>
          <p className="ad-kv muted">Lifetime spend {naira(o.customer.spend)}</p>
          <div className="row" style={{ marginTop: 12 }}>
            <a className="btn btn-amber btn-sm" href={waLink(o.customer.phone, msg)} target="_blank" rel="noopener">Message on WhatsApp</a>
            {o.customer.email && <a className="btn btn-ghost btn-sm" href={`mailto:${o.customer.email}?subject=${encodeURIComponent(`Your DrFix order ${o.ref}`)}&body=${encodeURIComponent(msg)}`}>Email</a>}
          </div>
        </Card>

        <Card title="Delivery and payment">
          <p className="ad-kv"><span className="muted">Delivery</span> {o.delivery === 'deliver' ? 'Deliver to customer' : 'Collect in store'}</p>
          {o.address && <p className="ad-kv">{o.address}</p>}
          <p className="ad-kv"><span className="muted">Payment</span> {o.payment === 'transfer' ? 'Bank transfer' : 'Card (Paystack)'}</p>
          {o.paidAt && <p className="ad-kv"><span className="muted">Paid</span> {when(o.paidAt)}</p>}
          {o.paystackReference && <p className="ad-kv"><span className="muted">Paystack ref</span> <code>{o.paystackReference}</code></p>}
          {o.payments.map((p) => <p key={`${p.event}${p.at}`} className="ad-kv muted small">{p.event}: {label(p.outcome)}{p.amount ? ` · ${naira(p.amount)}` : ''} · {when(p.at)}</p>)}
        </Card>

        <Card title="History" className="span-2">
          <ol className="ad-timeline">
            {o.events.map((e) => (
              <li key={e.id} className={`t-${e.type}`}>
                <div><strong>{e.type === 'status' ? label(e.status) : e.type === 'note' ? 'Note' : e.type === 'alert' ? 'Alert' : 'Resolved'}</strong>{e.note && <> · {e.note}</>}</div>
                <div className="muted small">{when(e.at)}{e.by ? ` · ${e.by}` : ''}</div>
              </li>
            ))}
          </ol>
          {canManage && (
            <form className="ad-note-form" onSubmit={(e) => { e.preventDefault(); if (note.trim()) addNote.run(); }}>
              <label className="sr-only" htmlFor="o-note">Add a note</label>
              <input id="o-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note (only staff can see it)" maxLength={1000} />
              <button className="btn btn-ghost btn-sm" disabled={addNote.busy || !note.trim()}>Add note</button>
            </form>
          )}
          {addNote.error && <div className="error">{addNote.error}</div>}
        </Card>
      </div>
      {action && (
        <StatusModal order={o} to={action} onClose={() => setAction(null)} onDone={(next, short) => {
          setData(next); setAction(null);
          setNotice(short && short.length ? `Payment recorded, but there wasn't enough stock for: ${short.join(', ')}. The order is flagged.` : '');
        }} />
      )}
    </>
  );
}

// Printable invoice / packing slip. Opens without the back-office chrome; use the browser's Print (or Save as PDF).
export function OrderInvoice({ id }) {
  const { data: o, error } = useAdmin(`/admin/orders/${id}`);
  if (error) return <main className="ad-invoice"><ErrorNote error={error} /></main>;
  if (!o) return <main className="ad-invoice"><Loading /></main>;
  return (
    <main className="ad-invoice">
      <div className="ad-invoice-bar no-print">
        <Link to={`/admin/orders/${o.id}`} className="btn btn-ghost btn-sm">← Back to order</Link>
        <button type="button" className="btn btn-amber btn-sm" onClick={() => window.print()}>Print or save as PDF</button>
      </div>
      <article className="inv">
        <header className="inv-head">
          <div><img src="/assets/logo.png" alt="DrFix" width="96" height="54" className="inv-logo" /><p>{o.shop.address && !/^\[/.test(o.shop.address) ? o.shop.address : 'Lagos, Nigeria'}<br />{o.shop.email} · +{o.shop.whatsapp}</p></div>
          <div className="inv-meta"><h1>{o.status === 'pending' ? 'Pro forma invoice' : 'Invoice'}</h1><p><strong>{o.ref}</strong><br />Date: {day(o.createdAt)}{o.paidAt && <><br />Paid: {day(o.paidAt)}</>}</p></div>
        </header>
        <section className="inv-to">
          <div><h2>Bill to</h2><p>{o.customer.name}<br />{o.customer.phone}{o.customer.email && <><br />{o.customer.email}</>}</p></div>
          <div><h2>{o.delivery === 'deliver' ? 'Deliver to' : 'Collection'}</h2><p>{o.delivery === 'deliver' ? o.address : 'Collect in store'}</p></div>
        </section>
        <table className="inv-table">
          <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Amount</th></tr></thead>
          <tbody>{o.items.map((i) => <tr key={i.id}><td>{i.name}{i.sku && <small> · {i.sku}</small>}</td><td className="num">{i.qty}</td><td className="num">{naira(i.unitPrice)}</td><td className="num">{naira(i.lineTotal)}</td></tr>)}</tbody>
          <tfoot>
            <tr><td colSpan={3}>Subtotal</td><td className="num">{naira(o.subtotal)}</td></tr>
            <tr><td colSpan={3}>Delivery</td><td className="num">{naira(o.deliveryFee)}</td></tr>
            <tr className="inv-total"><td colSpan={3}>Total</td><td className="num">{naira(o.total)}</td></tr>
          </tfoot>
        </table>
        <p className="inv-foot">{o.status === 'pending' ? 'Payment is due before dispatch.' : `Paid by ${o.payment === 'transfer' ? 'bank transfer' : 'card'}.`} Pre-owned devices carry a 1-month DrFix warranty. Thank you for shopping with DrFix.</p>
      </article>
    </main>
  );
}
