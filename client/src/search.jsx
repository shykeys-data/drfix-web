// Instant search: results and suggestions appear while the shopper types.
// Used in the header (desktop), the full-screen search sheet (mobile) and the shop page.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api, naira, navigate, useLocation } from './lib.js';
import { Icon, Thumb } from './ui.jsx';

const POPULAR = ['iPhone', 'Samsung Galaxy', 'HP laptop', 'MacBook', 'Starlink kit', 'Printer ink', 'Power bank', 'Smartwatch'];
const QUICK_CATEGORIES = [
  ['Phones', '/shop?category=phones'], ['Laptops', '/shop?category=laptops'], ['Printers & consumables', '/shop?category=printers'],
  ['Accessories', '/shop?category=accessories'], ['Starlink', '/services/starlink'], ['Custom PCs', '/services/custom-pc']
];

// ---------- Recent searches (this browser only) ----------
const RECENT_KEY = 'drfix:recent-searches';
function readRecent() {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(v) ? v.slice(0, 5) : []; } catch { return []; }
}
function saveRecent(q) {
  const t = q.trim();
  if (!t) return;
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([t, ...readRecent().filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 5))); } catch { /* storage unavailable */ }
}
function clearRecent() { try { localStorage.removeItem(RECENT_KEY); } catch { /* ignore */ } }

// ---------- Mobile search sheet store ----------
let sheetOpen = false;
const sheetListeners = new Set();
export const searchSheet = {
  open() { sheetOpen = true; sheetListeners.forEach((l) => l()); },
  close() { sheetOpen = false; sheetListeners.forEach((l) => l()); }
};
const useSheetOpen = () => useSyncExternalStore((l) => { sheetListeners.add(l); return () => sheetListeners.delete(l); }, () => sheetOpen);

// ---------- Fetching (debounced, cached, latest-wins) ----------
const cache = new Map();
function useSearchResults(q, delay = 120) {
  const [state, setState] = useState({ q: '', data: null, loading: false });
  useEffect(() => {
    const term = q.trim();
    if (!term) { setState({ q: '', data: null, loading: false }); return undefined; }
    if (cache.has(term.toLowerCase())) { setState({ q: term, data: cache.get(term.toLowerCase()), loading: false }); return undefined; }
    setState((s) => ({ ...s, loading: true }));
    let alive = true;
    const t = setTimeout(() => {
      api(`/search?q=${encodeURIComponent(term)}`).then(
        (data) => { cache.set(term.toLowerCase(), data); if (alive) setState({ q: term, data, loading: false }); },
        () => { if (alive) setState((s) => ({ ...s, loading: false })); }
      );
    }, delay);
    return () => { alive = false; clearTimeout(t); };
  }, [q, delay]);
  return state;
}

// Wraps each typed word inside the text in <mark>.
function Highlight({ text, q }) {
  const words = q.trim().split(/\s+/).filter((w) => w.length > 0).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return text;
  const parts = String(text).split(new RegExp(`(${words.join('|')})`, 'ig'));
  return parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

const goSearch = (q) => { saveRecent(q); navigate(`/shop?q=${encodeURIComponent(q.trim())}`); };

/**
 * variant: 'header' | 'sheet' | 'page'
 * live (page only): onLive(q) is called while typing so the product grid updates instantly.
 */
export function SearchBox({ variant = 'header', initial = '', onLive, autoFocus = false, onDone, trailing = null }) {
  const [q, setQ] = useState(initial);
  const [open, setOpen] = useState(variant === 'sheet');
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState(readRecent);
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const liveTimer = useRef(null);
  const { data, loading, q: resultQ } = useSearchResults(q);
  const listId = `sres-${variant}`;
  const showProducts = variant !== 'page';

  useEffect(() => { setQ((cur) => (cur.trim() === initial.trim() ? cur : initial)); }, [initial]);
  useEffect(() => { if (autoFocus && inputRef.current) inputRef.current.focus(); }, [autoFocus]);
  useEffect(() => () => clearTimeout(liveTimer.current), []);

  // Close when the pointer goes down outside the box.
  useEffect(() => {
    if (variant === 'sheet') return undefined;
    const onDown = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [variant]);

  const finish = () => {
    setOpen(variant === 'sheet');
    setActive(-1);
    if (variant === 'header') { setQ(''); if (inputRef.current) inputRef.current.blur(); }
    if (onDone) onDone();
  };

  // Build one flat list of choices so arrow keys can walk through every section.
  const term = q.trim();
  const fresh = data && resultQ.toLowerCase() === term.toLowerCase();
  const sections = [];
  if (!term) {
    if (recent.length) sections.push({ title: 'Recent searches', clear: true, items: recent.map((r) => ({ key: `r-${r}`, kind: 'text', icon: 'clock', label: r, go: () => goSearch(r) })) });
    sections.push({ title: 'Popular right now', chips: true, items: POPULAR.map((p) => ({ key: `p-${p}`, kind: 'chip', label: p, go: () => goSearch(p) })) });
    sections.push({ title: 'Browse', chips: true, items: QUICK_CATEGORIES.map(([l, to]) => ({ key: `c-${to}`, kind: 'chip', label: l, go: () => navigate(to) })) });
  } else if (fresh) {
    const sugg = data.suggestions.map((s) => ({ key: `s-${s}`, kind: 'text', icon: 'search', label: s, go: () => goSearch(s) }));
    const cats = data.categories.map((c) => ({ key: `cat-${c.slug}`, kind: 'text', icon: 'grid', label: c.name, hint: 'Category', go: () => navigate(`/shop?category=${c.slug}`) }));
    if (sugg.length || cats.length) sections.push({ title: 'Suggestions', items: [...sugg, ...cats] });
    if (showProducts && data.products.length) {
      sections.push({
        title: data.fuzzy ? 'Close matches' : 'Products',
        items: data.products.map((p) => ({ key: `prod-${p.slug}`, kind: 'product', p, go: () => { saveRecent(term); navigate(`/product/${p.slug}`); } }))
      });
    }
    if (data.total > 0) sections.push({ items: [{ key: 'all', kind: 'all', label: `See all ${data.total} result${data.total === 1 ? '' : 's'} for “${term}”`, go: () => goSearch(term) }] });
  }
  const flat = sections.flatMap((s) => s.items);
  const noResults = term && fresh && data.total === 0;

  const choose = (item) => { item.go(); finish(); };

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => (flat.length ? (i + 1) % flat.length : -1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (flat.length ? (i <= 0 ? flat.length - 1 : i - 1) : -1)); }
    else if (e.key === 'Escape') {
      if (variant === 'sheet') searchSheet.close();
      else { setOpen(false); setActive(-1); }
    }
  };

  const onSubmit = (e) => {
    e.preventDefault();
    if (active >= 0 && flat[active]) return choose(flat[active]);
    if (!term) return undefined;
    if (variant === 'page') { saveRecent(term); if (onLive) onLive(term); setOpen(false); return undefined; }
    goSearch(term);
    return finish();
  };

  const onChange = (e) => {
    const v = e.target.value;
    setQ(v);
    setOpen(true);
    setActive(-1);
    if (onLive) { clearTimeout(liveTimer.current); liveTimer.current = setTimeout(() => onLive(v.trim()), 250); }
  };

  let idx = -1;
  const optId = (i) => `${listId}-o${i}`;
  const panel = (
    <div className={`sdrop${variant === 'sheet' ? ' sdrop-sheet' : ''}`} id={listId} role="listbox" aria-label="Search suggestions">
      {noResults && (
        <div className="sempty">
          <strong>No matches for “{term}”</strong>
          <span className="muted">Check the spelling, or try a brand like Apple, Samsung or HP.</span>
        </div>
      )}
      {sections.map((s) => (
        <div className="ssec" key={s.title || 'all'} role="group" aria-label={s.title || 'All results'}>
          {s.title && (
            <div className="shead">
              <span>{s.title}</span>
              {s.clear && <button type="button" className="slink" onClick={() => { clearRecent(); setRecent([]); }}>Clear</button>}
            </div>
          )}
          <div className={s.chips ? 'schips' : 'slist'}>
            {s.items.map((item) => {
              idx += 1;
              const i = idx;
              const props = {
                key: item.key, id: optId(i), role: 'option', 'aria-selected': active === i,
                onMouseEnter: () => setActive(i), onPointerDown: (e) => e.preventDefault(), onClick: () => choose(item)
              };
              if (item.kind === 'chip') return <button type="button" className="schip" {...props}>{item.label}</button>;
              if (item.kind === 'product') {
                const p = item.p;
                return (
                  <div className="sopt sprod" {...props}>
                    <Thumb p={p} size={28} />
                    <span className="sprod-body">
                      <span className="sprod-name"><Highlight text={[p.name, p.storage].filter(Boolean).join(' ')} q={term} /></span>
                      <span className="sprod-meta">{p.brand} · {p.condition === 'pre-owned' ? 'Pre-owned' : 'New'}{p.inStock ? '' : ' · Out of stock'}</span>
                      <span className="sprod-price sprod-price-sm">{p.price !== null ? naira(p.price) : 'Ask for price'}</span>
                    </span>
                    <span className="sprod-price sprod-price-lg">{p.price !== null ? naira(p.price) : 'Ask for price'}</span>
                  </div>
                );
              }
              if (item.kind === 'all') return <div className="sopt sall" {...props}>{item.label}<span aria-hidden="true">{Icon.arrow}</span></div>;
              return (
                <div className="sopt" {...props}>
                  <span className="sicon" aria-hidden="true">{item.icon === 'clock' ? CLOCK : item.icon === 'grid' ? Icon.grid : Icon.search}</span>
                  <span className="slabel"><Highlight text={item.label} q={term} /></span>
                  {item.hint && <span className="shint">{item.hint}</span>}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  const hasPanel = sections.length > 0 || noResults;
  return (
    <div className={`sbox sbox-${variant}`} ref={rootRef}>
      <div className="srow">
      <form className="search" role="search" onSubmit={onSubmit}>
        {Icon.search}
        <label htmlFor={`q-${variant}`} className="sr-only">Search products</label>
        <input
          ref={inputRef}
          id={`q-${variant}`}
          name="q"
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && hasPanel}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? optId(active) : undefined}
          autoComplete="off"
          enterKeyHint="search"
          placeholder={variant === 'page' ? 'Search phones, laptops, printers…' : 'Search phones, laptops, printers, accessories…'}
          value={q}
          onChange={onChange}
          onFocus={() => { setRecent(readRecent()); setOpen(true); }}
          onKeyDown={onKey}
        />
        {loading && term ? <span className="sspin" aria-hidden="true" /> : null}
        {q && <button type="button" className="sclear" aria-label="Clear search" onClick={() => { setQ(''); setActive(-1); if (onLive) onLive(''); inputRef.current && inputRef.current.focus(); }}>×</button>}
      </form>
      {trailing}
      </div>
      {open && hasPanel && panel}
      <span className="sr-only" aria-live="polite">{fresh ? (data.total ? `${data.total} results` : 'No results') : ''}</span>
    </div>
  );
}

const CLOCK = <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></svg>;

// Full-screen search for phones; opened from the tab bar.
export function SearchSheet() {
  const isOpen = useSheetOpen();
  const loc = useLocation();
  useEffect(() => { searchSheet.close(); }, [loc]);
  useEffect(() => {
    if (!isOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [isOpen]);
  if (!isOpen) return null;
  return (
    <div className="ssheet" role="dialog" aria-modal="true" aria-label="Search">
      <SearchBox
        variant="sheet"
        autoFocus
        onDone={() => searchSheet.close()}
        trailing={<button type="button" className="btn btn-ghost btn-sm scancel" onClick={() => searchSheet.close()}>Cancel</button>}
      />
    </div>
  );
}
