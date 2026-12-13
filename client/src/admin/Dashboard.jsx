import { useState } from 'react';
import { Badge, Card, ErrorNote, Link, Loading, PageHead, Select, Stat, ago, int, naira, useAdmin } from './kit.jsx';
import { BarList, TrendChart } from './charts.jsx';

const REQ = { repair: 'Repairs', starlink: 'Starlink', custom_pc: 'Custom PCs' };

export default function Dashboard({ me }) {
  const [days, setDays] = useState('30');
  const { data: d, error, reload } = useAdmin(`/admin/dashboard?days=${days}`);
  const costs = me.perms.includes('costs');
  const greet = (() => { const h = new Date(Date.now() + 3600e3).getUTCHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; })();
  return (
    <>
      <PageHead title={`${greet}, ${(me.name || '').split(' ')[0] || 'there'}`} sub="Here's how DrFix is doing.">
        <Select label="Period" value={days} onChange={setDays} options={[['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last 12 months']]} />
      </PageHead>
      <ErrorNote error={error} onRetry={reload} />
      {!d ? <Loading /> : (
        <>
          {(d.orders.attention > 0 || d.orders.pending > 0 || d.stock.out > 0) && (
            <div className="ad-tasks">
              {d.orders.attention > 0 && <Link to="/admin/orders?attention=1" className="ad-task tone-red"><strong>{d.orders.attention}</strong> order{d.orders.attention === 1 ? ' needs' : 's need'} attention</Link>}
              {d.orders.pending > 0 && <Link to="/admin/orders?status=pending" className="ad-task tone-amber"><strong>{d.orders.pending}</strong> awaiting payment</Link>}
              {d.orders.toFulfil > 0 && <Link to="/admin/orders?status=to_fulfil" className="ad-task tone-blue"><strong>{d.orders.toFulfil}</strong> to pack and send</Link>}
              {d.stock.out > 0 && <Link to="/admin/inventory?filter=out" className="ad-task tone-red"><strong>{d.stock.out}</strong> out of stock</Link>}
            </div>
          )}

          <div className="ad-stats">
            <Stat label="Sales today" value={naira(d.sales.today)} />
            <Stat label="Last 7 days" value={naira(d.sales.week)} />
            <Stat label="This month" value={naira(d.sales.month)} hint={`${int(d.sales.monthOrders)} paid order${d.sales.monthOrders === 1 ? '' : 's'}`} />
            {costs
              ? <Stat label={`Profit, last ${d.days} days`} value={naira(d.sales.periodProfit)} tone="green" hint={d.stock.missingCost ? `${d.stock.missingCost} products have no cost price` : 'From items with a cost price'} />
              : <Stat label="Average order" value={naira(d.sales.avgOrder)} hint={`Last ${d.days} days`} />}
          </div>

          <div className="ad-grid-2">
            <Card title={`Sales, last ${d.days} days`} action={<span className="muted">{naira(d.sales.period)} · {int(d.sales.periodOrders)} orders</span>} className="span-2">
              <TrendChart series={d.series} showProfit={costs} />
            </Card>

            <Card title="Best sellers" action={<Link to="/admin/reports" className="ad-link">Reports</Link>}>
              <BarList rows={d.topProducts} valueKey="qty" format={(n) => `${int(n)} sold`} sub={(r) => naira(r.revenue)} />
            </Card>

            <Card title="Stock to watch" action={<Link to="/admin/inventory?filter=low" className="ad-link">Inventory</Link>}>
              {d.stock.items.length ? (
                <ul className="ad-list">
                  {d.stock.items.map((p) => (
                    <li key={p.id}>
                      <Link to={`/admin/products/${p.id}`}>{p.name}</Link>
                      <Badge status={p.stock <= 0 ? 'out' : 'low'}>{p.stock <= 0 ? 'Out of stock' : `${p.stock} left`}</Badge>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted" style={{ margin: 0 }}>Everything is above its low-stock level.</p>}
              <div className="ad-mini-stats">
                <div><span className="muted">Units in stock</span><strong>{int(d.stock.units)}</strong></div>
                <div><span className="muted">Shelf value</span><strong>{naira(d.stock.retailValue)}</strong></div>
                {costs && <div><span className="muted">At cost</span><strong>{naira(d.stock.costValue)}</strong></div>}
              </div>
            </Card>

            <Card title="Latest orders" action={<Link to="/admin/orders" className="ad-link">All orders</Link>}>
              {d.recentOrders.length ? (
                <ul className="ad-list">
                  {d.recentOrders.map((o) => (
                    <li key={o.id}>
                      <Link to={`/admin/orders/${o.id}`}><strong>{o.ref}</strong> <span className="muted">· {o.customer} · {ago(o.createdAt)}</span></Link>
                      <span className="row" style={{ gap: 8 }}><span className="num">{naira(o.total)}</span><Badge status={o.status} /></span>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted" style={{ margin: 0 }}>No orders yet.</p>}
            </Card>

            <Card title="New service requests" action={<Link to="/admin/requests?status=new" className="ad-link">Open</Link>}>
              <div className="ad-mini-stats">
                {Object.entries(REQ).map(([k, l]) => (
                  <Link key={k} to={`/admin/requests?type=${k}&status=new`}><span className="muted">{l}</span><strong>{int(d.requests[k] || 0)}</strong></Link>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
