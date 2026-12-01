import { useMemo, useState } from 'react';
import { CALENDAR_LABEL, Index, WEEKDAY_SHORT } from '../core';
import type { Assignment, CalendarType, CoverageRule, Weekday } from '../core';
import { uid, useStore } from '../store';

export function BrandsPage() {
  const { state, updateDs } = useStore();
  const ds = state.ds;
  const ix = useMemo(() => new Index(ds), [ds]);
  const [brandId, setBrandId] = useState(ds.brands[0]?.id ?? '');
  const [newBrand, setNewBrand] = useState('');
  const [newProc, setNewProc] = useState({ code: '', name: '' });
  const brand = ds.brands.find((b) => b.id === brandId);
  const rules = ds.rules.filter((r) => r.brandId === brandId);
  const asgs = ds.assignments.filter((a) => a.brandId === brandId);
  const [asgDraft, setAsgDraft] = useState<{ employeeId: string; processId: string; role: Assignment['role']; allocationPct: number }>({ employeeId: '', processId: '', role: 'PRIMARY', allocationPct: 50 });

  const setRule = (id: string, patch: Partial<CoverageRule>, label?: string) =>
    updateDs((d) => ({ ...d, rules: d.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) }), label);

  const addBrand = () => {
    if (!newBrand.trim()) return;
    const id = uid('b');
    updateDs((d) => ({ ...d, brands: [...d.brands, { id, name: newBrand.trim(), podId: d.pods[0]?.id ?? '' }] }), `Added brand ${newBrand}`);
    setBrandId(id);
    setNewBrand('');
  };

  return (
    <div className="page">
      <div className="page-h">
        <h2>Brands, rules & assignments</h2>
        <div className="row">
          <input placeholder="New brand name" value={newBrand} onChange={(e) => setNewBrand(e.target.value)} data-testid="new-brand" />
          <button className="btn primary" onClick={addBrand} data-testid="add-brand">Add brand</button>
        </div>
      </div>
      <div className="brands-layout">
        <nav className="brand-list">
          {ds.pods.map((p) => (
            <div key={p.id}>
              <div className="eyebrow">{p.name}</div>
              {ds.brands.filter((b) => b.podId === p.id).map((b) => {
                const people = new Set(ds.assignments.filter((a) => a.brandId === b.id && a.role === 'PRIMARY').map((a) => a.employeeId)).size;
                return (
                  <button key={b.id} className={b.id === brandId ? 'on' : ''} onClick={() => setBrandId(b.id)}>
                    {b.name} <span className="muted small">{people === 1 ? 'single' : `${people} people`}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        {brand && (
          <div className="brand-detail">
            <div className="card">
              <div className="row">
                <label>Brand<input value={brand.name} onChange={(e) => updateDs((d) => ({ ...d, brands: d.brands.map((b) => (b.id === brandId ? { ...b, name: e.target.value } : b)) }))} /></label>
                <label>Pod
                  <select value={brand.podId} onChange={(e) => updateDs((d) => ({ ...d, brands: d.brands.map((b) => (b.id === brandId ? { ...b, podId: e.target.value } : b)) }), `Moved ${brand.name} to another pod`)}>
                    {ds.pods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </label>
                <button
                  className="btn ghost bad"
                  onClick={() => {
                    if (!confirm(`Remove ${brand.name} with its rules and assignments?`)) return;
                    updateDs((d) => ({ ...d, brands: d.brands.filter((b) => b.id !== brandId), rules: d.rules.filter((r) => r.brandId !== brandId), assignments: d.assignments.filter((a) => a.brandId !== brandId) }), `Removed brand ${brand.name}`);
                    setBrandId(ds.brands.find((b) => b.id !== brandId)?.id ?? '');
                  }}
                >
                  Remove brand
                </button>
              </div>
            </div>

            <div className="card">
              <h3>Operating rules per process</h3>
              <p className="muted small">This is the brand's calendar: when each process must be staffed and by how many. Individual working days are planned separately in the roster.</p>
              <table className="tbl rules">
                <thead><tr><th>Process</th><th>Calendar</th><th>Min</th><th>Per weekday</th><th>Hours</th><th>Date overrides</th><th /></tr></thead>
                <tbody>
                  {rules.map((r) => (
                    <tr key={r.id} data-testid={`rule-${r.processId}`}>
                      <td><strong>{ix.processById.get(r.processId)?.code}</strong></td>
                      <td>
                        <select value={r.calendar} onChange={(e) => setRule(r.id, { calendar: e.target.value as CalendarType }, `${brand.name} ${r.processId} calendar → ${CALENDAR_LABEL[e.target.value as CalendarType]}`)}>
                          {(Object.keys(CALENDAR_LABEL) as CalendarType[]).map((c) => <option key={c} value={c}>{CALENDAR_LABEL[c]}</option>)}
                        </select>
                      </td>
                      <td><input className="num-in" type="number" min={0} value={r.minStaff} onChange={(e) => setRule(r.id, { minStaff: Number(e.target.value) }, `${brand.name} ${r.processId} minimum → ${e.target.value}`)} /></td>
                      <td>
                        <div className="wd-mins">
                          {WEEKDAY_SHORT.map((w, i) => (
                            <label key={w} title={`Minimum on ${w} (blank = default)`}>
                              <span>{w[0]}</span>
                              <input
                                value={r.minStaffByWeekday[i as Weekday] ?? ''}
                                placeholder="·"
                                onChange={(e) => {
                                  const m = { ...r.minStaffByWeekday };
                                  if (e.target.value === '') delete m[i as Weekday];
                                  else m[i as Weekday] = Number(e.target.value);
                                  setRule(r.id, { minStaffByWeekday: m });
                                }}
                              />
                            </label>
                          ))}
                        </div>
                      </td>
                      <td className="nowrap">
                        <input className="time-in" type="time" value={r.shiftStart} onChange={(e) => setRule(r.id, { shiftStart: e.target.value }, `${brand.name} ${r.processId} hours changed`)} data-testid={`start-${r.processId}`} />–
                        <input className="time-in" type="time" value={r.shiftEnd} onChange={(e) => setRule(r.id, { shiftEnd: e.target.value }, `${brand.name} ${r.processId} hours changed`)} data-testid={`end-${r.processId}`} />
                      </td>
                      <td className="small">
                        {r.dateOverrides.map((o, i) => (
                          <div key={i}>
                            {o.date}: {o.minStaff} {o.note && <span className="muted">({o.note})</span>}{' '}
                            <button className="link bad" onClick={() => setRule(r.id, { dateOverrides: r.dateOverrides.filter((_, j) => j !== i) })}>×</button>
                          </div>
                        ))}
                        <OverrideAdder onAdd={(o) => setRule(r.id, { dateOverrides: [...r.dateOverrides, o] }, `${brand.name} ${r.processId}: ${o.date} needs ${o.minStaff}`)} />
                      </td>
                      <td><button className="link bad" onClick={() => updateDs((d) => ({ ...d, rules: d.rules.filter((x) => x.id !== r.id) }), `Removed ${brand.name} ${r.processId} rule`)}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="row">
                <span className="muted small">Add process:</span>
                {ds.processes.filter((p) => !rules.some((r) => r.processId === p.id)).map((p) => (
                  <button key={p.id} className="chip chip-btn" onClick={() => updateDs((d) => ({ ...d, rules: [...d.rules, { id: uid('r'), brandId, processId: p.id, calendar: 'MON_SAT_EXCEPT_PH', minStaff: 1, minStaffByWeekday: {}, dateOverrides: [], shiftStart: '10:00', shiftEnd: '19:00' }] }), `${brand.name}: added ${p.code}`)}>
                    + {p.code}
                  </button>
                ))}
              </div>
            </div>

            <div className="card">
              <h3>Who works on {brand.name}</h3>
              <table className="tbl">
                <thead><tr><th>Employee</th><th>Process</th><th>Role</th><th>Allocation</th><th /></tr></thead>
                <tbody>
                  {asgs.map((a) => (
                    <tr key={a.id}>
                      <td>{ix.empName(a.employeeId)}</td>
                      <td>{ix.processById.get(a.processId)?.code}</td>
                      <td>
                        <select value={a.role} onChange={(e) => updateDs((d) => ({ ...d, assignments: d.assignments.map((x) => (x.id === a.id ? { ...x, role: e.target.value as Assignment['role'] } : x)) }), `${ix.empName(a.employeeId)} role on ${brand.name} changed`)}>
                          <option value="PRIMARY">Primary</option>
                          <option value="BACKUP">Trained backup</option>
                        </select>
                      </td>
                      <td>{a.role === 'PRIMARY' ? <><input className="num-in" type="number" value={a.allocationPct} onChange={(e) => updateDs((d) => ({ ...d, assignments: d.assignments.map((x) => (x.id === a.id ? { ...x, allocationPct: Number(e.target.value) } : x)) }))} />%</> : '—'}</td>
                      <td><button className="link bad" onClick={() => updateDs((d) => ({ ...d, assignments: d.assignments.filter((x) => x.id !== a.id) }), `Removed ${ix.empName(a.employeeId)} from ${brand.name} ${a.processId}`)}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="row">
                <select value={asgDraft.employeeId} onChange={(e) => setAsgDraft({ ...asgDraft, employeeId: e.target.value })} data-testid="asg-emp">
                  <option value="">Employee…</option>
                  {ds.employees.filter((e) => e.active).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
                <select value={asgDraft.processId} onChange={(e) => setAsgDraft({ ...asgDraft, processId: e.target.value })} data-testid="asg-proc">
                  <option value="">Process…</option>
                  {rules.map((r) => <option key={r.processId} value={r.processId}>{ix.processById.get(r.processId)?.code}</option>)}
                </select>
                <select value={asgDraft.role} onChange={(e) => setAsgDraft({ ...asgDraft, role: e.target.value as Assignment['role'] })} data-testid="asg-role">
                  <option value="PRIMARY">Primary</option>
                  <option value="BACKUP">Trained backup</option>
                </select>
                {asgDraft.role === 'PRIMARY' && <input className="num-in" type="number" value={asgDraft.allocationPct} onChange={(e) => setAsgDraft({ ...asgDraft, allocationPct: Number(e.target.value) })} />}
                <button
                  className="btn"
                  data-testid="asg-add"
                  onClick={() => {
                    if (!asgDraft.employeeId || !asgDraft.processId) return;
                    updateDs((d) => ({ ...d, assignments: [...d.assignments, { id: uid('a'), brandId, ...asgDraft, allocationPct: asgDraft.role === 'PRIMARY' ? asgDraft.allocationPct : 0 }] }), `${ix.empName(asgDraft.employeeId)} assigned to ${brand.name} ${asgDraft.processId} (${asgDraft.role.toLowerCase()})`);
                  }}
                >
                  Add assignment
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <h3>Processes</h3>
        <div className="chips">
          {ds.processes.map((p) => <span key={p.id} className="chip">{p.code} · {p.name}</span>)}
        </div>
        <div className="row">
          <input placeholder="Code (e.g. COD)" value={newProc.code} onChange={(e) => setNewProc({ ...newProc, code: e.target.value.toUpperCase() })} />
          <input placeholder="Name" value={newProc.name} onChange={(e) => setNewProc({ ...newProc, name: e.target.value })} />
          <button className="btn" onClick={() => { if (newProc.code && newProc.name && !ds.processes.some((p) => p.id === newProc.code)) { updateDs((d) => ({ ...d, processes: [...d.processes, { id: newProc.code, code: newProc.code, name: newProc.name }] }), `Added process ${newProc.code}`); setNewProc({ code: '', name: '' }); } }}>Add process</button>
        </div>
      </div>
    </div>
  );
}

function OverrideAdder({ onAdd }: { onAdd: (o: { date: string; minStaff: number; note?: string }) => void }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState('');
  const [min, setMin] = useState(2);
  const [note, setNote] = useState('');
  if (!open) return <button className="link" onClick={() => setOpen(true)}>+ date</button>;
  return (
    <div className="override-add">
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <input className="num-in" type="number" min={0} value={min} onChange={(e) => setMin(Number(e.target.value))} />
      <input placeholder="note" value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="btn sm" onClick={() => { if (date) { onAdd({ date, minStaff: min, note: note || undefined }); setOpen(false); setDate(''); setNote(''); } }}>Add</button>
    </div>
  );
}
