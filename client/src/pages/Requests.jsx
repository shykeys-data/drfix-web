import { useState } from 'react';
import { Link, api, useConfig, waLink } from '../lib.js';
import { Field } from '../ui.jsx';

function Done({ refCode, summary, channel, cfg }) {
  const wa = waLink(cfg && cfg.whatsapp, `Hi DrFix, request ${refCode}: ${summary}`);
  return (
    <div className="in" style={{ textAlign: 'center', padding: '24px 0' }}>
      <div style={{ width: 80, height: 80, borderRadius: 40, margin: '0 auto', background: 'rgba(252,176,64,.14)', border: '1px solid rgba(252,176,64,.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg aria-hidden="true" width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#FCB040" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </div>
      <h1 style={{ fontSize: 34, margin: '20px 0 8px' }}>Request received</h1>
      <p className="muted">Your reference is <strong style={{ color: '#F5F5F6' }}>{refCode}</strong>. {channel === 'email' ? 'We will reply by email shortly.' : 'A technician will message you on WhatsApp shortly.'}</p>
      <div className="row" style={{ justifyContent: 'center', marginTop: 22 }}>
        <a className="btn btn-amber" href={channel === 'email' ? `mailto:${(cfg && cfg.supportEmail) || 'support@drfix.ng'}?subject=${encodeURIComponent(`Request ${refCode}`)}&body=${encodeURIComponent(summary)}` : wa}>{channel === 'email' ? 'Open email' : 'Open WhatsApp chat'}</a>
        <Link to="/shop" className="btn btn-ghost">Back to the shop</Link>
      </div>
    </div>
  );
}

function ContactFields({ channel, setChannel }) {
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: '0 14px' }}>
        <Field label="Your name" id="r-name"><input className="input" id="r-name" name="name" autoComplete="name" required minLength={2} /></Field>
        <Field label="Phone number" id="r-phone"><input className="input" id="r-phone" name="phone" type="tel" autoComplete="tel" placeholder="+234" required /></Field>
      </div>
      <p className="lbl" style={{ margin: '20px 0 10px' }}>Reply to me on</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10 }}>
        <button type="button" className={`opt${channel === 'whatsapp' ? ' on' : ''}`} aria-pressed={channel === 'whatsapp'} onClick={() => setChannel('whatsapp')}><strong>WhatsApp</strong><small>Fastest. Chat with a technician</small></button>
        <button type="button" className={`opt${channel === 'email' ? ' on' : ''}`} aria-pressed={channel === 'email'} onClick={() => setChannel('email')}><strong>Email</strong><small>Reply from support@drfix.ng</small></button>
      </div>
      <Field label={channel === 'email' ? 'Email' : 'Email (optional)'} id="r-email"><input className="input" id="r-email" name="email" type="email" autoComplete="email" required={channel === 'email'} /></Field>
    </>
  );
}

function useSubmit(type) {
  const [state, setState] = useState({ busy: false, error: '', ref: null });
  async function send(base, details, summary) {
    setState({ busy: true, error: '', ref: null });
    try {
      const r = await api('/requests', { method: 'POST', body: { type, ...base, details } });
      setState({ busy: false, error: '', ref: r.ref, summary });
      window.scrollTo({ top: 0 });
    } catch (e) {
      setState({ busy: false, error: e.message, ref: null });
    }
  }
  return [state, send];
}

const DEVICES = ['Phone', 'Laptop', 'Tablet', 'Printer', 'Desktop', 'Other'];
const ISSUES = ['Cracked screen', 'Battery drains fast', 'Charging port', "Won't turn on", 'Water damage', 'Speaker or mic', 'Keyboard', 'Software or virus', 'Other'];

export function Repair() {
  const cfg = useConfig();
  const [device, setDevice] = useState('Phone');
  const [issues, setIssues] = useState([]);
  const [drop, setDrop] = useState('walk-in');
  const [channel, setChannel] = useState('whatsapp');
  const [state, send] = useSubmit('repair');
  if (state.ref) return <main className="wrap" style={{ paddingTop: 40, maxWidth: 720 }}><Done refCode={state.ref} summary={state.summary} channel={channel} cfg={cfg} /></main>;

  return (
    <main className="wrap" style={{ paddingTop: 32, maxWidth: 760 }}>
      <h1 style={{ fontSize: 'clamp(32px,5vw,46px)', fontWeight: 700 }}>Report a fault</h1>
      <p className="lead" style={{ marginTop: 8 }}>Tell us what's wrong. A technician replies with the likely fix and price before you bring the device in.</p>
      <form className="panel" style={{ marginTop: 24 }} onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const model = f.get('model');
        send({ name: f.get('name'), phone: f.get('phone'), email: f.get('email') || undefined, channel },
          { device, model, issues, description: f.get('description'), dropOff: drop },
          `${device}${model ? ` (${model})` : ''} - ${issues.join(', ') || 'fault'}`);
      }}>
        <p className="lbl" style={{ marginTop: 0 }}>Device</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))', gap: 8 }}>
          {DEVICES.map((d) => <button key={d} type="button" className={`opt${device === d ? ' on' : ''}`} aria-pressed={device === d} onClick={() => setDevice(d)} style={{ textAlign: 'center', fontWeight: 600 }}>{d}</button>)}
        </div>
        <Field label="Brand and model" id="model"><input className="input" id="model" name="model" placeholder="e.g. iPhone 12, HP EliteBook 840" maxLength={120} /></Field>
        <p className="lbl" style={{ margin: '20px 0 10px' }}>What's wrong? Tick all that apply</p>
        <div className="row" style={{ gap: 8 }}>
          {ISSUES.map((i) => <button key={i} type="button" className={`pill${issues.includes(i) ? ' on' : ''}`} aria-pressed={issues.includes(i)} onClick={() => setIssues(issues.includes(i) ? issues.filter((x) => x !== i) : [...issues, i])}>{i}</button>)}
        </div>
        <Field label="Describe the problem" id="description"><textarea className="input" id="description" name="description" rows={3} maxLength={2000} placeholder="When did it start? What happens?" /></Field>
        <p className="lbl" style={{ margin: '20px 0 10px' }}>Getting the device to us</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10 }}>
          <button type="button" className={`opt${drop === 'walk-in' ? ' on' : ''}`} aria-pressed={drop === 'walk-in'} onClick={() => setDrop('walk-in')}><strong>Walk in</strong><small>Mon–Sat, 9am–6pm</small></button>
          <button type="button" className={`opt${drop === 'pickup' ? ' on' : ''}`} aria-pressed={drop === 'pickup'} onClick={() => setDrop('pickup')}><strong>Book a pickup</strong><small>Anywhere in Nigeria</small></button>
        </div>
        <ContactFields channel={channel} setChannel={setChannel} />
        {state.error && <div className="error" role="alert">{state.error}</div>}
        <button className="btn btn-amber btn-block" type="submit" disabled={state.busy} style={{ marginTop: 22 }}>{state.busy ? 'Sending…' : 'Send repair request'}</button>
      </form>
    </main>
  );
}

export function Starlink() {
  const cfg = useConfig();
  const [need, setNeed] = useState('buy-and-install');
  const [channel, setChannel] = useState('whatsapp');
  const [state, send] = useSubmit('starlink');
  if (state.ref) return <main className="wrap" style={{ paddingTop: 40, maxWidth: 720 }}><Done refCode={state.ref} summary={state.summary} channel={channel} cfg={cfg} /></main>;
  const NEEDS = [['buy-and-install', 'Buy a kit and install it', 'We supply and set up everything'], ['install', 'Install my kit', 'You already have the kit'], ['buy', 'Just buy a kit', 'Delivered nationwide'], ['troubleshoot', 'Fix my connection', 'Signal drops or setup problems']];
  return (
    <main className="wrap" style={{ paddingTop: 32, maxWidth: 760 }}>
      <span className="eyebrow">Starlink · nationwide</span>
      <h1 style={{ fontSize: 'clamp(32px,5vw,46px)', fontWeight: 700, marginTop: 12 }}>Starlink kits, installed anywhere in Nigeria</h1>
      <p className="lead" style={{ marginTop: 8 }}>Buy the kit from us or bring your own. We mount the dish, run the cable and set up your Wi-Fi at home or in the office. If your connection drops later, we troubleshoot it.</p>
      <form className="panel" style={{ marginTop: 24 }} onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        send({ name: f.get('name'), phone: f.get('phone'), email: f.get('email') || undefined, channel },
          { need, location: f.get('location'), notes: f.get('notes') },
          `Starlink: ${NEEDS.find((n) => n[0] === need)[1]} in ${f.get('location')}`);
      }}>
        <p className="lbl" style={{ marginTop: 0 }}>What do you need?</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10 }}>
          {NEEDS.map(([k, l, s]) => <button key={k} type="button" className={`opt${need === k ? ' on' : ''}`} aria-pressed={need === k} onClick={() => setNeed(k)}><strong>{l}</strong><small>{s}</small></button>)}
        </div>
        <Field label="Location (city and state)" id="location"><input className="input" id="location" name="location" required minLength={2} placeholder="e.g. Ikeja, Lagos" /></Field>
        <Field label="Anything we should know?" id="notes"><textarea className="input" id="notes" name="notes" rows={3} maxLength={2000} placeholder="Building type, roof access, rooms that need Wi-Fi…" /></Field>
        <ContactFields channel={channel} setChannel={setChannel} />
        {state.error && <div className="error" role="alert">{state.error}</div>}
        <button className="btn btn-amber btn-block" type="submit" disabled={state.busy} style={{ marginTop: 22 }}>{state.busy ? 'Sending…' : 'Request a Starlink quote'}</button>
      </form>
    </main>
  );
}

export function CustomPc() {
  const cfg = useConfig();
  const [forWho, setForWho] = useState('personal');
  const [channel, setChannel] = useState('whatsapp');
  const [state, send] = useSubmit('custom_pc');
  if (state.ref) return <main className="wrap" style={{ paddingTop: 40, maxWidth: 720 }}><Done refCode={state.ref} summary={state.summary} channel={channel} cfg={cfg} /></main>;
  return (
    <main className="wrap" style={{ paddingTop: 32, maxWidth: 760 }}>
      <span className="eyebrow">Custom desktops</span>
      <h1 style={{ fontSize: 'clamp(32px,5vw,46px)', fontWeight: 700, marginTop: 12 }}>A PC built for the work you do</h1>
      <p className="lead" style={{ marginTop: 8 }}>Tell us what you run and your budget. We pick the parts, build the machine and test it before you collect it. Each build carries the 1-year manufacturer warranty.</p>
      <form className="panel" style={{ marginTop: 24 }} onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const qty = forWho === 'business' ? Number(f.get('quantity') || 1) : 1;
        send({ name: f.get('name'), phone: f.get('phone'), email: f.get('email') || undefined, channel },
          { use: f.get('use'), budget: f.get('budget'), quantity: qty, company: forWho === 'business' ? f.get('company') : undefined },
          `Custom PC x${qty}: ${f.get('use')}`);
      }}>
        <p className="lbl" style={{ marginTop: 0 }}>Who is it for?</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10 }}>
          <button type="button" className={`opt${forWho === 'personal' ? ' on' : ''}`} aria-pressed={forWho === 'personal'} onClick={() => setForWho('personal')}><strong>For me</strong><small>Gaming, editing, design, home office</small></button>
          <button type="button" className={`opt${forWho === 'business' ? ' on' : ''}`} aria-pressed={forWho === 'business'} onClick={() => setForWho('business')}><strong>For my business</strong><small>Office desktops and workstations in bulk</small></button>
        </div>
        <Field label="What will you use it for?" id="use"><input className="input" id="use" name="use" required maxLength={300} placeholder="e.g. 4K video editing in Premiere, or accounting software for 10 staff" /></Field>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: '0 14px' }}>
          <Field label="Budget per PC (optional)" id="budget"><input className="input" id="budget" name="budget" maxLength={60} placeholder="₦" /></Field>
          {forWho === 'business' && <Field label="How many PCs?" id="quantity"><input className="input" id="quantity" name="quantity" type="number" inputMode="numeric" min={1} max={500} defaultValue={5} required /></Field>}
        </div>
        {forWho === 'business' && <Field label="Company name" id="company"><input className="input" id="company" name="company" maxLength={160} autoComplete="organization" /></Field>}
        <ContactFields channel={channel} setChannel={setChannel} />
        {state.error && <div className="error" role="alert">{state.error}</div>}
        <button className="btn btn-amber btn-block" type="submit" disabled={state.busy} style={{ marginTop: 22 }}>{state.busy ? 'Sending…' : 'Get a build quote'}</button>
      </form>
    </main>
  );
}
