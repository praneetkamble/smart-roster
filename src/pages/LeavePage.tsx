import { useMemo, useState } from 'react';
import { Index, fmtDate } from '../core';
import type { Holiday, LeaveType } from '../core';
import { uid, useStore } from '../store';
import { FormMsg } from '../components/ui';

type Msg = { kind: 'ok' | 'err'; text: string } | null;

export function LeavePage() {
  const { state, updateDs } = useStore();
  const ds = state.ds;
  const ix = useMemo(() => new Index(ds), [ds]);
  const [lv, setLv] = useState({ employeeId: '', start: '', end: '', type: 'PLANNED' as LeaveType, note: '' });
  const [co, setCo] = useState({ employeeId: '', date: '', note: '' });
  const [hol, setHol] = useState<Holiday>({ date: '', name: '', scope: 'NATIONAL' });
  const [lvMsg, setLvMsg] = useState<Msg>(null);
  const [coMsg, setCoMsg] = useState<Msg>(null);
  const [holMsg, setHolMsg] = useState<Msg>(null);
  const addLeave = () => {
    if (!lv.employeeId) return setLvMsg({ kind: 'err', text: 'Pick an employee.' });
    if (!lv.start || !lv.end) return setLvMsg({ kind: 'err', text: 'Pick both dates.' });
    if (lv.end < lv.start) return setLvMsg({ kind: 'err', text: 'End date is before start date.' });
    const clash = ds.leaves.find((l) => l.employeeId === lv.employeeId && l.start <= lv.end && lv.start <= l.end);
    if (clash) return setLvMsg({ kind: 'err', text: `Overlaps existing leave ${clash.start} → ${clash.end}. Remove or change that one first.` });
    updateDs((d) => ({ ...d, leaves: [...d.leaves, { id: uid('lv'), ...lv, note: lv.note.trim() || undefined }] }), `Leave added: ${ix.empName(lv.employeeId)} ${lv.start} → ${lv.end}`);
    setLvMsg({ kind: 'ok', text: `Leave added for ${ix.empName(lv.employeeId)}. Regenerate the roster (or use Handle a change) to apply it.` });
    setLv({ ...lv, start: '', end: '', note: '' });
  };
  const addCo = () => {
    if (!co.employeeId || !co.date) return setCoMsg({ kind: 'err', text: 'Pick an employee and a date.' });
    if (ds.compOffs.some((c) => c.employeeId === co.employeeId && c.date === co.date)) return setCoMsg({ kind: 'err', text: 'That comp-off is already recorded.' });
    updateDs((d) => ({ ...d, compOffs: [...d.compOffs, { id: uid('co'), ...co, note: co.note.trim() || undefined }] }), `Comp-off added: ${ix.empName(co.employeeId)} ${co.date}`);
    setCoMsg({ kind: 'ok', text: 'Comp-off added.' });
    setCo({ ...co, date: '', note: '' });
  };
  const addHol = () => {
    if (!hol.date || !hol.name.trim()) return setHolMsg({ kind: 'err', text: 'Pick a date and enter a name.' });
    if (ds.holidays.some((h) => h.date === hol.date)) return setHolMsg({ kind: 'err', text: `${hol.date} is already a holiday.` });
    updateDs((d) => ({ ...d, holidays: [...d.holidays, { ...hol, name: hol.name.trim() }].sort((a, b) => a.date.localeCompare(b.date)) }), `Holiday added: ${hol.name.trim()} ${hol.date}`);
    setHolMsg({ kind: 'ok', text: 'Holiday added.' });
    setHol({ date: '', name: '', scope: 'NATIONAL' });
  };
  const sorted = [...ds.leaves].sort((a, b) => a.start.localeCompare(b.start));

  return (
    <div className="page">
      <div className="page-h"><div><div className="eyebrow">Availability</div><h2>Leave, comp-offs & holidays</h2></div></div>
      <p className="meta intro">Changes here are hard constraints for the next generation. An existing roster is re-checked straight away; use Regenerate on the roster, or the Change tab, to act on it.</p>
      <div className="three-col">
        <section className="card">
          <div className="section-h">Approved leave</div>
          <div className="form">
            <select data-testid="lv-emp" value={lv.employeeId} onChange={(e) => setLv({ ...lv, employeeId: e.target.value })}>
              <option value="">Employee…</option>
              {ds.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <div className="row">
              <input data-testid="lv-start" type="date" value={lv.start} onChange={(e) => setLv({ ...lv, start: e.target.value, end: lv.end < e.target.value ? e.target.value : lv.end })} />
              <input data-testid="lv-end" type="date" value={lv.end} min={lv.start} onChange={(e) => setLv({ ...lv, end: e.target.value })} />
            </div>
            <div className="row">
              <select value={lv.type} onChange={(e) => setLv({ ...lv, type: e.target.value as LeaveType })}>
                <option value="PLANNED">Planned</option><option value="SICK">Sick</option><option value="UNPLANNED">Unplanned</option>
              </select>
              <input placeholder="Note" value={lv.note} onChange={(e) => setLv({ ...lv, note: e.target.value })} />
            </div>
            <button className="btn" onClick={addLeave} data-testid="add-leave">Add leave</button>
            <FormMsg msg={lvMsg} />
          </div>
          <ul className="list">
            {sorted.map((l) => (
              <li key={l.id}>
                <div><strong>{ix.empName(l.employeeId)}</strong> <span className="meta">{l.type.toLowerCase()}</span></div>
                <div className="small">{fmtDate(l.start)}{l.end !== l.start && ` → ${fmtDate(l.end)}`} {l.note && <span className="meta">· {l.note}</span>}</div>
                <button className="link bad" data-testid="remove-leave" onClick={() => updateDs((d) => ({ ...d, leaves: d.leaves.filter((x) => x.id !== l.id) }), `Leave removed: ${ix.empName(l.employeeId)} ${l.start}`)}>Remove</button>
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <div className="section-h">Approved comp-offs</div>
          <p className="meta">A comp-off is a day off owed for working a holiday or weekly off. Holidays worked are listed as Info issues on the roster.</p>
          <div className="form">
            <select data-testid="co-emp" value={co.employeeId} onChange={(e) => setCo({ ...co, employeeId: e.target.value })}>
              <option value="">Employee…</option>
              {ds.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <div className="row">
              <input data-testid="co-date" type="date" value={co.date} onChange={(e) => setCo({ ...co, date: e.target.value })} />
              <input placeholder="Earned for…" value={co.note} onChange={(e) => setCo({ ...co, note: e.target.value })} />
            </div>
            <button className="btn" onClick={addCo} data-testid="add-co">Add comp-off</button>
            <FormMsg msg={coMsg} />
          </div>
          <ul className="list">
            {ds.compOffs.map((c) => (
              <li key={c.id}>
                <div><strong>{ix.empName(c.employeeId)}</strong></div>
                <div className="small">{fmtDate(c.date)} {c.note && <span className="meta">· {c.note}</span>}</div>
                <button className="link bad" data-testid="remove-co" onClick={() => updateDs((d) => ({ ...d, compOffs: d.compOffs.filter((x) => x.id !== c.id) }))}>Remove</button>
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <div className="section-h">Public holidays</div>
          <p className="meta">Assumed calendar for a Mumbai office (national + Maharashtra). Check against the official notification before publishing.</p>
          <div className="form">
            <div className="row">
              <input data-testid="hol-date" type="date" value={hol.date} onChange={(e) => setHol({ ...hol, date: e.target.value })} />
              <select value={hol.scope} onChange={(e) => setHol({ ...hol, scope: e.target.value as Holiday['scope'] })}>
                <option value="NATIONAL">National</option><option value="MAHARASHTRA">Maharashtra</option><option value="COMPANY">Company</option>
              </select>
            </div>
            <input data-testid="hol-name" placeholder="Holiday name" value={hol.name} onChange={(e) => setHol({ ...hol, name: e.target.value })} />
            <button className="btn" onClick={addHol} data-testid="add-hol">Add holiday</button>
            <FormMsg msg={holMsg} />
          </div>
          <ul className="list">
            {ds.holidays.map((h) => (
              <li key={h.date}>
                <div><strong>{h.name}</strong> <span className="meta">{h.scope.toLowerCase()}</span></div>
                <div className="small">{fmtDate(h.date)} {h.date.slice(0, 4)}</div>
                <button className="link bad" data-testid="remove-hol" onClick={() => updateDs((d) => ({ ...d, holidays: d.holidays.filter((x) => x.date !== h.date) }), `Holiday removed: ${h.name}`)}>Remove</button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
