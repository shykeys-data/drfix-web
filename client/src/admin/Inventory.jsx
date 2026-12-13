import { useState } from 'react';
import { api } from '../lib.js';
import { Field } from '../ui.jsx';
import {
  Badge, Card, EmptyState, ErrorNote, ExportLink, Link, Loading, Modal, PageHead, Pager, SearchInput, Select, Stat,
  ago, int, label, naira, qs, useAdmin, useFilters, useSubmit, when, daysAgo, lagosToday
} from './kit.jsx';

const REASONS = {
  restock: { label: 'Restock (new delivery)', sign: '+', help: 'Units received from a supplier.' },
  in_store_sale: { label: 'Sold in store', sign: '−', help: 'Walk-in sale not placed through the website.' },
  return: { label: 'Customer return', sign: '+', help: 'Unit returned and fit to sell again.' },
  damaged: { label: 'Damaged / lost', sign: '−', help: 'Written off. Add a short note.' },
  correction: { label: 'Stock count correction', sign: '±', help: 'Use + or − to match a physical count. Add a note.' }
};

export function StockModal({ product, costs, onClose, onDone }) {
  const [reason, setReason] = useState('restock');
  const [qty, setQty] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [note, setNote] = useState('');
  const n = Number(qty) || 0;
  const change = reason === 'correction' ? n : REASONS[reason].sign === '−' ? -Math.abs(n) : Math.abs(n);
  const after = product.stock + change;
  const s = useSubmit(async () => {
    await api('/admin/inventory/adjust', { method: 'POST', body: { productId: product.id, reason, qty: reason === 'correction' ? n : Math.abs(n), note: note || undefined, unitCost: unitCost === '' ? undefined : Number(unitCost) } });
    onDone();
  });
  return (
    <Modal title={`Adjust stock: ${product.name}`} onClose={onClose}>
      <p className="muted">Now in stock: <strong>{int(product.stock)}</strong></p>
      <Field label="Reason" id="sm-reason">
        <select id="sm-reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
          {Object.entries(REASONS).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}
        </select>
      </Field>
      <p className="muted small">{REASONS[reason].help}</p>
      <Field label={reason === 'correction' ? 'Change (e.g. -2 or 3)' : 'Quantity'} id="sm-qty">
        <input id="sm-qty" className="input" inputMode={reason === 'correction' ? 'text' : 'numeric'} value={qty} onChange={(e) => setQty(e.target.value.replace(reason === 'correction' ? /[^\d-]/g : /[^\d]/g, ''))} />
      </Field>
      {reason === 'restock' && costs && <Field label="Cost per unit (₦, optional)" id="sm-cost" hint="Updates the average cost price used for profit."><input id="sm-cost" className="input" inputMode="numeric" value={unitCost} onChange={(e) => setUnitCost(e.target.value.replace(/[^\d]/g, ''))} /></Field>}
      <Field label={['damaged', 'correction'].includes(reason) ? 'Note (required)' : 'Note (optional)'} id="sm-note"><input id="sm-note" className="input" value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} placeholder={reason === 'restock' ? 'e.g. Supplier invoice 0042' : ''} /></Field>
      {n !== 0 && <p className={after < 0 ? 'tone-red' : 'muted'}>Stock will be <strong>{int(after)}</strong>{after < 0 ? ', which is below zero' : ''}.</p>}
      {s.error && <div className="error" role="alert">{s.error}</div>}
      <div className="ad-modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-amber" disabled={s.busy || n === 0 || after < 0} onClick={() => s.run()}>{s.busy ? 'Saving…' : 'Save'}</button>
      </div>
    </Modal>
  );
}

function Levels({ me }) {
  const costs = me.perms.includes('costs');
  const [f, set] = useFilters({ filter: '', q: '', page: '1' });
  const { data, error, reload } = useAdmin(`/admin/inventory${qs({ filter: f.filter, q: f.q, page: f.page })}`);
  const [adjust, setAdjust] = useState(null);
  return (
    <>
      {data && (
        <div className="ad-stats">
          <Stat label="Units in stock" value={int(data.totals.units)} />
          <Stat label="Shelf value" value={naira(data.totals.retailValue)} hint="At selling price" />
          {costs && <Stat label="Value at cost" value={naira(data.totals.costValue)} />}
          {costs && <Stat label="Potential profit" value={naira(data.totals.potentialProfit)} tone="green" hint="Items with a price and cost price" />}
        </div>
      )}
      <div className="ad-toolbar">
        <div className="ad-tabs" style={{ margin: 0 }}>
          {[['', 'In shop'], ['low', 'Low'], ['out', 'Out of stock'], ['in', 'In stock'], ['all', 'Everything']].map(([v, l]) => <button key={v} type="button" className={`chip${f.filter === v ? ' on' : ''}`} onClick={() => set({ filter: v })}>{l}</button>)}
        </div>
        <SearchInput value={f.q} onChange={(q) => set({ q })} placeholder="Search name, brand or SKU" />
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {!data ? <Loading /> : !data.rows.length ? <EmptyState title="Nothing here">No products match this filter.</EmptyState> : (
        <Card pad={false}>
          <div className="table-scroll">
            <table className="ad-table">
              <thead><tr><th>Product</th><th className="num">In stock</th><th>Status</th><th className="num">Sold (30 days)</th><th className="num">Value</th>{costs && <th className="num">At cost</th>}<th>Last change</th><th /></tr></thead>
              <tbody>
                {data.rows.map((p) => (
                  <tr key={p.id}>
                    <td><Link to={`/admin/products/${p.id}`}><strong>{p.name}</strong></Link><div className="muted small">{[p.category, p.sku].filter(Boolean).join(' · ')}</div></td>
                    <td className="num"><strong>{int(p.stock)}</strong><div className="muted small">warn at {p.lowStockAt}</div></td>
                    <td><Badge status={p.status}>{p.status === 'ok' ? 'OK' : p.status === 'low' ? 'Low' : 'Out'}</Badge></td>
                    <td className="num">{int(p.sold30d)}</td>
                    <td className="num">{naira(p.retailValue)}</td>
                    {costs && <td className="num">{p.costValue === null ? <span className="muted" title="No cost price">—</span> : naira(p.costValue)}</td>}
                    <td className="muted small">{ago(p.lastMovement)}</td>
                    <td><button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdjust(p)}>Adjust</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={(p) => set({ page: String(p) })} />}
      {adjust && <StockModal product={adjust} costs={costs} onClose={() => setAdjust(null)} onDone={() => { setAdjust(null); reload(); }} />}
    </>
  );
}

function History({ me }) {
  const costs = me.perms.includes('costs');
  const [f, set] = useFilters({ reason: '', from: daysAgo(29), to: lagosToday(), page: '1', history: '' });
  const { data, error, reload } = useAdmin(`/admin/inventory/movements${qs({ reason: f.reason, from: f.from, to: f.to, page: f.page, productId: f.history })}`);
  return (
    <>
      <div className="ad-toolbar">
        <Select label="Reason" value={f.reason} onChange={(reason) => set({ reason })} options={[['', 'All changes'], ['sale', 'Website sales'], ['in_store_sale', 'In-store sales'], ['restock', 'Restocks'], ['return', 'Returns'], ['damaged', 'Damaged / lost'], ['correction', 'Corrections'], ['cancelled_order', 'Cancelled orders'], ['import', 'CSV imports'], ['initial', 'Opening stock']]} />
        <label className="ad-date"><span className="muted">From</span><input className="input" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} /></label>
        <label className="ad-date"><span className="muted">To</span><input className="input" type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} /></label>
        {f.history && <button type="button" className="chip on" onClick={() => set({ history: '' })}>One product only ×</button>}
        <ExportLink href={`/admin/reports/export/stock-movements.csv${qs({ from: f.from, to: f.to })}`} />
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {!data ? <Loading /> : !data.rows.length ? <EmptyState title="No stock changes in this period" /> : (
        <Card pad={false}>
          <div className="table-scroll">
            <table className="ad-table">
              <thead><tr><th>When</th><th>Product</th><th>Reason</th><th className="num">Change</th><th className="num">After</th>{costs && <th className="num">Unit cost</th>}<th>By / note</th></tr></thead>
              <tbody>
                {data.rows.map((m) => (
                  <tr key={m.id}>
                    <td className="small">{when(m.at)}</td>
                    <td><Link to={`/admin/products/${m.productId}`}>{m.product}</Link></td>
                    <td>{label(m.reason)}{m.orderRef && <> · <Link to={`/admin/orders/${m.orderId}`}>{m.orderRef}</Link></>}</td>
                    <td className={`num ${m.change > 0 ? 'tone-green' : 'tone-red'}`}><strong>{m.change > 0 ? '+' : ''}{m.change}</strong></td>
                    <td className="num">{m.balance}</td>
                    {costs && <td className="num">{m.unitCost === null ? '—' : naira(m.unitCost)}</td>}
                    <td className="small">{m.by || <span className="muted">System</span>}{m.note && <div className="muted">{m.note}</div>}</td>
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

export default function Inventory({ me }) {
  const [f, set] = useFilters({ tab: 'levels', history: '' });
  const tab = f.history ? 'history' : f.tab;
  return (
    <>
      <PageHead title="Inventory" sub="Stock levels, value and every change with its reason." />
      <div className="ad-seg" role="tablist" aria-label="Inventory view">
        <button type="button" role="tab" aria-selected={tab === 'levels'} className={tab === 'levels' ? 'on' : ''} onClick={() => set({ tab: 'levels', history: '' })}>Stock levels</button>
        <button type="button" role="tab" aria-selected={tab === 'history'} className={tab === 'history' ? 'on' : ''} onClick={() => set({ tab: 'history' })}>History</button>
      </div>
      {tab === 'history' ? <History me={me} /> : <Levels me={me} />}
    </>
  );
}
