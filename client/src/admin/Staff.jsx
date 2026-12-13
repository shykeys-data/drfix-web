import { useState } from 'react';
import { api } from '../lib.js';
import { Field } from '../ui.jsx';
import { Badge, Card, ErrorNote, Loading, Modal, PageHead, ago, useAdmin, useSubmit } from './kit.jsx';

const ROLES = {
  owner: 'Everything, including cost prices, profit, staff and settings.',
  sales: 'Orders, customers, products, inventory, requests and sales reports. No cost prices, staff or settings.',
  technician: 'Service requests (repairs, Starlink, custom PCs) and looking up products.'
};

function TempPassword({ who, password, onClose }) {
  const [copied, setCopied] = useState(false);
  return (
    <Modal title="Temporary password" onClose={onClose}>
      <p>Give this password to <strong>{who}</strong> privately (in person or by phone). It is shown only once. They'll be asked to choose their own when they first sign in.</p>
      <div className="ad-secret"><code>{password}</code><button type="button" className="btn btn-ghost btn-sm" onClick={async () => { await navigator.clipboard.writeText(password).catch(() => {}); setCopied(true); }}>{copied ? 'Copied' : 'Copy'}</button></div>
      <p className="muted small">Sign-in page: {window.location.origin}/admin</p>
      <div className="ad-modal-actions"><button type="button" className="btn btn-amber" onClick={onClose}>Done</button></div>
    </Modal>
  );
}

function AddStaff({ onClose, onDone }) {
  const [role, setRole] = useState('sales');
  const s = useSubmit(async (body) => { const r = await api('/admin/staff', { method: 'POST', body }); onDone(body.name, r.tempPassword); });
  return (
    <Modal title="Add a staff member" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); s.run({ name: f.get('name'), email: f.get('email'), role }); }}>
        <Field label="Full name" id="st-name"><input id="st-name" name="name" className="input" required minLength={2} maxLength={120} /></Field>
        <Field label="Email (they sign in with this)" id="st-email"><input id="st-email" name="email" type="email" className="input" required /></Field>
        <fieldset className="ad-roles">
          <legend className="lbl">Role</legend>
          {Object.entries(ROLES).map(([k, d]) => (
            <label key={k} className={`ad-role${role === k ? ' on' : ''}`}><input type="radio" name="role" value={k} checked={role === k} onChange={() => setRole(k)} /><span><strong>{k.charAt(0).toUpperCase() + k.slice(1)}</strong><span className="muted small block">{d}</span></span></label>
          ))}
        </fieldset>
        {s.error && <div className="error" role="alert">{s.error}</div>}
        <div className="ad-modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-amber" disabled={s.busy}>Create account</button></div>
      </form>
    </Modal>
  );
}

export default function Staff({ me }) {
  const { data, error, reload } = useAdmin('/admin/staff');
  const [adding, setAdding] = useState(false);
  const [secret, setSecret] = useState(null);
  const [rowError, setRowError] = useState('');
  const update = async (id, body) => { setRowError(''); try { await api(`/admin/staff/${id}`, { method: 'PATCH', body }); reload(); } catch (err) { setRowError(err.message); } };
  const reset = async (a) => { setRowError(''); try { const r = await api(`/admin/staff/${a.id}/reset-password`, { method: 'POST' }); setSecret({ who: a.name, password: r.tempPassword }); reload(); } catch (err) { setRowError(err.message); } };
  return (
    <>
      <PageHead title="Staff" sub="Who can sign in to the back office, and what they can do.">
        <button type="button" className="btn btn-amber btn-sm" onClick={() => setAdding(true)}>Add staff member</button>
      </PageHead>
      <ErrorNote error={error} onRetry={reload} />
      {rowError && <div className="ad-alert tone-red" role="alert">{rowError}</div>}
      {!data ? <Loading /> : (
        <Card pad={false}>
          <div className="table-scroll">
            <table className="ad-table">
              <thead><tr><th>Name</th><th>Role</th><th>Last sign-in</th><th>Status</th><th /></tr></thead>
              <tbody>
                {data.map((a) => (
                  <tr key={a.id} className={a.active ? '' : 'ad-dim'}>
                    <td><strong>{a.name}</strong>{a.id === me.id && <span className="muted"> (you)</span>}<div className="muted small">{a.email}</div></td>
                    <td>
                      <select className="input ad-select" aria-label={`Role for ${a.name}`} value={a.role} disabled={a.id === me.id} onChange={(e) => update(a.id, { role: e.target.value })}>
                        {Object.keys(ROLES).map((r) => <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>)}
                      </select>
                    </td>
                    <td className="small">{a.lastLoginAt ? ago(a.lastLoginAt) : <span className="muted">Never</span>}{a.mustChangePassword && <div className="muted">Waiting for first sign-in</div>}</td>
                    <td>{a.active ? <Badge status="completed">Active</Badge> : <Badge status="closed">Deactivated</Badge>}</td>
                    <td className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                      {a.id !== me.id && <button type="button" className="btn btn-ghost btn-sm" onClick={() => reset(a)}>Reset password</button>}
                      {a.id !== me.id && <button type="button" className="btn btn-ghost btn-sm" onClick={() => update(a.id, { active: !a.active })}>{a.active ? 'Deactivate' : 'Reactivate'}</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <Card title="What each role can do">
        <dl className="ad-dl">{Object.entries(ROLES).map(([k, d]) => <div key={k}><dt><Badge status={k} /></dt><dd>{d}</dd></div>)}</dl>
        <p className="muted small">Deactivating someone or changing their role signs them out straight away.</p>
      </Card>
      {adding && <AddStaff onClose={() => setAdding(false)} onDone={(who, password) => { setAdding(false); setSecret({ who, password }); reload(); }} />}
      {secret && <TempPassword who={secret.who} password={secret.password} onClose={() => setSecret(null)} />}
    </>
  );
}
