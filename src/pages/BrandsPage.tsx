import { useMemo, useState } from 'react';
import { CALENDAR_LABEL, Index, WEEKDAY_SHORT } from '../core';
import type { Assignment, CalendarType, CoverageRule, Weekday } from '../core';
import { uid, useStore } from '../store';
import { CommitInput, FormMsg, IntInput } from '../components/ui';

type Msg = { kind: 'ok' | 'err'; text: string } | null;
// Remembers the open brand while moving between pages in this session.
let lastBrand = '';
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export function BrandsPage() {
  const { state, updateDs } = useStore();
  const ds = state.ds;
  const ix = useMemo(() => new Index(ds), [ds]);
  const [brandSel, setBrandSel] = useState(lastBrand || ds.brands[0]?.id || '');
  const setBrandId = (id: string) => {
    lastBrand = id;
    setBrandSel(id);
  };
  const brandId = ds.brands.some((b) => b.id === brandSel) ? brandSel : ds.brands[0]?.id ?? '';
  const [newBrand, setNewBrand] = useState('');
  const [brandMsg, setBrandMsg] = useState<Msg>(null);
  const [newProc, setNewProc] = useState({ code: '', name: '' });
  const [procMsg, setProcMsg] = useState<Msg>(null);
  const [asgMsg, setAsgMsg] = useState<Msg>(null);
  const brand = ds.brands.find((b) => b.id === brandId);
  const rules = ds.rules.filter((r) => r.brandId === brandId);
  const asgs = ds.assignments.filter((a) => a.brandId === brandId);
  const [asgDraft, setAsgDraft] = useState<{ employeeId: string; processId: string; role: Assignment['role']; allocationPct: number }>({ employeeId: '', processId: '', role: 'PRIMARY', allocationPct: 50 });

  const setRule = (id: string, patch: Partial<CoverageRule>, label?: string) =>
    updateDs((d) => ({ ...d, rules: d.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) }), label);

  const addBrand = () => {
    const name = newBrand.trim().replace(/\s+/g, ' ');
    if (!name) return setBrandMsg({ kind: 'err', text: 'Enter a brand name.' });
    if (ds.brands.some((b) => norm(b.name) === norm(name))) return setBrandMsg({ kind: 'err', text: `${name} already exists.` });
    if (!ds.pods.length) return setBrandMsg({ kind: 'err', text: 'Create a pod first (Team & pods).' });
    const id = uid('b');
    updateDs((d) => ({ ...d, brands: [...d.brands, { id, name, podId: d.pods[0].id }] }), `Added brand ${name}`);
    setBrandId(id);
    setNewBrand('');
    setBrandMsg({ kind: 'ok', text: `Added ${name}. Next: add its processes and who works on it.` });
  };

  const addAssignment = () => {
    const { employeeId, processId, role } = asgDraft;
    if (!employeeId || !processId) return setAsgMsg({ kind: 'err', text: 'Pick an employee and a process.' });
    const dup = asgs.find((a) => a.employeeId === employeeId && a.processId === processId);
    if (dup) return setAsgMsg({ kind: 'err', text: `${ix.empName(employeeId)} is already ${dup.role === 'PRIMARY' ? 'primary' : 'a backup'} on ${processId} here. Change the role in the table instead.` });
    updateDs(
      (d) => ({ ...d, assignments: [...d.assignments, { id: uid('a'), brandId, employeeId, processId, role, allocationPct: role === 'PRIMARY' ? asgDraft.allocationPct : 0 }] }),
      `${ix.empName(employeeId)} assigned to ${brand?.name} ${processId} (${role === 'PRIMARY' ? 'primary' : 'backup'})`,
    );
    setAsgMsg({ kind: 'ok', text: `Assigned ${ix.empName(employeeId)}.` });
  };

  const addProcess = () => {
    const code = newProc.code.trim().toUpperCase();
    const name = newProc.name.trim();
    if (!/^[A-Z0-9]{2,6}$/.test(code)) return setProcMsg({ kind: 'err', text: 'Code must be 2–6 letters or digits.' });
    if (!name) return setProcMsg({ kind: 'err', text: 'Enter a process name.' });
    if (ds.processes.some((p) => p.id === code || p.code === code)) return setProcMsg({ kind: 'err', text: `${code} already exists.` });
    updateDs((d) => ({ ...d, processes: [...d.processes, { id: code, code, name }] }), `Added process ${code}`);
    setNewProc({ code: '', name: '' });
    setProcMsg({ kind: 'ok', text: `Added ${code}. Add it to a brand from that brand's rules.` });
  };

  return (
    <div className="page">
      <div className="page-h">
        <div>
          <div className="eyebrow">Master data</div>
          <h2>Brands, rules & assignments</h2>
        </div>
        <div className="row">
          <input placeholder="New brand name" value={newBrand} onChange={(e) => setNewBrand(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addBrand()} data-testid="new-brand" />
          <button className="btn primary" onClick={addBrand} data-testid="add-brand">Add brand</button>
        </div>
      </div>
      <FormMsg msg={brandMsg} />
      <div className="brands-layout">
        <nav className="brand-list" aria-label="Brands">
          {ds.brands.length === 0 && <div className="meta">No brands yet.</div>}
          {[...ds.pods, { id: '__none', name: 'No pod', leadId: null }].map((p) => {
            const list = ds.brands.filter((b) => (p.id === '__none' ? !ds.pods.some((x) => x.id === b.podId) : b.podId === p.id));
            if (!list.length) return null;
            return (
              <div key={p.id}>
                <div className="eyebrow">{p.name}</div>
                {list.map((b) => {
                  const people = new Set(ds.assignments.filter((a) => a.brandId === b.id && a.role === 'PRIMARY').map((a) => a.employeeId)).size;
                  return (
                    <button key={b.id} data-testid={`brand-${b.id}`} className={b.id === brandId ? 'on' : ''} onClick={() => { setBrandId(b.id); setAsgMsg(null); }}>
                      <span>{b.name}</span> <span className="meta">{people === 0 ? 'none' : people === 1 ? 'single' : `${people} ppl`}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>
        {brand ? (
          <div className="brand-detail">
            <div className="card">
              <div className="row">
                <label>Brand
                  <CommitInput
                    value={brand.name}
                    data-testid="brand-name"
                    validate={(v) => (ds.brands.some((b) => b.id !== brandId && norm(b.name) === norm(v)) ? 'Another brand has this name' : null)}
                    onCommit={(v) => updateDs((d) => ({ ...d, brands: d.brands.map((b) => (b.id === brandId ? { ...b, name: v } : b)) }), `Brand renamed to ${v}`)}
                  />
                </label>
                <label>Pod
                  <select value={ds.pods.some((p) => p.id === brand.podId) ? brand.podId : ''} onChange={(e) => updateDs((d) => ({ ...d, brands: d.brands.map((b) => (b.id === brandId ? { ...b, podId: e.target.value } : b)) }), `Moved ${brand.name} to another pod`)}>
                    {!ds.pods.some((p) => p.id === brand.podId) && <option value="">No pod</option>}
                    {ds.pods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </label>
                <button
                  className="btn ghost bad push-right"
                  data-testid="remove-brand"
                  onClick={() => {
                    if (!window.confirm(`Remove ${brand.name} with its ${rules.length} rule(s) and ${asgs.length} assignment(s)?`)) return;
                    updateDs((d) => ({ ...d, brands: d.brands.filter((b) => b.id !== brandId), rules: d.rules.filter((r) => r.brandId !== brandId), assignments: d.assignments.filter((a) => a.brandId !== brandId) }), `Removed brand ${brand.name}`);
                    setBrandMsg({ kind: 'ok', text: `Removed ${brand.name}.` });
                  }}
                >
                  Remove brand
                </button>
              </div>
            </div>

            <div className="card">
              <div className="section-h">Operating rules per process</div>
              <p className="meta">The brand's calendar: when each process must be staffed and by how many. Per-weekday cells override the default minimum; blank uses the default.</p>
              {rules.length === 0 ? (
                <p className="meta">No processes yet. Add one below.</p>
              ) : (
                <div className="table-wrap">
                  <table className="tbl rules">
                    <thead><tr><th>Process</th><th>Calendar</th><th>Min</th><th>Per weekday</th><th>Hours</th><th>Date overrides</th><th /></tr></thead>
                    <tbody>
                      {rules.map((r) => (
                        <tr key={r.id} data-testid={`rule-${r.processId}`}>
                          <td><b>{ix.processById.get(r.processId)?.code ?? r.processId}</b></td>
                          <td>
                            <select value={r.calendar} data-testid={`cal-${r.processId}`} onChange={(e) => setRule(r.id, { calendar: e.target.value as CalendarType }, `${brand.name} ${r.processId} calendar → ${CALENDAR_LABEL[e.target.value as CalendarType]}`)}>
                              {(Object.keys(CALENDAR_LABEL) as CalendarType[]).map((c) => <option key={c} value={c}>{CALENDAR_LABEL[c]}</option>)}
                            </select>
                          </td>
                          <td><IntInput className="num-in" min={0} max={20} value={r.minStaff} data-testid={`min-${r.processId}`} onCommit={(v) => setRule(r.id, { minStaff: v ?? 0 }, `${brand.name} ${r.processId} minimum → ${v}`)} /></td>
                          <td>
                            <div className="wd-mins">
                              {WEEKDAY_SHORT.map((w, i) => (
                                <label key={w} title={`Minimum on ${w} (blank = default)`}>
                                  <span>{w[0]}</span>
                                  <IntInput
                                    allowBlank
                                    min={0}
                                    max={20}
                                    value={r.minStaffByWeekday[i as Weekday]}
                                    placeholder="·"
                                    onCommit={(v) => {
                                      const m = { ...r.minStaffByWeekday };
                                      if (v === undefined) delete m[i as Weekday];
                                      else m[i as Weekday] = v;
                                      setRule(r.id, { minStaffByWeekday: m }, `${brand.name} ${r.processId} ${w} minimum → ${v ?? 'default'}`);
                                    }}
                                  />
                                </label>
                              ))}
                            </div>
                          </td>
                          <td className="nowrap">
                            <input className="time-in" type="time" value={r.shiftStart} onChange={(e) => setRule(r.id, { shiftStart: e.target.value }, `${brand.name} ${r.processId} start → ${e.target.value || 'blank'}`)} data-testid={`start-${r.processId}`} aria-label="Start" />
                            <span className="dash">–</span>
                            <input className="time-in" type="time" value={r.shiftEnd} onChange={(e) => setRule(r.id, { shiftEnd: e.target.value }, `${brand.name} ${r.processId} end → ${e.target.value || 'blank'}`)} data-testid={`end-${r.processId}`} aria-label="End" />
                          </td>
                          <td className="small">
                            {r.dateOverrides.map((o, i) => (
                              <div key={`${o.date}-${i}`}>
                                {o.date}: {o.minStaff} {o.note && <span className="meta">({o.note})</span>}{' '}
                                <button className="link bad" aria-label="Remove override" onClick={() => setRule(r.id, { dateOverrides: r.dateOverrides.filter((_, j) => j !== i) }, `${brand.name} ${r.processId}: removed ${o.date} override`)}>×</button>
                              </div>
                            ))}
                            <OverrideAdder testid={`ovr-${r.processId}`} onAdd={(o) => setRule(r.id, { dateOverrides: [...r.dateOverrides.filter((x) => x.date !== o.date), o].sort((a, b) => a.date.localeCompare(b.date)) }, `${brand.name} ${r.processId}: ${o.date} needs ${o.minStaff}`)} />
                          </td>
                          <td>
                            <button
                              className="link bad"
                              data-testid={`remove-rule-${r.processId}`}
                              onClick={() => {
                                const n = asgs.filter((a) => a.processId === r.processId).length;
                                if (n && !window.confirm(`Remove ${r.processId} from ${brand.name}? ${n} assignment(s) on it are removed too.`)) return;
                                updateDs((d) => ({ ...d, rules: d.rules.filter((x) => x.id !== r.id), assignments: d.assignments.filter((a) => !(a.brandId === brandId && a.processId === r.processId)) }), `Removed ${brand.name} ${r.processId}`);
                              }}
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="row">
                <span className="meta">Add process:</span>
                {ds.processes.filter((p) => !rules.some((r) => r.processId === p.id)).map((p) => (
                  <button key={p.id} className="chip chip-btn" data-testid={`add-rule-${p.id}`} onClick={() => updateDs((d) => ({ ...d, rules: [...d.rules, { id: uid('r'), brandId, processId: p.id, calendar: 'MON_SAT_EXCEPT_PH', minStaff: 1, minStaffByWeekday: {}, dateOverrides: [], shiftStart: '10:00', shiftEnd: '19:00' }] }), `${brand.name}: added ${p.code}`)}>
                    + {p.code}
                  </button>
                ))}
                {ds.processes.every((p) => rules.some((r) => r.processId === p.id)) && <span className="meta">all processes added</span>}
              </div>
            </div>

            <div className="card">
              <div className="section-h">Who works on {brand.name}</div>
              {asgs.length === 0 ? (
                <p className="meta">Nobody assigned yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="tbl">
                    <thead><tr><th>Employee</th><th>Process</th><th>Role</th><th>Allocation</th><th /></tr></thead>
                    <tbody>
                      {asgs.map((a) => (
                        <tr key={a.id} data-testid="asg-row">
                          <td className="strong">{ix.empName(a.employeeId)}{!ix.empById.get(a.employeeId)?.active && <em className="tag">inactive</em>}</td>
                          <td>{ix.processById.get(a.processId)?.code ?? a.processId}</td>
                          <td>
                            <select value={a.role} onChange={(e) => updateDs((d) => ({ ...d, assignments: d.assignments.map((x) => (x.id === a.id ? { ...x, role: e.target.value as Assignment['role'], allocationPct: e.target.value === 'PRIMARY' ? x.allocationPct || 50 : 0 } : x)) }), `${ix.empName(a.employeeId)} on ${brand.name} ${a.processId}: ${e.target.value === 'PRIMARY' ? 'primary' : 'backup'}`)}>
                              <option value="PRIMARY">Primary</option>
                              <option value="BACKUP">Trained backup</option>
                            </select>
                          </td>
                          <td>{a.role === 'PRIMARY' ? <><IntInput className="num-in" min={0} max={100} value={a.allocationPct} onCommit={(v) => updateDs((d) => ({ ...d, assignments: d.assignments.map((x) => (x.id === a.id ? { ...x, allocationPct: v ?? 0 } : x)) }), `${ix.empName(a.employeeId)} allocation on ${brand.name} ${a.processId} → ${v}%`)} /> %</> : '—'}</td>
                          <td><button className="link bad" onClick={() => updateDs((d) => ({ ...d, assignments: d.assignments.filter((x) => x.id !== a.id) }), `Removed ${ix.empName(a.employeeId)} from ${brand.name} ${a.processId}`)}>Remove</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {rules.length === 0 ? (
                <p className="meta">Add a process rule first, then assign people to it.</p>
              ) : (
                <div className="row">
                  <select value={asgDraft.employeeId} onChange={(e) => setAsgDraft({ ...asgDraft, employeeId: e.target.value })} data-testid="asg-emp" aria-label="Employee">
                    <option value="">Employee…</option>
                    {ds.employees.filter((e) => e.active).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                  <select value={rules.some((r) => r.processId === asgDraft.processId) ? asgDraft.processId : ''} onChange={(e) => setAsgDraft({ ...asgDraft, processId: e.target.value })} data-testid="asg-proc" aria-label="Process">
                    <option value="">Process…</option>
                    {rules.map((r) => <option key={r.processId} value={r.processId}>{ix.processById.get(r.processId)?.code}</option>)}
                  </select>
                  <select value={asgDraft.role} onChange={(e) => setAsgDraft({ ...asgDraft, role: e.target.value as Assignment['role'] })} data-testid="asg-role" aria-label="Role">
                    <option value="PRIMARY">Primary</option>
                    <option value="BACKUP">Trained backup</option>
                  </select>
                  {asgDraft.role === 'PRIMARY' && <label className="inline-label"><IntInput className="num-in" data-testid="asg-pct" min={0} max={100} value={asgDraft.allocationPct} onCommit={(v) => setAsgDraft({ ...asgDraft, allocationPct: v ?? 0 })} /> %</label>}
                  <button className="btn" data-testid="asg-add" onClick={() => addAssignment()}>Add assignment</button>
                </div>
              )}
              <FormMsg msg={asgMsg} />
            </div>
          </div>
        ) : (
          <div className="empty">Add a brand to get started.</div>
        )}
      </div>

      <div className="card">
        <div className="section-h">Processes</div>
        <div className="chips">
          {ds.processes.map((p) => {
            const used = ds.rules.some((r) => r.processId === p.id) || ds.assignments.some((a) => a.processId === p.id);
            return (
              <span key={p.id} className="chip">
                <b>{p.code}</b> {p.name}
                {!used && <button className="link bad" aria-label={`Remove ${p.code}`} data-testid={`remove-proc-${p.id}`} onClick={() => updateDs((d) => ({ ...d, processes: d.processes.filter((x) => x.id !== p.id) }), `Removed process ${p.code}`)}> ×</button>}
              </span>
            );
          })}
        </div>
        <div className="row">
          <input placeholder="Code (e.g. COD)" value={newProc.code} maxLength={6} onChange={(e) => setNewProc({ ...newProc, code: e.target.value.toUpperCase() })} data-testid="proc-code" />
          <input placeholder="Name" value={newProc.name} onChange={(e) => setNewProc({ ...newProc, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && addProcess()} data-testid="proc-name" />
          <button className="btn" onClick={addProcess} data-testid="add-proc">Add process</button>
        </div>
        <FormMsg msg={procMsg} />
      </div>
    </div>
  );
}

function OverrideAdder({ onAdd, testid }: { onAdd: (o: { date: string; minStaff: number; note?: string }) => void; testid: string }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState('');
  const [min, setMin] = useState(2);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  if (!open) return <button className="link" onClick={() => setOpen(true)} data-testid={testid}>+ date</button>;
  return (
    <div className="override-add">
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
      <IntInput className="num-in" min={0} max={20} value={min} onCommit={(v) => setMin(v ?? 0)} aria-label="Minimum" />
      <input placeholder="note" value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="btn sm" onClick={() => { if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setErr('Pick a date'); onAdd({ date, minStaff: min, note: note.trim() || undefined }); setOpen(false); setDate(''); setNote(''); setErr(''); }}>Add</button>
      <button className="link" onClick={() => { setOpen(false); setErr(''); }}>cancel</button>
      {err && <span className="field-err">{err}</span>}
    </div>
  );
}
