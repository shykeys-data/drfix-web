import { useEffect, useState } from 'react';
import { api } from '../lib.js';
import { Field } from '../ui.jsx';
import { Badge, Card, ErrorNote, Loading, PageHead, useAdmin, useSubmit } from './kit.jsx';

export function Settings() {
  const { data, error, reload } = useAdmin('/admin/settings');
  const [s, setS] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (data) setS(data); }, [data]);
  const save = useSubmit(async () => { await api('/admin/settings', { method: 'PUT', body: s }); setMsg('Saved'); });
  if (error && !s) return <ErrorNote error={error} onRetry={reload} />;
  if (!s) return <Loading />;
  const set = (k) => (e) => { setMsg(''); setS({ ...s, [k]: e.target.value }); };
  return (
    <>
      <PageHead title="Settings" sub="Shop details shown to customers." />
      <form onSubmit={(e) => { e.preventDefault(); save.run(); }}>
        <Card title="Delivery">
          <Field label="Delivery fee (₦)" id="s-fee" hint="Added at checkout when the customer chooses delivery."><input className="input" id="s-fee" inputMode="numeric" value={s.delivery_fee || '0'} onChange={set('delivery_fee')} /></Field>
          <Field label="Delivery times and fees (shown in the FAQ)" id="s-del"><textarea className="input" id="s-del" rows={3} value={s.delivery_info || ''} onChange={set('delivery_info')} /></Field>
        </Card>
        <Card title="Shop">
          <Field label="Shop address" id="s-addr" hint="Shown on the site and on invoices."><input className="input" id="s-addr" value={s.shop_address || ''} onChange={set('shop_address')} /></Field>
          <Field label="Returns policy" id="s-ret"><textarea className="input" id="s-ret" rows={4} value={s.returns_policy || ''} onChange={set('returns_policy')} /></Field>
        </Card>
        {save.error && <div className="error" role="alert">{save.error}</div>}
        <div className="row" style={{ marginTop: 8 }}><button className="btn btn-amber" disabled={save.busy}>{save.busy ? 'Saving…' : 'Save settings'}</button>{msg && <span className="muted" role="status">{msg}</span>}</div>
      </form>
    </>
  );
}

export function Account({ me }) {
  const [done, setDone] = useState(false);
  const s = useSubmit(async (current, next) => { await api('/auth/password', { method: 'POST', body: { current, next } }); setDone(true); });
  return (
    <>
      <PageHead title="My account" />
      <Card title="Profile">
        <p className="ad-kv"><strong>{me.name}</strong> <Badge status={me.role} /></p>
        <p className="ad-kv muted">{me.email}</p>
      </Card>
      <Card title="Change password">
        <form style={{ maxWidth: 420 }} onSubmit={(e) => {
          e.preventDefault(); setDone(false);
          const f = new FormData(e.currentTarget);
          if (f.get('next') !== f.get('again')) { s.setError("The new passwords don't match"); return; }
          s.run(f.get('current'), f.get('next')).then(() => e.target.reset());
        }}>
          <Field label="Current password" id="ac-cur"><input className="input" id="ac-cur" name="current" type="password" autoComplete="current-password" required /></Field>
          <Field label="New password (12+ characters)" id="ac-new"><input className="input" id="ac-new" name="next" type="password" minLength={12} autoComplete="new-password" required /></Field>
          <Field label="New password again" id="ac-again"><input className="input" id="ac-again" name="again" type="password" minLength={12} autoComplete="new-password" required /></Field>
          {s.error && <div className="error" role="alert">{s.error}</div>}
          {done && <p className="tone-green" role="status">Password changed. Other devices have been signed out.</p>}
          <button className="btn btn-amber" style={{ marginTop: 18 }} disabled={s.busy}>Change password</button>
        </form>
      </Card>
    </>
  );
}
