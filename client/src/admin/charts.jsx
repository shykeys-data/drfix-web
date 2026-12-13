// Small SVG charts: no chart library needed.
import { useMemo, useState } from 'react';
import { naira, shortNaira, day } from './kit.jsx';

// Revenue (and profit, for owners) by day. Hover or tap a day for its figures.
export function TrendChart({ series, showProfit }) {
  const [hover, setHover] = useState(null);
  const W = 720; const H = 220; const P = { l: 52, r: 12, t: 14, b: 26 };
  const max = useMemo(() => Math.max(1, ...series.map((d) => Math.max(d.revenue, showProfit ? d.profit || 0 : 0))), [series, showProfit]);
  const nice = niceMax(max);
  const x = (i) => P.l + (i * (W - P.l - P.r)) / Math.max(1, series.length - 1);
  const y = (v) => P.t + (H - P.t - P.b) * (1 - Math.max(0, v) / nice);
  const path = (key) => series.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d[key] || 0).toFixed(1)}`).join('');
  const area = `${path('revenue')}L${x(series.length - 1)},${y(0)}L${x(0)},${y(0)}Z`;
  const ticks = [0, 0.5, 1].map((f) => nice * f);
  const step = Math.ceil(series.length / 6);
  const h = hover === null ? null : series[hover];
  return (
    <div className="ad-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sales by day" onPointerLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="rev-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FCB040" stopOpacity=".28" /><stop offset="1" stopColor="#FCB040" stopOpacity="0" /></linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,.07)" />
            <text x={P.l - 8} y={y(t) + 4} textAnchor="end" className="ad-axis">{shortNaira(t)}</text>
          </g>
        ))}
        {series.map((d, i) => (i % step === 0 || i === series.length - 1) && (
          <text key={d.date} x={x(i)} y={H - 6} textAnchor="middle" className="ad-axis">{d.date.slice(8)}/{d.date.slice(5, 7)}</text>
        ))}
        <path d={area} fill="url(#rev-fill)" />
        <path d={path('revenue')} fill="none" stroke="#FCB040" strokeWidth="2.2" strokeLinejoin="round" />
        {showProfit && <path d={path('profit')} fill="none" stroke="#8FE3B4" strokeWidth="1.8" strokeDasharray="5 4" strokeLinejoin="round" />}
        {h && <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={y(0)} stroke="rgba(255,255,255,.25)" />}
        {h && <circle cx={x(hover)} cy={y(h.revenue)} r="4.5" fill="#FCB040" />}
        {series.map((d, i) => (
          <rect key={d.date} x={x(i) - (W - P.l - P.r) / series.length / 2} y={P.t} width={(W - P.l - P.r) / series.length} height={H - P.t - P.b}
            fill="transparent" onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} />
        ))}
      </svg>
      <div className="ad-chart-foot">
        <span className="ad-key"><i style={{ background: '#FCB040' }} />Revenue</span>
        {showProfit && <span className="ad-key"><i style={{ background: '#8FE3B4' }} />Profit</span>}
        <span className="ad-chart-read" aria-live="polite">
          {h ? <>{day(`${h.date}T12:00:00+01:00`)}: <strong>{naira(h.revenue)}</strong> · {h.orders} order{h.orders === 1 ? '' : 's'}{showProfit ? <> · profit {naira(h.profit)}</> : null}</> : 'Hover or tap a day'}
        </span>
      </div>
    </div>
  );
}

function niceMax(v) {
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

// Horizontal bars for ranked lists (top products, categories, brands).
export function BarList({ rows, valueKey = 'revenue', format = naira, sub }) {
  const max = Math.max(1, ...rows.map((r) => r[valueKey] || 0));
  if (!rows.length) return <p className="muted" style={{ margin: 0 }}>No sales in this period.</p>;
  return (
    <ol className="ad-bars">
      {rows.map((r) => (
        <li key={r.id || r.label || r.name}>
          <div className="ad-bar-top">
            <span className="ad-bar-label">{r.label || r.name}</span>
            <strong>{format(r[valueKey] || 0)}</strong>
          </div>
          <div className="ad-bar-track"><div className="ad-bar-fill" style={{ transform: `scaleX(${(r[valueKey] || 0) / max})` }} /></div>
          {sub && <div className="ad-bar-sub muted">{sub(r)}</div>}
        </li>
      ))}
    </ol>
  );
}
