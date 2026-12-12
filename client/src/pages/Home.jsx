import { useEffect, useRef, useState } from 'react';
import { Link, naira, useApi, useConfig, useReducedMotion, waLink } from '../lib.js';
import { Icon, ProductCard, Thumb, addToCart } from '../ui.jsx';

const WORDS = ['phones', 'laptops', 'Starlink kits', 'custom PCs'];

function Hero({ deals, cfg }) {
  const reduce = useReducedMotion();
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [cycle, setCycle] = useState(0);
  const sectionRef = useRef(null);
  const glowRef = useRef(null);
  const tiltRef = useRef(null);
  const raf = useRef(0);

  useEffect(() => {
    if (reduce || paused) return undefined;
    const t = setInterval(() => { setSlide((s) => (s + 1) % 4); setCycle((c) => c + 1); }, 5000);
    return () => clearInterval(t);
  }, [reduce, paused, cycle]);

  const go = (i) => { setSlide(i); setCycle((c) => c + 1); };

  const onMove = (e) => {
    if (e.pointerType !== 'mouse' || reduce) return;
    const x = e.clientX; const y = e.clientY;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const r = sectionRef.current.getBoundingClientRect();
      if (glowRef.current) glowRef.current.style.transform = `translate(${x - r.left}px, ${y - r.top}px)`;
      const t = tiltRef.current;
      if (!t) return;
      const b = t.getBoundingClientRect();
      const dx = (x - (b.left + b.width / 2)) / b.width; const dy = (y - (b.top + b.height / 2)) / b.height;
      t.style.transform = Math.abs(dx) < 0.9 && Math.abs(dy) < 0.9 ? `rotateY(${(dx * 7).toFixed(2)}deg) rotateX(${(-dy * 7).toFixed(2)}deg)` : '';
    });
  };

  const phone = deals.find((p) => p.category.slug === 'phones');
  const laptop = deals.find((p) => p.category.slug === 'laptops');
  const slides = [
    phone && { badge: 'Deal of the week', p: phone },
    laptop && { badge: 'New arrival', p: laptop },
    { badge: 'Starlink', title: 'Starlink kit, installed for you', sub: 'Buy it here. We install anywhere in Nigeria.', cta: { label: 'Buy or book Starlink', to: '/services/starlink' } },
    { badge: 'Custom builds', title: 'A desktop built for your work', sub: 'Gaming, editing, office · 1-year manufacturer warranty', cta: { label: 'Get a build quote', to: '/services/custom-pc' } }
  ];
  const cur = slides[slide] || slides[2];

  return (
    <section className="hero" ref={sectionRef} onPointerMove={onMove}>
      <div className="hero-glow" ref={glowRef} aria-hidden="true" />
      <div className="wrap hero-inner">
        <div style={{ flex: '1 1 500px', minWidth: 0 }}>
          <h1 className="in" aria-label="Tested phones, laptops, Starlink kits and custom PCs, delivered across Nigeria">
            <span aria-hidden="true">
              Tested <span className="wheel-box"><span className="wheel" style={{ transform: `translateY(${-1.12 * slide}em)` }}>{WORDS.map((w) => <span key={w}>{w}</span>)}</span></span>
              <br />delivered across Nigeria.
            </span>
          </h1>
          <p className="in lead" style={{ animationDelay: '80ms', marginTop: 22, fontSize: 18 }}>
            Our technicians check each pre-owned device before it goes on sale, and you get a 1-month warranty with it. Pay by card or bank transfer.
          </p>
          <div className="in row" style={{ animationDelay: '140ms', marginTop: 30 }}>
            <Link to="/shop" className="btn btn-amber" style={{ paddingRight: 24 }}>Shop now <span className="ic">{Icon.arrow}</span></Link>
            <Link to="/shop?flag=deal" className="btn btn-ghost">See deals</Link>
          </div>
          <div className="in trust-line" style={{ animationDelay: '200ms' }}>
            <span>{Icon.shield}1-month warranty</span><span>{Icon.truck}Ships nationwide</span><span>{Icon.lock}Secure card payments</span>
          </div>
        </div>
        <div className="in showcase" style={{ animationDelay: '160ms' }}
          onPointerEnter={(e) => e.pointerType === 'mouse' && setPaused(true)}
          onPointerLeave={() => { setPaused(false); setCycle((c) => c + 1); if (tiltRef.current) tiltRef.current.style.transform = ''; }}>
          <div className="tilt shell" ref={tiltRef} style={{ borderRadius: 34, padding: 8 }}>
            <div className="core" style={{ borderRadius: 27 }}>
              <div className="swap" key={slide}>
                {cur.p ? <Thumb p={cur.p} size={90} /> : <div className="thumb" style={{ aspectRatio: '4 / 3' }}>{Icon.phone}</div>}
                <div className="pbody" style={{ padding: 22 }}>
                  <span className="tag tag-solid">{cur.badge}</span>
                  <div style={{ fontFamily: 'var(--head)', fontSize: 24, fontWeight: 600, marginTop: 6 }}>{cur.p ? [cur.p.name, cur.p.storage].filter(Boolean).join(' ') : cur.title}</div>
                  <div className="muted" style={{ fontSize: 14 }}>{cur.p ? (cur.p.condition === 'pre-owned' ? 'Pre-owned · 1-month warranty' : 'New') : cur.sub}</div>
                  {cur.p && <div>{cur.p.price !== null ? <span className="price" style={{ color: '#FCB040' }}>{naira(cur.p.price)}</span> : <span className="muted">Price on request</span>}{cur.p.oldPrice && cur.p.price !== null ? <span className="old">{naira(cur.p.oldPrice)}</span> : null}</div>}
                  <div className="row" style={{ marginTop: 10 }}>
                    {cur.p && cur.p.price !== null && cur.p.inStock && <button type="button" className="btn btn-amber" style={{ flex: 1 }} onClick={() => addToCart(cur.p)}>Add to cart</button>}
                    {cur.p && (cur.p.price === null) && <a className="btn btn-amber" style={{ flex: 1 }} href={waLink(cfg && cfg.whatsapp, `Hi DrFix, how much is the ${cur.p.name}?`)}>Ask for price</a>}
                    {cur.p && <Link to={`/product/${cur.p.slug}`} className="btn btn-ghost">View</Link>}
                    {cur.cta && <Link to={cur.cta.to} className="btn btn-amber" style={{ flex: 1 }}>{cur.cta.label}</Link>}
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="dots" role="tablist" aria-label="Featured">
            {WORDS.map((w, i) => (
              <button key={w} type="button" role="tab" aria-selected={slide === i} aria-label={`Show ${w}`} className="dot" style={{ width: slide === i ? 48 : 22 }} onClick={() => go(i)}>
                <span>{slide === i && <i key={cycle} style={{ animationPlayState: paused ? 'paused' : 'running' }} />}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const cfg = useConfig();
  const deals = useApi('/products?flag=deal&limit=8');
  const featured = useApi('/products?flag=featured&limit=8');
  const [tab, setTab] = useState('all');
  const feat = (featured.data || []).filter((p) => tab === 'all' || p.condition === tab).slice(0, 4);

  return (
    <main>
      <Hero deals={deals.data || []} cfg={cfg} />

      <div className="wrap">
        <div className="trust-strip">
          <div><strong>1-month warranty</strong><div className="muted" style={{ fontSize: 14 }}>On every pre-owned device</div></div>
          <div><strong>Delivery nationwide</strong><div className="muted" style={{ fontSize: 14 }}>Or collect in store</div></div>
          <div><strong>Pay securely</strong><div className="muted" style={{ fontSize: 14 }}>Card or bank transfer</div></div>
          <div><strong>Returns</strong><div className="muted" style={{ fontSize: 14 }}>{(cfg && cfg.returnsPolicy) || 'Ask us on WhatsApp'}</div></div>
        </div>
      </div>

      <section className="wrap section" id="deals">
        <div className="between" style={{ marginBottom: 26 }}>
          <div><span className="eyebrow">Deals</span><h2 className="h2" style={{ marginTop: 12 }}>This week's deals</h2></div>
          <Link to="/shop?flag=deal" style={{ fontWeight: 600 }}>See all deals →</Link>
        </div>
        <div className="grid-products">{(deals.data || []).slice(0, 4).map((p) => <ProductCard key={p.id} p={p} cfg={cfg} />)}</div>
      </section>

      <section className="wrap section" id="services">
        <span className="eyebrow" style={{ color: '#A3A3A9', borderColor: 'rgba(255,255,255,.12)' }}>Services</span>
        <h2 className="h2" style={{ margin: '12px 0 8px' }}>We set it up and build it for you</h2>
        <p className="lead" style={{ margin: '0 0 28px' }}>Starlink for your home or office, and desktops built to your spec. Message us and we quote before any work starts.</p>
        <div className="services">
          <div className="shell" style={{ borderRadius: 34, padding: 8 }}><div className="core" style={{ borderRadius: 27, padding: 28, gap: 12 }}>
            <div style={{ color: '#FCB040', fontSize: 13, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>Starlink · sales, installation, support</div>
            <h3 style={{ fontSize: 28 }}>Starlink kits, installed anywhere in Nigeria</h3>
            <p className="muted" style={{ margin: 0 }}>Buy the kit from us or bring your own. We mount the dish, run the cable and set up your Wi-Fi at home or in the office. If your connection drops later, we troubleshoot it.</p>
            <ul className="checks"><li>Starlink kits for sale</li><li>Dish mounting on your roof or a pole, in any state</li><li>Router setup, plus troubleshooting when the signal drops</li></ul>
            <div style={{ marginTop: 'auto', paddingTop: 8 }}><Link to="/services/starlink" className="btn btn-amber">Buy or book Starlink <span className="ic">{Icon.arrow}</span></Link></div>
          </div></div>
          <div className="shell" style={{ borderRadius: 34, padding: 8 }}><div className="core" style={{ borderRadius: 27, padding: 28, gap: 12 }}>
            <div style={{ color: '#FCB040', fontSize: 13, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>Custom desktops</div>
            <h3 style={{ fontSize: 28 }}>A PC built for the work you do</h3>
            <p className="muted" style={{ margin: 0 }}>Tell us what you run and your budget. We pick the parts, build the machine and test it before you collect it.</p>
            <span className="tag" style={{ background: 'rgba(143,227,180,.1)', color: '#8FE3B4' }}>1-year manufacturer warranty</span>
            <div className="row" style={{ gap: 10 }}>
              <div className="panel" style={{ flex: '1 1 160px', padding: 16 }}><strong>For you</strong><div className="muted" style={{ fontSize: 14 }}>Gaming, video editing, design, home office</div></div>
              <div className="panel" style={{ flex: '1 1 160px', padding: 16 }}><strong>For your business</strong><div className="muted" style={{ fontSize: 14 }}>Office desktops and workstations, ordered in bulk</div></div>
            </div>
            <div style={{ marginTop: 'auto', paddingTop: 8 }}><Link to="/services/custom-pc" className="btn btn-amber">Get a build quote <span className="ic">{Icon.arrow}</span></Link></div>
          </div></div>
        </div>
      </section>

      <section className="wrap section">
        <h2 className="h2" style={{ marginBottom: 26 }}>Shop by category</h2>
        <div className="bento">
          <Link className="lift big" to="/shop?category=phones">{Icon.phone}<div><div style={{ fontFamily: 'var(--head)', fontSize: 34, fontWeight: 700 }}>Phones</div><div className="muted">New and pre-owned</div><div style={{ color: '#FCB040', fontWeight: 600, marginTop: 16 }}>Browse phones →</div></div></Link>
          <Link className="lift" to="/shop?category=laptops"><div style={{ fontFamily: 'var(--head)', fontSize: 24, fontWeight: 600 }}>Laptops</div><div className="muted">Business, student and creative</div></Link>
          <Link className="lift" to="/shop?category=printers"><div style={{ fontFamily: 'var(--head)', fontSize: 24, fontWeight: 600 }}>Printers &amp; consumables</div><div className="muted">Printers, toner, ink, paper</div></Link>
          <Link className="lift wide" to="/shop?category=accessories"><div style={{ fontFamily: 'var(--head)', fontSize: 24, fontWeight: 600 }}>Accessories &amp; smartwatches</div><div className="muted">Chargers, earbuds, watches, cables, cases</div></Link>
        </div>
      </section>

      <section className="wrap section">
        <div className="between" style={{ marginBottom: 26 }}>
          <h2 className="h2">New arrivals</h2>
          <div role="tablist" aria-label="Filter" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 999, background: 'rgba(255,255,255,.05)', border: '1px solid rgba(255,255,255,.08)' }}>
            {[['all', 'All'], ['new', 'New'], ['pre-owned', 'Pre-owned']].map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className="btn btn-sm" style={{ minHeight: 44, background: tab === k ? '#F5F5F6' : 'transparent', color: tab === k ? '#1B1C1E' : '#C9C9CE' }}>{l}</button>
            ))}
          </div>
        </div>
        <div className="grid-products">{feat.map((p) => <ProductCard key={p.id} p={p} cfg={cfg} />)}</div>
      </section>

      <section className="wrap section">
        <h2 className="h2" style={{ fontSize: 32, marginBottom: 18 }}>Shop by brand</h2>
        <div className="brand-grid">
          {['Apple', 'Samsung', 'HP', 'Lenovo', 'Dell', 'Tecno', 'Infinix', 'Canon'].map((b) => <Link key={b} className="lift" to={`/shop?brand=${b}`}>{b}</Link>)}
        </div>
      </section>

      <section className="wrap section">
        <Link to="/repair" className="panel row" style={{ color: '#F5F5F6', justifyContent: 'space-between' }}>
          <span className="row" style={{ gap: 14 }}><span style={{ color: '#FCB040' }}>{Icon.wrench}</span><span><strong>Something broken?</strong><br /><span className="muted" style={{ fontSize: 14 }}>Describe the fault and a technician replies on WhatsApp before you bring it in.</span></span></span>
          <span style={{ color: '#FCB040', fontWeight: 600 }}>Report a fault →</span>
        </Link>
      </section>

      <section className="wrap section" style={{ maxWidth: 820 }}>
        <h2 className="h2" style={{ fontSize: 34, textAlign: 'center', marginBottom: 22 }}>Questions people ask us</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <details className="faq"><summary>How long does delivery take, and what does it cost?</summary><p>We deliver anywhere in Nigeria. {(cfg && cfg.deliveryInfo) || ''} You can also collect in store, Mon–Sat, 9am–6pm.</p></details>
          <details className="faq"><summary>What does the 1-month warranty cover?</summary><p>Every pre-owned device. If a fault shows up that you didn't cause through damage or water, we repair or replace the device.</p></details>
          <details className="faq"><summary>Where do you install Starlink?</summary><p>Anywhere in Nigeria. Send your location and we'll book a date. You can buy the kit from us or use one you already own.</p></details>
          <details className="faq"><summary>Can you build desktops for my whole office?</summary><p>Yes. Tell us how many machines you need and what your team runs, and we'll send a quote. Each build carries the 1-year manufacturer warranty.</p></details>
          <details className="faq"><summary>How can I pay?</summary><p>By card (Visa, Mastercard, Verve) or bank transfer when you check out. We ship once payment clears.</p></details>
        </div>
      </section>
    </main>
  );
}
