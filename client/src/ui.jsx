import { Link, naira, cartApi, showToast, useCart, useConfig, useLocation, useToast, waLink, navigate } from './lib.js';

export const Icon = {
  arrow: <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M7 17L17 7M9 7h8v8" /></svg>,
  cart: <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 7h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z" /><path d="M9 7a3 3 0 0 1 6 0" /></svg>,
  search: <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>,
  home: <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M4 10l8-6 8 6v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" /></svg>,
  grid: <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></svg>,
  chat: <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.2A8.5 8.5 0 1 1 20 11.5z" /></svg>,
  wrench: <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z" /></svg>,
  shield: <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FCB040" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg>,
  truck: <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FCB040" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7" /><circle cx="7" cy="18" r="1.8" /><circle cx="17" cy="18" r="1.8" /></svg>,
  lock: <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FCB040" strokeWidth="1.6" strokeLinecap="round"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>,
  phone: <svg aria-hidden="true" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1"><rect x="6" y="2.5" width="12" height="19" rx="3" /><path d="M11 18.5h2" /></svg>
};

export function Header() {
  const items = useCart();
  const count = items.reduce((s, i) => s + i.qty, 0);
  const loc = useLocation();
  const path = loc.split('?')[0];
  return (
    <>
      <header className="site-header">
        <div className="nav-pill glass">
          <Link to="/" className="logo" aria-label="DrFix home"><img src="/assets/logo.png" alt="DrFix" width="126" height="34" /></Link>
          <form
            className="search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              const q = new FormData(e.currentTarget).get('q');
              navigate(`/shop${q ? `?q=${encodeURIComponent(q)}` : ''}`);
            }}
          >
            {Icon.search}
            <label htmlFor="site-q" className="sr-only">Search products</label>
            <input id="site-q" name="q" type="search" enterKeyHint="search" placeholder="Search phones, laptops, printers, accessories…" />
          </form>
          <Link to="/repair" className="muted hide-sm" style={{ fontSize: 14, flexShrink: 0 }}>Repairs</Link>
          <span style={{ flex: 1 }} className="show-sm-spacer" />
          <Link to="/cart" className="btn btn-amber" aria-label={`Cart, ${count} items`} style={{ minHeight: 46, padding: '0 18px', flexShrink: 0 }}>
            {Icon.cart}<span className="hide-sm">Cart ·</span> <span style={{ fontVariantNumeric: 'tabular-nums' }}>{count}</span>
          </Link>
        </div>
        <nav className="chips" aria-label="Categories">
          {[
            ['Phones', '/shop?category=phones'], ['Laptops', '/shop?category=laptops'], ['Tablets', '/shop?category=tablets'],
            ['Printers & consumables', '/shop?category=printers'], ['Accessories', '/shop?category=accessories'],
            ['Smartwatches', '/shop?category=smartwatches'], ['Starlink', '/services/starlink'], ['Custom PCs', '/services/custom-pc'], ['Deals', '/shop?flag=deal']
          ].map(([label, to]) => (
            <Link key={to} to={to} className={`chip${loc === to ? ' on' : ''}`}>{label}</Link>
          ))}
        </nav>
      </header>
      <nav className="tabbar" aria-label="Main">
        <Link to="/" className={path === '/' ? 'on' : ''}>{Icon.home}Home</Link>
        <Link to="/shop" className={path === '/shop' ? 'on' : ''}>{Icon.grid}Shop</Link>
        <Link to="/shop?focus=search" className="">{Icon.search}Search</Link>
        <Link to="/cart" className={path === '/cart' ? 'on' : ''} aria-label={`Cart, ${count} items`}>{Icon.cart}Cart{count > 0 && <span className="badge-count">{count}</span>}</Link>
        <Link to="/repair" className={path === '/repair' ? 'on' : ''}>{Icon.wrench}Repair</Link>
      </nav>
    </>
  );
}

export function Footer() {
  const cfg = useConfig();
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="col" style={{ flexBasis: 240 }}>
          <img src="/assets/logo.png" alt="DrFix" width="170" height="46" style={{ height: 46, width: 'auto' }} />
          <p className="muted" style={{ maxWidth: 280 }}>Phones, laptops, printers and accessories, plus Starlink installation and custom desktops.</p>
        </div>
        <div className="col"><strong>Shop</strong><br /><Link to="/shop?category=phones">Phones</Link><br /><Link to="/shop?category=laptops">Laptops</Link><br /><Link to="/shop?category=printers">Printers</Link><br /><Link to="/shop?category=accessories">Accessories</Link></div>
        <div className="col"><strong>Services</strong><br /><Link to="/services/starlink">Starlink kits &amp; installation</Link><br /><Link to="/services/custom-pc">Custom desktops</Link><br /><Link to="/repair">Repairs</Link></div>
        <div className="col" style={{ flexBasis: 230 }}>
          <strong>Talk to us</strong><br />
          <a href={waLink(cfg && cfg.whatsapp, 'Hi DrFix')} style={{ color: '#FCB040' }}>WhatsApp +234 815 234 2493</a><br />
          <a href={`mailto:${(cfg && cfg.supportEmail) || 'support@drfix.ng'}`} style={{ color: '#FCB040' }}>{(cfg && cfg.supportEmail) || 'support@drfix.ng'}</a><br />
          <span className="muted">{(cfg && cfg.shopAddress) || ''}{cfg && cfg.shopAddress ? ' · ' : ''}Mon–Sat, 9am–6pm</span>
        </div>
        <div style={{ flexBasis: '100%', borderTop: '1px solid rgba(255,255,255,.07)', paddingTop: 18, color: '#7E7E85', fontSize: 14 }}>© {new Date().getFullYear()} DrFix</div>
      </div>
    </footer>
  );
}

export function Toast() {
  const t = useToast();
  if (!t) return null;
  return (
    <div className="toast glass" role="status" key={t.id}>
      <span style={{ width: 8, height: 8, borderRadius: 4, background: '#8FE3B4', flexShrink: 0 }} />
      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><strong>{t.title}</strong> {t.text}</span>
      {t.action && <Link to={t.action.to} className="btn btn-amber btn-sm" style={{ flexShrink: 0 }}>{t.action.label}</Link>}
    </div>
  );
}

export function ConditionTag({ p }) {
  return p.condition === 'pre-owned'
    ? <span className="tag tag-used">Pre-owned · 1-month warranty</span>
    : <span className="tag tag-new">New</span>;
}

export function Thumb({ p, size = 56 }) {
  return (
    <div className="thumb">
      {p.imageUrl ? <img src={p.imageUrl} alt={p.name} loading="lazy" /> : <span style={{ transform: `scale(${size / 56})` }}>{Icon.phone}</span>}
    </div>
  );
}

export function addToCart(p) {
  cartApi.add(p);
  showToast({ title: p.name, text: 'added', action: { to: '/cart', label: 'Checkout' } });
}

export function BuyButton({ p, cfg, className = 'btn btn-amber btn-block' }) {
  if (p.price === null || p.price === undefined) {
    return <a className="btn btn-ghost btn-block" href={waLink(cfg && cfg.whatsapp, `Hi DrFix, how much is the ${p.name} ${p.storage || ''}?`)}>Ask for price</a>;
  }
  if (!p.inStock) return <button className="btn btn-ghost btn-block" type="button" disabled>Out of stock</button>;
  return <button className={className} type="button" onClick={() => addToCart(p)}>Add to cart</button>;
}

export function ProductCard({ p, cfg }) {
  return (
    <div className="shell lift">
      <div className="core">
        <Link to={`/product/${p.slug}`} aria-label={p.name}><Thumb p={p} /></Link>
        <div className="pbody">
          {p.deal ? <span className="tag tag-solid">Deal</span> : <ConditionTag p={p} />}
          <Link to={`/product/${p.slug}`} className="pname">{[p.name, p.storage].filter(Boolean).join(' ')}</Link>
          <div className="muted" style={{ fontSize: 13 }}>{p.brand}{p.deal ? ` · ${p.condition === 'pre-owned' ? 'Pre-owned' : 'New'}` : ''}</div>
          <div>
            {p.price !== null ? <span className="price">{naira(p.price)}</span> : <span className="muted">Price on request</span>}
            {p.oldPrice && p.price !== null ? <span className="old">{naira(p.oldPrice)}</span> : null}
          </div>
          <div style={{ marginTop: 'auto', paddingTop: 6 }}><BuyButton p={p} cfg={cfg} /></div>
        </div>
      </div>
    </div>
  );
}

export function Field({ label, id, children, hint }) {
  return (
    <div className="field">
      <label className="lbl" htmlFor={id}>{label}</label>
      {children}
      {hint && <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>{hint}</div>}
    </div>
  );
}

export function Empty({ title, children }) {
  return (
    <div style={{ textAlign: 'center', padding: '56px 16px', borderRadius: 28, border: '1px dashed rgba(255,255,255,.15)' }}>
      <div style={{ fontWeight: 600, fontSize: 18 }}>{title}</div>
      <div className="muted" style={{ marginTop: 8 }}>{children}</div>
    </div>
  );
}
