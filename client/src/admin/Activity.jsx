import { Card, EmptyState, ErrorNote, Loading, PageHead, Pager, Select, label, qs, useAdmin, useFilters, when } from './kit.jsx';

const ACTIONS = {
  login: 'Signed in', login_failed: 'Failed sign-in', password_changed: 'Changed password', order_status: 'Changed order status',
  order_note: 'Added an order note', order_resolved: 'Resolved an order alert', product_created: 'Added a product', product_updated: 'Edited a product',
  product_hidden: 'Hid a product', product_duplicated: 'Duplicated a product', products_bulk: 'Bulk-edited products', products_imported: 'Imported products',
  stock_adjusted: 'Adjusted stock', request_updated: 'Updated a service request', staff_created: 'Added a staff member', staff_updated: 'Changed a staff account',
  staff_password_reset: "Reset someone's password", settings_updated: 'Changed settings', photo_uploaded: 'Uploaded a photo',
  orders_exported: 'Exported orders', products_exported: 'Exported products', customers_exported: 'Exported customers', report_exported: 'Exported a report'
};

function detail(e) {
  const d = e.details || {};
  if (e.action === 'order_status') return `${label(d.from)} → ${label(d.to)}`;
  if (e.action === 'stock_adjusted') return `${label(d.reason)} ${d.change > 0 ? '+' : ''}${d.change} (now ${d.balance})`;
  if (e.action === 'products_bulk') return `${label(d.action)} on ${d.count}`;
  if (e.action === 'login_failed') return d.email;
  if (d.name) return d.name;
  if (d.changes) return d.changes.join('; ');
  return '';
}

export default function Activity() {
  const [f, set] = useFilters({ entity: '', page: '1' });
  const { data, error, reload } = useAdmin(`/admin/audit${qs(f)}`);
  return (
    <>
      <PageHead title="Activity log" sub="Who did what in the back office." />
      <div className="ad-toolbar">
        <Select label="Area" value={f.entity} onChange={(entity) => set({ entity })} options={[['', 'Everything'], ['order', 'Orders'], ['product', 'Products and stock'], ['request', 'Service requests'], ['admin', 'Accounts and sign-ins'], ['settings', 'Settings']]} />
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {!data ? <Loading /> : !data.rows.length ? <EmptyState title="Nothing recorded yet" /> : (
        <Card pad={false}>
          <div className="table-scroll">
            <table className="ad-table">
              <thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead>
              <tbody>{data.rows.map((e) => (
                <tr key={e.id} className={e.action === 'login_failed' ? 'tone-row-red' : ''}>
                  <td className="small">{when(e.at)}</td>
                  <td>{e.by || <span className="muted">—</span>}</td>
                  <td>{ACTIONS[e.action] || label(e.action)}{e.entityId && <span className="muted"> #{e.entityId}</span>}</td>
                  <td className="small muted ad-clip">{detail(e)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      )}
      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={(p) => set({ page: String(p) })} />}
    </>
  );
}
