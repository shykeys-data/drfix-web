import { Badge, Card, EmptyState, ErrorNote, ExportLink, Link, Loading, PageHead, Pager, SearchInput, Select, Stat, ago, day, int, label, naira, qs, useAdmin, useFilters, waLink } from './kit.jsx';

export function Customers() {
  const [f, set] = useFilters({ q: '', sort: 'recent', page: '1' });
  const { data, error, reload } = useAdmin(`/admin/customers${qs({ q: f.q, sort: f.sort, page: f.page })}`);
  return (
    <>
      <PageHead title="Customers" sub="Everyone who has placed an order, grouped by phone number.">
        <ExportLink href="/admin/reports/export/customers.csv" />
      </PageHead>
      <div className="ad-toolbar">
        <SearchInput value={f.q} onChange={(q) => set({ q })} placeholder="Search name, phone or email" />
        <Select label="Sort" value={f.sort} onChange={(sort) => set({ sort })} options={[['recent', 'Most recent'], ['spend', 'Top spenders'], ['orders', 'Most orders']]} />
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {!data ? <Loading /> : !data.rows.length ? <EmptyState title="No customers yet">Customers appear here after their first order.</EmptyState> : (
        <Card pad={false}>
          <div className="table-scroll">
            <table className="ad-table">
              <thead><tr><th>Customer</th><th>Phone</th><th className="num">Orders</th><th className="num">Spent</th><th>Last order</th></tr></thead>
              <tbody>
                {data.rows.map((c) => (
                  <tr key={c.phone} className="ad-row-link" onClick={(e) => { if (!e.target.closest('a')) e.currentTarget.querySelector('a').click(); }}>
                    <td><Link to={`/admin/customers/${encodeURIComponent(c.phone)}`}><strong>{c.name}</strong></Link>{c.email && <div className="muted small">{c.email}</div>}</td>
                    <td>{c.phone}</td>
                    <td className="num">{c.paidOrders}<span className="muted"> / {c.orders}</span></td>
                    <td className="num">{naira(c.spend)}</td>
                    <td>{ago(c.lastOrder)}</td>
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

const TYPE = { repair: 'Repair', starlink: 'Starlink', custom_pc: 'Custom PC' };

export function CustomerDetail({ phone }) {
  const { data: c, error, reload } = useAdmin(`/admin/customers/${encodeURIComponent(phone)}`);
  if (error && !c) return <ErrorNote error={error} onRetry={reload} />;
  if (!c) return <Loading />;
  return (
    <>
      <PageHead title={c.name} sub={`Customer since ${day(c.firstOrder)}`} back={{ to: '/admin/customers', label: 'Customers' }}>
        <a className="btn btn-amber btn-sm" href={waLink(c.phone)} target="_blank" rel="noopener">WhatsApp</a>
        <a className="btn btn-ghost btn-sm" href={`tel:${c.phone}`}>Call</a>
        {c.email && <a className="btn btn-ghost btn-sm" href={`mailto:${c.email}`}>Email</a>}
      </PageHead>
      <div className="ad-stats">
        <Stat label="Total spent" value={naira(c.spend)} />
        <Stat label="Paid orders" value={int(c.paidOrders)} hint={`${int(c.orders)} placed`} />
        <Stat label="Average order" value={naira(c.paidOrders ? Math.round(c.spend / c.paidOrders) : 0)} />
        <Stat label="Last order" value={ago(c.lastOrder)} />
      </div>
      <div className="ad-grid-2">
        <Card title="Orders" className="span-2" pad={false}>
          <div className="table-scroll">
            <table className="ad-table">
              <thead><tr><th>Order</th><th>Items</th><th className="num">Total</th><th>Status</th></tr></thead>
              <tbody>{c.orders.map((o) => (
                <tr key={o.id}><td><Link to={`/admin/orders/${o.id}`}><strong>{o.ref}</strong></Link><div className="muted small">{day(o.createdAt)}</div></td><td className="ad-clip">{o.items}</td><td className="num">{naira(o.total)}</td><td><Badge status={o.status} /></td></tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
        <Card title="Contact">
          <p className="ad-kv">{c.phone}</p>
          {c.email && <p className="ad-kv">{c.email}</p>}
          {c.addresses.length > 0 && <><h3 className="ad-h3">Delivery addresses</h3>{c.addresses.map((a) => <p key={a} className="ad-kv muted">{a}</p>)}</>}
        </Card>
        <Card title="Service requests">
          {c.requests.length ? (
            <ul className="ad-list">{c.requests.map((r) => <li key={r.id}><Link to={`/admin/requests/${r.id}`}>{r.ref} · {TYPE[r.type]}</Link><Badge status={r.status}>{label(r.status)}</Badge></li>)}</ul>
          ) : <p className="muted" style={{ margin: 0 }}>None.</p>}
        </Card>
      </div>
    </>
  );
}
