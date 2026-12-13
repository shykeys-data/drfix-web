import { useEffect, useState } from 'react';
import { api } from '../lib.js';
import { Field } from '../ui.jsx';
import { Badge, Card, EmptyState, ErrorNote, Link, Loading, PageHead, Pager, SearchInput, Select, ago, label, naira, numOrNull, qs, useAdmin, useFilters, useSubmit, waLink, when } from './kit.jsx';

const TYPE = { repair: 'Repair', starlink: 'Starlink', custom_pc: 'Custom PC' };
const STATUSES = ['new', 'contacted', 'in_progress', 'done', 'closed'];
const summary = (d) => Object.entries(d || {}).filter(([, v]) => v && (!Array.isArray(v) || v.length)).slice(0, 3).map(([, v]) => (Array.isArray(v) ? v.join(', ') : String(v))).join(' · ');

export function Requests({ me }) {
  const [f, set] = useFilters({ type: '', status: 'open', assigned: '', q: '', page: '1' });
  const { data, error, reload } = useAdmin(`/admin/requests${qs(f)}`);
  return (
    <>
      <PageHead title="Service requests" sub="Repairs, Starlink installs and custom PC builds." />
      <div className="ad-tabs">
        {[['', 'All types'], ['repair', 'Repairs'], ['starlink', 'Starlink'], ['custom_pc', 'Custom PCs']].map(([v, l]) => <button key={v} type="button" className={`chip${f.type === v ? ' on' : ''}`} onClick={() => set({ type: v })}>{l}</button>)}
      </div>
      <div className="ad-toolbar">
        <SearchInput value={f.q} onChange={(q) => set({ q })} placeholder="Search ref, name, phone or details" />
        <Select label="Status" value={f.status} onChange={(status) => set({ status })} options={[['open', 'Open'], ['', 'Any status'], ...STATUSES.map((s) => [s, label(s)])]} />
        <Select label="Assigned" value={f.assigned} onChange={(assigned) => set({ assigned })} options={[['', 'Anyone'], ['me', 'Assigned to me'], ['none', 'Not assigned']]} />
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {!data ? <Loading /> : !data.rows.length ? <EmptyState title="No requests here">New requests from the website appear here.</EmptyState> : (
        <Card pad={false}>
          <div className="table-scroll">
            <table className="ad-table">
              <thead><tr><th>Request</th><th>Customer</th><th>Details</th><th>Assigned</th><th className="num">Quote</th><th>Status</th></tr></thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.id} className="ad-row-link" onClick={(e) => { if (!e.target.closest('a')) e.currentTarget.querySelector('a').click(); }}>
                    <td><Link to={`/admin/requests/${r.id}`}><strong>{r.ref}</strong></Link><div className="muted small">{TYPE[r.type]} · {ago(r.createdAt)}</div></td>
                    <td>{r.name}<div className="muted small">{r.phone}</div></td>
                    <td className="ad-clip">{summary(r.details)}</td>
                    <td>{r.assignee ? r.assignee.name : <span className="muted">—</span>}</td>
                    <td className="num">{r.quotedPrice === null ? <span className="muted">—</span> : naira(r.quotedPrice)}</td>
                    <td><Badge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={(p) => set({ page: String(p) })} />}
      {me.role === 'technician' && <p className="muted small">Tip: “Assigned to me” shows only your jobs.</p>}
    </>
  );
}

const pretty = (k) => k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export function RequestDetail({ id }) {
  const { data: r, error, reload, setData } = useAdmin(`/admin/requests/${id}`);
  const people = useAdmin('/admin/requests/assignees');
  const [form, setForm] = useState(null);
  const [comment, setComment] = useState('');
  useEffect(() => { if (r) setForm({ status: r.status, assignedTo: r.assignee ? String(r.assignee.id) : '', quotedPrice: r.quotedPrice ?? '', internalNote: r.internalNote }); }, [r]);
  const save = useSubmit(async (extra = {}) => {
    const next = await api(`/admin/requests/${id}`, { method: 'PATCH', body: { ...form, assignedTo: form.assignedTo || null, quotedPrice: numOrNull(form.quotedPrice), ...extra } });
    setData(next);
  });
  if (error && !r) return <ErrorNote error={error} onRetry={reload} />;
  if (!r || !form) return <Loading />;
  const msg = `Hi ${r.name.split(' ')[0]}, this is DrFix about your ${TYPE[r.type].toLowerCase()} request ${r.ref}.${r.quotedPrice !== null ? ` The quote is ${naira(r.quotedPrice)}.` : ''}`;
  return (
    <>
      <PageHead title={`${TYPE[r.type]} request ${r.ref}`} sub={`Received ${when(r.createdAt)}`} back={{ to: '/admin/requests', label: 'Service requests' }}>
        <Badge status={r.status} />
      </PageHead>
      <div className="ad-grid-2 ad-detail">
        <Card title="What the customer asked for" className="span-2">
          <dl className="ad-dl">
            {Object.entries(r.details).filter(([, v]) => v !== '' && v !== null && (!Array.isArray(v) || v.length)).map(([k, v]) => (
              <div key={k}><dt>{pretty(k)}</dt><dd>{Array.isArray(v) ? v.join(', ') : String(v)}</dd></div>
            ))}
          </dl>
        </Card>
        <Card title="Customer">
          <p className="ad-kv"><strong>{r.name}</strong></p>
          <p className="ad-kv"><a href={`tel:${r.phone}`}>{r.phone}</a>{r.email && <> · <a href={`mailto:${r.email}`}>{r.email}</a></>}</p>
          <p className="ad-kv muted">Prefers {r.channel === 'email' ? 'email' : 'WhatsApp'}</p>
          <div className="row" style={{ marginTop: 12 }}>
            <a className="btn btn-amber btn-sm" href={waLink(r.phone, msg)} target="_blank" rel="noopener">WhatsApp</a>
            <Link className="btn btn-ghost btn-sm" to={`/admin/customers/${encodeURIComponent(r.phone)}`}>Customer history</Link>
          </div>
        </Card>
        <Card title="Handle this request">
          <form onSubmit={(e) => { e.preventDefault(); save.run(); }}>
            <Field label="Status" id="r-status"><select id="r-status" className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></Field>
            <Field label="Assigned to" id="r-assign"><select id="r-assign" className="input" value={form.assignedTo} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}><option value="">Nobody yet</option>{(people.data || []).map((p) => <option key={p.id} value={p.id}>{p.name} ({label(p.role)})</option>)}</select></Field>
            <Field label="Quote (₦)" id="r-quote"><input id="r-quote" className="input" inputMode="numeric" value={form.quotedPrice} onChange={(e) => setForm({ ...form, quotedPrice: e.target.value.replace(/[^\d]/g, '') })} /></Field>
            <Field label="Private note (staff only)" id="r-note"><textarea id="r-note" className="input" rows={3} value={form.internalNote} onChange={(e) => setForm({ ...form, internalNote: e.target.value })} /></Field>
            {save.error && <div className="error" role="alert">{save.error}</div>}
            <button className="btn btn-amber btn-block" style={{ marginTop: 16 }} disabled={save.busy}>{save.busy ? 'Saving…' : 'Save'}</button>
          </form>
        </Card>
        <Card title="Timeline" className="span-2">
          <ol className="ad-timeline">
            <li><div><strong>Request received</strong> via the website</div><div className="muted small">{when(r.createdAt)}</div></li>
            {r.events.map((e) => <li key={e.id} className={`t-${e.type}`}><div>{e.type === 'comment' ? <><strong>Comment</strong> · {e.note}</> : e.note}</div><div className="muted small">{when(e.at)}{e.by ? ` · ${e.by}` : ''}</div></li>)}
          </ol>
          <form className="ad-note-form" onSubmit={async (e) => { e.preventDefault(); if (!comment.trim()) return; await save.run({ comment }); setComment(''); }}>
            <label className="sr-only" htmlFor="r-comment">Add a comment</label>
            <input id="r-comment" className="input" value={comment} maxLength={1000} onChange={(e) => setComment(e.target.value)} placeholder="Add a comment, e.g. Called customer, picking up Tuesday" />
            <button className="btn btn-ghost btn-sm" disabled={!comment.trim() || save.busy}>Add</button>
          </form>
        </Card>
      </div>
    </>
  );
}
