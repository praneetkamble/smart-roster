import { useMemo, useState } from 'react';
import { Index, fmtDate } from '../core';
import type { Holiday, LeaveType } from '../core';
import { uid, useStore } from '../store';

export function LeavePage() {
  const { state, updateDs } = useStore();
  const ds = state.ds;
  const ix = useMemo(() => new Index(ds), [ds]);
  const [lv, setLv] = useState({ employeeId: '', start: '', end: '', type: 'PLANNED' as LeaveType, note: '' });
  const [co, setCo] = useState({ employeeId: '', date: '', note: '' });
  const [hol, setHol] = useState<Holiday>({ date: '', name: '', scope: 'NATIONAL' });
  const sorted = [...ds.leaves].sort((a, b) => a.start.localeCompare(b.start));

  return (
    <div className="page">
      <div className="page-h"><h2>Leave, comp-offs & holidays</h2></div>
      <p className="muted small intro">Changes here are hard constraints for the next generation. An existing roster is re-checked straight away; use Regenerate on the roster, or the Change tab, to act on it.</p>
      <div className="three-col">
        <section className="card">
          <h3>Approved leave</h3>
          <div className="form">
            <select value={lv.employeeId} onChange={(e) => setLv({ ...lv, employeeId: e.target.value })}>
              <option value="">Employee…</option>
              {ds.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <div className="row">
              <input type="date" value={lv.start} onChange={(e) => setLv({ ...lv, start: e.target.value, end: lv.end < e.target.value ? e.target.value : lv.end })} />
              <input type="date" value={lv.end} min={lv.start} onChange={(e) => setLv({ ...lv, end: e.target.value })} />
            </div>
            <div className="row">
              <select value={lv.type} onChange={(e) => setLv({ ...lv, type: e.target.value as LeaveType })}>
                <option value="PLANNED">Planned</option><option value="SICK">Sick</option><option value="UNPLANNED">Unplanned</option>
              </select>
              <input placeholder="Note" value={lv.note} onChange={(e) => setLv({ ...lv, note: e.target.value })} />
            </div>
            <button className="btn" onClick={() => { if (lv.employeeId && lv.start && lv.end >= lv.start) { updateDs((d) => ({ ...d, leaves: [...d.leaves, { id: uid('lv'), ...lv, note: lv.note || undefined }] }), `Leave added: ${ix.empName(lv.employeeId)} ${lv.start} → ${lv.end}`); setLv({ ...lv, start: '', end: '', note: '' }); } }}>Add leave</button>
          </div>
          <ul className="list">
            {sorted.map((l) => (
              <li key={l.id}>
                <div><strong>{ix.empName(l.employeeId)}</strong> <span className="muted small">{l.type.toLowerCase()}</span></div>
                <div className="small">{fmtDate(l.start)}{l.end !== l.start && ` → ${fmtDate(l.end)}`} {l.note && <span className="muted">· {l.note}</span>}</div>
                <button className="link bad" onClick={() => updateDs((d) => ({ ...d, leaves: d.leaves.filter((x) => x.id !== l.id) }), `Leave removed: ${ix.empName(l.employeeId)} ${l.start}`)}>Remove</button>
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h3>Approved comp-offs</h3>
          <p className="muted small">A comp-off is a day off owed for working a holiday or weekly off. Holidays worked are listed as Info issues on the roster.</p>
          <div className="form">
            <select value={co.employeeId} onChange={(e) => setCo({ ...co, employeeId: e.target.value })}>
              <option value="">Employee…</option>
              {ds.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <div className="row">
              <input type="date" value={co.date} onChange={(e) => setCo({ ...co, date: e.target.value })} />
              <input placeholder="Earned for…" value={co.note} onChange={(e) => setCo({ ...co, note: e.target.value })} />
            </div>
            <button className="btn" onClick={() => { if (co.employeeId && co.date) { updateDs((d) => ({ ...d, compOffs: [...d.compOffs, { id: uid('co'), ...co, note: co.note || undefined }] }), `Comp-off added: ${ix.empName(co.employeeId)} ${co.date}`); setCo({ ...co, date: '', note: '' }); } }}>Add comp-off</button>
          </div>
          <ul className="list">
            {ds.compOffs.map((c) => (
              <li key={c.id}>
                <div><strong>{ix.empName(c.employeeId)}</strong></div>
                <div className="small">{fmtDate(c.date)} {c.note && <span className="muted">· {c.note}</span>}</div>
                <button className="link bad" onClick={() => updateDs((d) => ({ ...d, compOffs: d.compOffs.filter((x) => x.id !== c.id) }))}>Remove</button>
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h3>Public holidays</h3>
          <p className="muted small">Assumed calendar for a Mumbai office (national + Maharashtra). Check against the official notification before publishing.</p>
          <div className="form">
            <div className="row">
              <input type="date" value={hol.date} onChange={(e) => setHol({ ...hol, date: e.target.value })} />
              <select value={hol.scope} onChange={(e) => setHol({ ...hol, scope: e.target.value as Holiday['scope'] })}>
                <option value="NATIONAL">National</option><option value="MAHARASHTRA">Maharashtra</option><option value="COMPANY">Company</option>
              </select>
            </div>
            <input placeholder="Holiday name" value={hol.name} onChange={(e) => setHol({ ...hol, name: e.target.value })} />
            <button className="btn" onClick={() => { if (hol.date && hol.name && !ds.holidays.some((h) => h.date === hol.date)) { updateDs((d) => ({ ...d, holidays: [...d.holidays, hol].sort((a, b) => a.date.localeCompare(b.date)) }), `Holiday added: ${hol.name} ${hol.date}`); setHol({ date: '', name: '', scope: 'NATIONAL' }); } }}>Add holiday</button>
          </div>
          <ul className="list">
            {ds.holidays.map((h) => (
              <li key={h.date}>
                <div><strong>{h.name}</strong> <span className="muted small">{h.scope.toLowerCase()}</span></div>
                <div className="small">{fmtDate(h.date)} {h.date.slice(0, 4)}</div>
                <button className="link bad" onClick={() => updateDs((d) => ({ ...d, holidays: d.holidays.filter((x) => x.date !== h.date) }), `Holiday removed: ${h.name}`)}>Remove</button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
