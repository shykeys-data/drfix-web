import { Card, ErrorNote, ExportLink, Loading, PageHead, Select, Stat, int, naira, qs, useFilters, useAdmin, daysAgo, lagosToday } from './kit.jsx';
import { BarList } from './charts.jsx';

const PRESETS = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last 12 months'], ['month', 'This month'], ['custom', 'Custom']];

export default function Reports({ me }) {
  const costs = me.perms.includes('costs');
  const [f, set] = useFilters({ preset: '30', from: '', to: '', group: '' });
  let from = f.from; let to = f.to;
  if (f.preset !== 'custom') {
    to = lagosToday();
    from = f.preset === 'month' ? `${to.slice(0, 8)}01` : daysAgo(Number(f.preset) - 1);
  }
  const group = f.group || (f.preset === '365' ? 'month' : f.preset === '90' ? 'week' : 'day');
  const query = qs({ from, to, group });
  const { data: r, error, reload } = useAdmin(from && to ? `/admin/reports/sales${query}` : null);
  const t = r && r.totals;
  return (
    <>
      <PageHead title="Reports" sub="Sales are counted when an order is paid. Revenue is item sales, excluding delivery.">
        <ExportLink href={`/admin/reports/sales${query}&format=csv`}>Export sales CSV</ExportLink>
      </PageHead>
      <div className="ad-toolbar">
        <Select label="Period" value={f.preset} onChange={(preset) => set({ preset, from: preset === 'custom' ? from : '', to: preset === 'custom' ? to : '' })} options={PRESETS} />
        {f.preset === 'custom' && <>
          <label className="ad-date"><span className="muted">From</span><input className="input" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} /></label>
          <label className="ad-date"><span className="muted">To</span><input className="input" type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} /></label>
        </>}
        <Select label="Group by" value={group} onChange={(g) => set({ group: g })} options={[['day', 'By day'], ['week', 'By week'], ['month', 'By month']]} />
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {f.preset === 'custom' && (!from || !to) ? <p className="muted">Choose a start and end date.</p> : !r ? <Loading /> : (
        <>
          <div className="ad-stats">
            <Stat label="Revenue" value={naira(t.revenue || 0)} hint={`${int(t.orders || 0)} orders · ${int(t.units || 0)} units`} />
            <Stat label="Average order" value={naira(t.orders ? Math.round((t.revenue || 0) / t.orders) : 0)} />
            {costs && <Stat label="Profit" value={naira(t.profit || 0)} tone="green" hint={t.margin !== null && t.margin !== undefined ? `${t.margin}% margin` : ''} />}
            <Stat label="Delivery fees collected" value={naira(t.deliveryFees)} />
          </div>
          {costs && t.unitsWithoutCost > 0 && <div className="ad-alert tone-amber">{int(t.unitsWithoutCost)} units sold had no cost price, so they're left out of profit. Add cost prices on the products to fix this.</div>}
          <div className="ad-grid-2">
            <Card title="By category"><BarList rows={r.byCategory} sub={(x) => `${int(x.units)} units${costs ? ` · profit ${naira(x.profit)}` : ''}`} /></Card>
            <Card title="By brand"><BarList rows={r.byBrand} sub={(x) => `${int(x.units)} units${costs ? ` · profit ${naira(x.profit)}` : ''}`} /></Card>
            <Card title="Top products" className="span-2"><BarList rows={r.byProduct} valueKey="units" format={(n) => `${int(n)} sold`} sub={(x) => `${naira(x.revenue)}${costs ? ` · profit ${naira(x.profit)}` : ''}`} /></Card>
            <Card title={`Sales ${group === 'day' ? 'by day' : group === 'week' ? 'by week' : 'by month'}`} className="span-2" pad={false}>
              {r.rows.length ? (
                <div className="table-scroll">
                  <table className="ad-table">
                    <thead><tr><th>{group === 'month' ? 'Month' : group === 'week' ? 'Week starting' : 'Date'}</th><th className="num">Orders</th><th className="num">Units</th><th className="num">Revenue</th>{costs && <><th className="num">Cost</th><th className="num">Profit</th><th className="num">Margin</th></>}</tr></thead>
                    <tbody>{r.rows.map((x) => (
                      <tr key={x.period}><td>{x.period}</td><td className="num">{int(x.orders)}</td><td className="num">{int(x.units)}</td><td className="num">{naira(x.revenue)}</td>{costs && <><td className="num">{naira(x.cost)}</td><td className="num tone-green">{naira(x.profit)}</td><td className="num">{x.margin === null ? '—' : `${x.margin}%`}</td></>}</tr>
                    ))}</tbody>
                    <tfoot><tr className="ad-total"><td>Total</td><td className="num">{int(t.orders)}</td><td className="num">{int(t.units)}</td><td className="num">{naira(t.revenue)}</td>{costs && <><td className="num">{naira(t.cost)}</td><td className="num tone-green">{naira(t.profit)}</td><td className="num">{t.margin === null ? '—' : `${t.margin}%`}</td></>}</tr></tfoot>
                  </table>
                </div>
              ) : <p className="muted" style={{ padding: 20, margin: 0 }}>No paid orders in this period.</p>}
            </Card>
            <Card title="Payment methods">
              {r.byPayment.length ? <ul className="ad-list">{r.byPayment.map((p) => <li key={p.label}><span>{p.label === 'transfer' ? 'Bank transfer' : 'Card (Paystack)'}</span><span>{int(p.orders)} orders · <strong>{naira(p.total)}</strong></span></li>)}</ul> : <p className="muted" style={{ margin: 0 }}>None yet.</p>}
            </Card>
            <Card title="Other exports">
              <div className="row">
                <ExportLink href="/admin/reports/export/orders.csv">Orders</ExportLink>
                <ExportLink href="/admin/reports/export/products.csv">Products</ExportLink>
                {me.perms.includes('customers') && <ExportLink href="/admin/reports/export/customers.csv">Customers</ExportLink>}
                {me.perms.includes('inventory') && <ExportLink href="/admin/reports/export/stock-movements.csv">Stock history</ExportLink>}
              </div>
              <p className="muted small">CSV files open in Excel or Google Sheets.</p>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
