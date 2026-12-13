import { useEffect, useRef, useState } from 'react';
import { api } from '../lib.js';
import { Field } from '../ui.jsx';
import {
  Badge, Card, EmptyState, ErrorNote, ExportLink, Link, Loading, Modal, PageHead, Pager, SearchInput, Select, Toggle,
  int, label, naira, navigate, numOrNull, qs, uploadPhoto, useAdmin, useFilters, useSubmit, when
} from './kit.jsx';
import { StockModal } from './Inventory.jsx';

function useCategories() {
  const [cats, setCats] = useState([]);
  useEffect(() => { api('/categories').then(setCats).catch(() => {}); }, []);
  return cats;
}

const FILTERS = [['', 'All'], ['active', 'In shop'], ['hidden', 'Hidden'], ['low', 'Low stock'], ['out', 'Out of stock'], ['noprice', 'No price'], ['nophoto', 'No photo']];

export function Products({ me }) {
  const cats = useCategories();
  const costs = me.perms.includes('costs');
  const canManage = me.perms.includes('products.manage');
  const [f, set] = useFilters({ q: '', category: '', filter: '', sort: '', page: '1' });
  const { data, error, reload } = useAdmin(`/admin/products${qs(f)}`);
  const [picked, setPicked] = useState(new Set());
  const [bulk, setBulk] = useState(null);
  const [importing, setImporting] = useState(false);
  const rows = data ? data.rows : [];
  const allOn = rows.length > 0 && rows.every((r) => picked.has(r.id));
  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  useEffect(() => { setPicked(new Set()); }, [f.q, f.category, f.filter, f.page]);
  return (
    <>
      <PageHead title="Products" sub="Everything listed in the shop, including hidden items.">
        <ExportLink href="/admin/reports/export/products.csv" />
        {canManage && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setImporting(true)}>Import CSV</button>}
        {canManage && <Link className="btn btn-amber btn-sm" to="/admin/products/new">Add product</Link>}
      </PageHead>
      <div className="ad-tabs">
        {[...FILTERS, ...(costs ? [['nocost', 'No cost price']] : [])].map(([v, l]) => <button key={v} type="button" className={`chip${f.filter === v ? ' on' : ''}`} onClick={() => set({ filter: v })}>{l}</button>)}
      </div>
      <div className="ad-toolbar">
        <SearchInput value={f.q} onChange={(q) => set({ q })} placeholder="Search name, brand or SKU" />
        <Select label="Category" value={f.category} onChange={(category) => set({ category })} options={[['', 'All categories'], ...cats.map((c) => [c.slug, c.name])]} />
        <Select label="Sort" value={f.sort} onChange={(sort) => set({ sort })} options={[['', 'Default'], ['newest', 'Newest'], ['updated', 'Recently edited'], ['name', 'Name'], ['price', 'Price'], ['stock', 'Stock, lowest first']]} />
      </div>
      {canManage && picked.size > 0 && (
        <div className="ad-bulk" role="region" aria-label="Bulk actions">
          <strong>{picked.size} selected</strong>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBulk('show')}>Show in shop</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBulk('hide')}>Hide</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBulk('price')}>Change price</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBulk('more')}>More…</button>
          <button type="button" className="ad-link" onClick={() => setPicked(new Set())}>Clear</button>
        </div>
      )}
      <ErrorNote error={error} onRetry={reload} />
      {!data ? <Loading /> : !rows.length ? <EmptyState title="No products match">{canManage && <Link to="/admin/products/new">Add a product</Link>}</EmptyState> : (
        <Card pad={false}>
          <div className="table-scroll">
            <table className="ad-table">
              <thead>
                <tr>
                  {canManage && <th className="ad-check"><input type="checkbox" aria-label="Select all on this page" checked={allOn} onChange={() => setPicked(allOn ? new Set() : new Set(rows.map((r) => r.id)))} /></th>}
                  <th>Product</th><th>Category</th><th className="num">Price</th>{costs && <th className="num">Cost</th>}<th className="num">Stock</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className={p.active ? '' : 'ad-dim'}>
                    {canManage && <td className="ad-check"><input type="checkbox" aria-label={`Select ${p.name}`} checked={picked.has(p.id)} onChange={() => toggle(p.id)} /></td>}
                    <td>
                      <div className="ad-prod">
                        <span className="ad-thumb">{p.imageUrl ? <img src={p.imageUrl} alt="" loading="lazy" width="44" height="44" /> : <span aria-hidden="true">—</span>}</span>
                        <span><Link to={`/admin/products/${p.id}`}><strong>{p.name}</strong> {p.storage}</Link><span className="muted small block">{[p.brand, label(p.condition), p.sku].filter(Boolean).join(' · ')}</span></span>
                      </div>
                    </td>
                    <td>{p.category.name}</td>
                    <td className="num">{p.price === null ? <span className="muted">Ask</span> : naira(p.price)}</td>
                    {costs && <td className="num">{p.costPrice === null ? <span className="muted">—</span> : naira(p.costPrice)}</td>}
                    <td className="num"><span className={p.stock <= 0 ? 'tone-red' : p.stock <= p.lowStockAt ? 'tone-amber' : ''}>{int(p.stock)}</span></td>
                    <td className="row" style={{ gap: 6 }}>{p.active ? <Badge status="completed">In shop</Badge> : <Badge status="closed">Hidden</Badge>}{p.featured && <Badge status="new">Featured</Badge>}{p.deal && <Badge status="pending">Deal</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={(p) => set({ page: String(p) })} />}
      {bulk && <BulkModal kind={bulk} ids={[...picked]} cats={cats} onClose={() => setBulk(null)} onDone={() => { setBulk(null); setPicked(new Set()); reload(); }} />}
      {importing && <ImportModal costs={costs} onClose={() => setImporting(false)} onDone={() => { setImporting(false); reload(); }} />}
    </>
  );
}

function BulkModal({ kind, ids, cats, onClose, onDone }) {
  const [action, setAction] = useState(kind === 'price' ? 'price_percent' : kind === 'more' ? 'feature' : kind);
  const [value, setValue] = useState('');
  const s = useSubmit(async () => { await api('/admin/products/bulk', { method: 'POST', body: { ids, action, value } }); onDone(); });
  if (kind === 'show' || kind === 'hide') {
    return (
      <Modal title={kind === 'show' ? 'Show in shop' : 'Hide from shop'} onClose={onClose}>
        <p>{kind === 'show' ? 'Make' : 'Hide'} {ids.length} product{ids.length === 1 ? '' : 's'}{kind === 'show' ? ' visible in the shop' : ' from the shop. Past orders keep their history'}.</p>
        {s.error && <div className="error">{s.error}</div>}
        <div className="ad-modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Back</button><button type="button" className="btn btn-amber" disabled={s.busy} onClick={() => s.run()}>Confirm</button></div>
      </Modal>
    );
  }
  const options = kind === 'price'
    ? [['price_percent', 'Raise or lower by a percentage'], ['price_set', 'Set one price for all']]
    : [['feature', 'Feature on home page'], ['unfeature', 'Remove from featured'], ['deal', 'Mark as deal'], ['undeal', 'Remove deal'], ['category', 'Move to category'], ['low_stock_at', 'Set low-stock level']];
  const needsValue = ['price_percent', 'price_set', 'category', 'low_stock_at'].includes(action);
  return (
    <Modal title={kind === 'price' ? 'Change prices' : 'Update products'} onClose={onClose}>
      <p className="muted">{ids.length} product{ids.length === 1 ? '' : 's'} selected.</p>
      <Field label="What to do" id="b-act"><select id="b-act" className="input" value={action} onChange={(e) => { setAction(e.target.value); setValue(''); }}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      {action === 'category' && <Field label="Category" id="b-cat"><select id="b-cat" className="input" value={value} onChange={(e) => setValue(e.target.value)}><option value="">Choose…</option>{cats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></Field>}
      {action === 'price_percent' && <Field label="Percentage (e.g. 10 to raise, -5 to lower)" id="b-pct" hint="Rounded to the nearest ₦100. Products without a price are left alone."><input id="b-pct" className="input" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} /></Field>}
      {action === 'price_set' && <Field label="New price (₦)" id="b-price"><input id="b-price" className="input" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ''))} /></Field>}
      {action === 'low_stock_at' && <Field label="Warn when stock is at or below" id="b-low"><input id="b-low" className="input" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ''))} /></Field>}
      {s.error && <div className="error">{s.error}</div>}
      <div className="ad-modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Back</button><button type="button" className="btn btn-amber" disabled={s.busy || (needsValue && value === '')} onClick={() => s.run()}>Apply</button></div>
    </Modal>
  );
}

function ImportModal({ costs, onClose, onDone }) {
  const [csv, setCsv] = useState('');
  const [name, setName] = useState('');
  const [preview, setPreview] = useState(null);
  const check = useSubmit(async () => setPreview(await api('/admin/products/import', { method: 'POST', body: { csv, dryRun: true } })));
  const apply = useSubmit(async () => { await api('/admin/products/import', { method: 'POST', body: { csv, dryRun: false } }); onDone(); });
  const file = (e) => {
    const fl = e.target.files[0];
    if (!fl) return;
    setName(fl.name); setPreview(null);
    const r = new FileReader();
    r.onload = () => setCsv(String(r.result));
    r.readAsText(fl);
  };
  return (
    <Modal title="Import products from CSV" onClose={onClose} wide>
      <p className="muted">Columns: <code>sku, name, brand, category, condition, storage, price, old_price{costs ? ', cost_price' : ''}, stock, low_stock_at, description, specs, image_url, featured, deal, active</code>. Rows with a matching SKU (or slug) are updated; others are added. Separate specs with <code>;</code>. Tip: export first to get a filled-in template.</p>
      <label className="ad-file">
        <input type="file" accept=".csv,text/csv" onChange={file} />
        <span className="btn btn-ghost btn-sm">Choose CSV file</span>
        <span className="muted">{name || 'No file chosen'}</span>
      </label>
      {check.error && <div className="error">{check.error}</div>}
      {preview && (
        <div className="ad-import-sum">
          <p><strong>{preview.rows}</strong> rows · <strong>{preview.create}</strong> new · <strong>{preview.update}</strong> updates · <strong>{preview.stockChanges}</strong> stock changes</p>
          {preview.errors.length > 0 && (
            <div className="ad-alert tone-red"><div><strong>Fix these rows first:</strong><ul>{preview.errors.slice(0, 15).map((e) => <li key={e.line}>Line {e.line}: {e.error}</li>)}</ul>{preview.errors.length > 15 && <p>…and {preview.errors.length - 15} more.</p>}</div></div>
          )}
        </div>
      )}
      {apply.error && <div className="error">{apply.error}</div>}
      <div className="ad-modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        {!preview || preview.errors.length
          ? <button type="button" className="btn btn-amber" disabled={!csv || check.busy} onClick={() => check.run()}>{check.busy ? 'Checking…' : 'Check file'}</button>
          : <button type="button" className="btn btn-amber" disabled={apply.busy} onClick={() => apply.run()}>{apply.busy ? 'Importing…' : `Import ${preview.rows} rows`}</button>}
      </div>
    </Modal>
  );
}

const EMPTY = { name: '', sku: '', brand: '', category: 'phones', condition: 'new', storage: '', price: '', oldPrice: '', costPrice: '', stock: '1', lowStockAt: '1', imageUrl: '', gallery: [], description: '', specs: '', featured: false, deal: false, active: true };

function PhotoPicker({ value, gallery, onChange, disabled }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const photos = [value, ...gallery].filter(Boolean);
  const add = async (files) => {
    setError(''); setBusy(true);
    try {
      const urls = [];
      for (const f of [...files].slice(0, 9 - photos.length)) urls.push(await uploadPhoto(f));
      const all = [...photos, ...urls];
      onChange(all[0] || '', all.slice(1));
    } catch (err) { setError(err.message); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  const remove = (i) => { const all = photos.filter((_, j) => j !== i); onChange(all[0] || '', all.slice(1)); };
  const main = (i) => { const all = [photos[i], ...photos.filter((_, j) => j !== i)]; onChange(all[0], all.slice(1)); };
  return (
    <div>
      <div className="ad-photos">
        {photos.map((u, i) => (
          <figure key={u} className={i === 0 ? 'main' : ''}>
            <img src={u} alt="" />
            {!disabled && (
              <figcaption>
                {i === 0 ? <span className="ad-photo-tag">Main photo</span> : <button type="button" onClick={() => main(i)}>Make main</button>}
                <button type="button" aria-label="Remove photo" onClick={() => remove(i)}>Remove</button>
              </figcaption>
            )}
          </figure>
        ))}
        {!disabled && photos.length < 9 && (
          <button type="button" className="ad-photo-add" disabled={busy} onClick={() => input.current.click()}>{busy ? 'Uploading…' : '+ Add photos'}</button>
        )}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => add(e.target.files)} />
      <p className="muted small">Photos are resized and compressed automatically. The first photo shows in the shop.</p>
      {error && <div className="error">{error}</div>}
    </div>
  );
}

export function ProductEdit({ id, me }) {
  const cats = useCategories();
  const costs = me.perms.includes('costs');
  const canManage = me.perms.includes('products.manage');
  const existing = useAdmin(id ? `/admin/products/${id}` : null);
  const moves = useAdmin(id && me.perms.includes('inventory') ? `/admin/inventory/movements?productId=${id}&per=8&from=2000-01-01` : null);
  const [p, setP] = useState(id ? null : EMPTY);
  const [saved, setSaved] = useState('');
  const [stockOpen, setStockOpen] = useState(false);
  useEffect(() => {
    const d = existing.data;
    if (d) setP({ ...d, category: d.category.slug, price: d.price ?? '', oldPrice: d.oldPrice ?? '', costPrice: d.costPrice ?? '', lowStockAt: String(d.lowStockAt), sku: d.sku || '', imageUrl: d.imageUrl || '' });
  }, [existing.data]);
  const set = (k) => (e) => { setSaved(''); setP({ ...p, [k]: e && e.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }); };
  const save = useSubmit(async () => {
    const body = { ...p, price: numOrNull(p.price), oldPrice: numOrNull(p.oldPrice), costPrice: numOrNull(p.costPrice), lowStockAt: Number(p.lowStockAt || 0), stock: Number(p.stock || 0) };
    if (id) { await api(`/admin/products/${id}`, { method: 'PUT', body }); setSaved('Saved'); existing.reload(); } else {
      const r = await api('/admin/products', { method: 'POST', body });
      navigate(`/admin/products/${r.id}`, { replace: true });
    }
  });
  const dup = useSubmit(async () => { const r = await api(`/admin/products/${id}/duplicate`, { method: 'POST' }); navigate(`/admin/products/${r.id}`); });
  if (existing.error && !p) return <ErrorNote error={existing.error} onRetry={existing.reload} />;
  if (!p) return <Loading />;
  const margin = costs && numOrNull(p.price) !== null && numOrNull(p.costPrice) !== null ? numOrNull(p.price) - numOrNull(p.costPrice) : null;
  const ro = !canManage;
  return (
    <>
      <PageHead title={id ? p.name || 'Product' : 'Add product'} sub={id ? `${p.active ? 'Visible in the shop' : 'Hidden from the shop'}${existing.data ? ` · ${int(existing.data.sold)} sold` : ''}` : 'New listing'} back={{ to: '/admin/products', label: 'Products' }}>
        {id && p.active && <a className="btn btn-ghost btn-sm" href={`/product/${p.slug}`} target="_blank" rel="noopener">View in shop</a>}
        {id && canManage && <button type="button" className="btn btn-ghost btn-sm" disabled={dup.busy} onClick={() => dup.run()}>Duplicate</button>}
      </PageHead>
      <form className="ad-grid-2 ad-form" onSubmit={(e) => { e.preventDefault(); save.run(); }}>
        <fieldset disabled={ro} className="ad-fieldset span-2-lg">
          <Card title="Details">
            <div className="ad-fields">
              <Field label="Name" id="p-name"><input className="input" id="p-name" value={p.name} onChange={set('name')} required maxLength={200} /></Field>
              <Field label="Brand" id="p-brand"><input className="input" id="p-brand" value={p.brand} onChange={set('brand')} maxLength={80} /></Field>
              <Field label="Category" id="p-cat"><select className="input" id="p-cat" value={p.category} onChange={set('category')}>{cats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></Field>
              <Field label="Condition" id="p-cond"><select className="input" id="p-cond" value={p.condition} onChange={set('condition')}><option value="new">New</option><option value="pre-owned">Pre-owned</option></select></Field>
              <Field label="Storage / variant" id="p-sto"><input className="input" id="p-sto" value={p.storage} onChange={set('storage')} placeholder="e.g. 256GB" maxLength={40} /></Field>
              <Field label="SKU (stock code, optional)" id="p-sku"><input className="input" id="p-sku" value={p.sku} onChange={set('sku')} placeholder="e.g. IP13PM-256-BLU" maxLength={60} /></Field>
            </div>
            <Field label="Description" id="p-desc"><textarea className="input" id="p-desc" rows={3} value={p.description} onChange={set('description')} maxLength={5000} /></Field>
            <Field label="Specs, one per line as Label: value" id="p-specs"><textarea className="input" id="p-specs" rows={5} value={p.specs} onChange={set('specs')} placeholder={'Display: 6.7" OLED\nBattery health: 89%'} maxLength={5000} /></Field>
          </Card>
          <Card title="Photos"><PhotoPicker value={p.imageUrl} gallery={p.gallery} disabled={ro} onChange={(main, rest) => { setSaved(''); setP({ ...p, imageUrl: main, gallery: rest }); }} /></Card>
        </fieldset>
        <div className="ad-side-col">
          <fieldset disabled={ro} className="ad-fieldset">
            <Card title="Pricing">
              <Field label="Price (₦)" id="p-price" hint="Leave blank to show “Ask for price”."><input className="input" id="p-price" inputMode="numeric" value={p.price} onChange={set('price')} /></Field>
              <Field label="Was price (₦, optional)" id="p-old" hint="Shown crossed out next to the price."><input className="input" id="p-old" inputMode="numeric" value={p.oldPrice} onChange={set('oldPrice')} /></Field>
              {costs && <Field label="Cost price (₦)" id="p-cost" hint="Only owners see this. Used for profit reports."><input className="input" id="p-cost" inputMode="numeric" value={p.costPrice} onChange={set('costPrice')} /></Field>}
              {margin !== null && <p className={`ad-margin ${margin < 0 ? 'tone-red' : 'tone-green'}`}>Margin {naira(margin)}{numOrNull(p.price) ? ` (${Math.round((margin / numOrNull(p.price)) * 100)}%)` : ''}</p>}
            </Card>
            <Card title="Stock">
              {id ? (
                <>
                  <p className="ad-big-num">{int(existing.data ? existing.data.stock : p.stock)} <span className="muted">in stock</span></p>
                  {me.perms.includes('inventory') && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStockOpen(true)}>Adjust stock</button>}
                </>
              ) : <Field label="Opening stock" id="p-stock"><input className="input" id="p-stock" inputMode="numeric" value={p.stock} onChange={set('stock')} /></Field>}
              <Field label="Warn when stock is at or below" id="p-low"><input className="input" id="p-low" inputMode="numeric" value={p.lowStockAt} onChange={set('lowStockAt')} /></Field>
            </Card>
            <Card title="Visibility">
              <Toggle checked={p.active} onChange={set('active')}>Visible in the shop</Toggle>
              <Toggle checked={p.featured} onChange={set('featured')}>Featured on the home page</Toggle>
              <Toggle checked={p.deal} onChange={set('deal')}>Show as a deal</Toggle>
            </Card>
          </fieldset>
          {canManage && (
            <div className="ad-save">
              {save.error && <div className="error" role="alert">{save.error}</div>}
              <button className="btn btn-amber btn-block" disabled={save.busy}>{save.busy ? 'Saving…' : id ? 'Save changes' : 'Add product'}</button>
              {saved && <p className="muted" role="status" style={{ textAlign: 'center', margin: '8px 0 0' }}>{saved}</p>}
            </div>
          )}
        </div>
      </form>
      {id && moves.data && (
        <Card title="Stock history" action={<Link className="ad-link" to={`/admin/inventory?history=${id}`}>Full history</Link>}>
          {moves.data.rows.length ? (
            <ul className="ad-list">{moves.data.rows.map((m) => (
              <li key={m.id}><span><strong className={m.change > 0 ? 'tone-green' : 'tone-red'}>{m.change > 0 ? '+' : ''}{m.change}</strong> {label(m.reason)}{m.orderRef ? ` · ${m.orderRef}` : ''}{m.note ? ` · ${m.note}` : ''}</span><span className="muted small">{when(m.at)}{m.by ? ` · ${m.by}` : ''}</span></li>
            ))}</ul>
          ) : <p className="muted" style={{ margin: 0 }}>No stock changes yet.</p>}
        </Card>
      )}
      {stockOpen && existing.data && <StockModal product={{ id: Number(id), name: existing.data.name, stock: existing.data.stock }} costs={costs} onClose={() => setStockOpen(false)} onDone={() => { setStockOpen(false); existing.reload(); moves.reload(); }} />}
    </>
  );
}
