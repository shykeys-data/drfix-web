import { useEffect, useRef, useState } from 'react';
import { navigate, useApi, useConfig, useLocation } from '../lib.js';
import { Empty, ProductCard } from '../ui.jsx';

const BRANDS = ['Apple', 'Samsung', 'HP', 'Lenovo', 'Dell', 'Tecno', 'Infinix', 'Canon', 'Google'];
const STORAGE = ['64GB', '128GB', '256GB', '512GB', '1TB'];

export default function Shop() {
  const cfg = useConfig();
  const loc = useLocation();
  const params = new URLSearchParams(loc.split('?')[1] || '');
  const cats = useApi('/categories');
  const searchRef = useRef(null);
  const [showFilters, setShowFilters] = useState(false);

  const get = (k) => params.get(k) || '';
  const list = (k) => (get(k) ? get(k).split(',') : []);
  const setParam = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v); else p.delete(k);
    p.delete('focus');
    const s = p.toString();
    navigate(`/shop${s ? `?${s}` : ''}`, { replace: true });
  };
  const toggle = (k, v) => {
    const cur = list(k);
    setParam(k, (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]).join(','));
  };

  useEffect(() => { if (get('focus') === 'search' && searchRef.current) searchRef.current.focus(); }, [loc]);

  const apiParams = new URLSearchParams();
  ['category', 'condition', 'brand', 'storage', 'q', 'flag', 'sort', 'min', 'max'].forEach((k) => { if (get(k)) apiParams.set(k, get(k)); });
  const products = useApi(`/products?${apiParams.toString()}`);

  const catName = (cats.data || []).find((c) => c.slug === get('category'));
  const title = get('flag') === 'deal' ? 'Deals' : get('q') ? `Results for “${get('q')}”` : catName ? catName.name : 'Shop all';
  const active = [...list('brand'), ...list('storage'), get('condition') && (get('condition') === 'new' ? 'New' : 'Pre-owned')].filter(Boolean);

  const Filters = (
    <aside className="panel" aria-label="Filters" style={{ flex: '1 1 240px', minWidth: 0, alignSelf: 'flex-start' }}>
      <p className="muted" style={{ margin: '0 0 10px', fontSize: 12, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>Category</p>
      <select className="input" aria-label="Category" value={get('category')} onChange={(e) => setParam('category', e.target.value)}>
        <option value="">All categories</option>
        {(cats.data || []).map((c) => <option key={c.slug} value={c.slug}>{c.name} ({c.count})</option>)}
      </select>
      <p className="muted" style={{ margin: '20px 0 10px', fontSize: 12, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>Condition</p>
      <div className="row" style={{ gap: 8 }}>
        {[['', 'All'], ['new', 'New'], ['pre-owned', 'Pre-owned']].map(([k, l]) => (
          <button key={l} type="button" className={`pill${get('condition') === k ? ' on' : ''}`} aria-pressed={get('condition') === k} onClick={() => setParam('condition', k)}>{l}</button>
        ))}
      </div>
      <p className="muted" style={{ margin: '20px 0 10px', fontSize: 12, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>Brand</p>
      <div className="row" style={{ gap: 8 }}>
        {BRANDS.map((b) => <button key={b} type="button" className={`pill${list('brand').includes(b) ? ' on' : ''}`} aria-pressed={list('brand').includes(b)} onClick={() => toggle('brand', b)}>{b}</button>)}
      </div>
      <p className="muted" style={{ margin: '20px 0 10px', fontSize: 12, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>Storage</p>
      <div className="row" style={{ gap: 8 }}>
        {STORAGE.map((s) => <button key={s} type="button" className={`pill${list('storage').includes(s) ? ' on' : ''}`} aria-pressed={list('storage').includes(s)} onClick={() => toggle('storage', s)}>{s}</button>)}
      </div>
      <p className="muted" style={{ margin: '20px 0 10px', fontSize: 12, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>Price (₦)</p>
      <form style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8 }} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const p = new URLSearchParams(params); ['min', 'max'].forEach((k) => (f.get(k) ? p.set(k, f.get(k)) : p.delete(k))); navigate(`/shop?${p}`, { replace: true }); }}>
        <input className="input" name="min" inputMode="numeric" pattern="[0-9]*" aria-label="Minimum price" placeholder="Min" defaultValue={get('min')} />
        <input className="input" name="max" inputMode="numeric" pattern="[0-9]*" aria-label="Maximum price" placeholder="Max" defaultValue={get('max')} />
        <button className="btn btn-ghost btn-sm" type="submit">Go</button>
      </form>
      <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 22 }} onClick={() => { navigate(`/shop${get('category') ? `?category=${get('category')}` : ''}`, { replace: true }); setShowFilters(false); }}>Clear filters</button>
    </aside>
  );

  return (
    <main className="wrap" style={{ paddingTop: 32 }}>
      <form className="search" role="search" style={{ marginBottom: 18, maxWidth: 560 }} onSubmit={(e) => { e.preventDefault(); setParam('q', new FormData(e.currentTarget).get('q')); }}>
        <label htmlFor="shop-q" className="sr-only">Search products</label>
        <input id="shop-q" ref={searchRef} name="q" type="search" enterKeyHint="search" placeholder="Search phones, laptops, printers…" defaultValue={get('q')} key={get('q')} />
        <button className="btn btn-amber btn-sm" type="submit">Search</button>
      </form>
      <div className="between" style={{ marginBottom: 22 }}>
        <div><h1 style={{ fontSize: 'clamp(34px,5vw,52px)', fontWeight: 700 }}>{title}</h1><p className="muted" style={{ margin: '4px 0 0' }}>{products.data ? `${products.data.length} ${products.data.length === 1 ? 'item' : 'items'}` : 'Loading…'}</p></div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn-ghost btn-sm show-sm" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>Filters{active.length ? ` · ${active.length}` : ''}</button>
          <label htmlFor="sort" className="sr-only">Sort by</label>
          <select id="sort" className="input" style={{ width: 210 }} value={get('sort') || 'popular'} onChange={(e) => setParam('sort', e.target.value === 'popular' ? '' : e.target.value)}>
            <option value="popular">Most popular</option><option value="newest">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option>
          </select>
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28, alignItems: 'flex-start' }}>
        <div className={showFilters ? '' : 'filters-desktop'} style={{ flex: '1 1 240px', minWidth: 0, display: 'flex' }}>{Filters}</div>
        <div style={{ flex: '999 1 560px', minWidth: 0 }}>
          {active.length > 0 && <div className="row" style={{ gap: 8, marginBottom: 16 }}>{active.map((a) => <span key={a} className="tag tag-used">{a}</span>)}</div>}
          {products.error && <Empty title="We couldn't load products">{products.error.message}</Empty>}
          {products.data && products.data.length === 0 && <Empty title="Nothing matches these filters">Try removing a brand or price range.</Empty>}
          <div className="grid-products">{(products.data || []).map((p) => <ProductCard key={p.id} p={p} cfg={cfg} />)}</div>
        </div>
      </div>
    </main>
  );
}
