import { useMemo, useState } from 'react';
import { Index, WEEKDAY_SHORT } from '../core';
import type { Employee, Weekday } from '../core';
import { uid, useStore } from '../store';
import { CommitInput, FormMsg, IntInput } from '../components/ui';

const blank = (podId: string): Employee => ({ id: '', name: '', podId, isLead: false, active: true, preferredOffDays: [], weeklyOffsPerWeek: 1 });
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export function TeamPage() {
  const { state, updateDs } = useStore();
  const ix = useMemo(() => new Index(state.ds), [state.ds]);
  const [edit, setEdit] = useState<Employee | null>(null);
  const [podName, setPodName] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [podMsg, setPodMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const ds = state.ds;

  const save = () => {
    if (!edit) return;
    const name = edit.name.trim().replace(/\s+/g, ' ');
    if (!name) return setMsg({ kind: 'err', text: 'Name is required.' });
    if (ds.employees.some((e) => e.id !== edit.id && norm(e.name) === norm(name))) return setMsg({ kind: 'err', text: `There is already an employee called ${name}. Add an initial or surname to tell them apart.` });
    if (!ds.pods.some((p) => p.id === edit.podId)) return setMsg({ kind: 'err', text: 'Pick a pod (add one first if none exist).' });
    const e = { ...edit, name };
    if (e.id) {
      const before = ds.employees.find((x) => x.id === e.id)!;
      const leftPod = before.podId !== e.podId && ds.pods.some((p) => p.leadId === e.id);
      updateDs(
        (d) => ({
          ...d,
          employees: d.employees.map((x) => (x.id === e.id ? { ...e, isLead: leftPod || !e.active ? false : e.isLead } : x)),
          pods: d.pods.map((p) => (p.leadId === e.id && (leftPod || !e.active) ? { ...p, leadId: null } : p)),
        }),
        `Updated employee ${name}${leftPod ? ' (moved pod, no longer lead of the old pod)' : ''}`,
      );
    } else updateDs((d) => ({ ...d, employees: [...d.employees, { ...e, id: uid('e') }] }), `Added employee ${name}`);
    setMsg({ kind: 'ok', text: `Saved ${name}.` });
    setEdit(null);
  };
  const remove = (e: Employee) => {
    const n = ds.assignments.filter((a) => a.employeeId === e.id).length;
    if (!window.confirm(`Remove ${e.name}? ${n} assignment(s), their leave and comp-offs are removed too. Existing rosters will show the gaps this leaves.`)) return;
    updateDs(
      (d) => ({
        ...d,
        employees: d.employees.filter((x) => x.id !== e.id),
        assignments: d.assignments.filter((a) => a.employeeId !== e.id),
        leaves: d.leaves.filter((l) => l.employeeId !== e.id),
        compOffs: d.compOffs.filter((c) => c.employeeId !== e.id),
        pods: d.pods.map((p) => (p.leadId === e.id ? { ...p, leadId: null } : p)),
      }),
      `Removed employee ${e.name}`,
    );
    if (edit?.id === e.id) setEdit(null);
    setMsg({ kind: 'ok', text: `Removed ${e.name}.` });
  };
  const addPod = () => {
    const name = podName.trim();
    if (!name) return setPodMsg({ kind: 'err', text: 'Enter a pod name.' });
    if (ds.pods.some((p) => norm(p.name) === norm(name))) return setPodMsg({ kind: 'err', text: 'A pod with that name exists.' });
    updateDs((d) => ({ ...d, pods: [...d.pods, { id: uid('pod'), name, leadId: null }] }), `Added pod ${name}`);
    setPodName('');
    setPodMsg(null);
  };

  return (
    <div className="page">
      <div className="page-h">
        <div>
          <div className="eyebrow">Master data</div>
          <h2>Team & pods</h2>
        </div>
        <button className="btn primary" onClick={() => { setEdit(blank(ds.pods[0]?.id ?? '')); setMsg(null); }} data-testid="add-emp">Add employee</button>
      </div>
      <section>
        <div className="section-h">Pods</div>
        <div className="pods">
          {ds.pods.map((p) => {
            const people = ds.employees.filter((e) => e.podId === p.id);
            const brands = ds.brands.filter((b) => b.podId === p.id);
            return (
              <div className="pod-card" key={p.id} data-testid="pod-card">
                <CommitInput
                  className="inline"
                  value={p.name}
                  aria-label="Pod name"
                  validate={(v) => (ds.pods.some((x) => x.id !== p.id && norm(x.name) === norm(v)) ? 'Name already used' : null)}
                  onCommit={(v) => updateDs((d) => ({ ...d, pods: d.pods.map((x) => (x.id === p.id ? { ...x, name: v } : x)) }), `Pod renamed to ${v}`)}
                />
                <label className="meta">Lead
                  <select
                    value={p.leadId ?? ''}
                    data-testid="pod-lead"
                    onChange={(e) => {
                      const id = e.target.value || null;
                      updateDs(
                        (d) => ({
                          ...d,
                          pods: d.pods.map((x) => (x.id === p.id ? { ...x, leadId: id } : x)),
                          employees: d.employees.map((em) => (em.id === id ? { ...em, isLead: true } : em.id === p.leadId ? { ...em, isLead: false } : em)),
                        }),
                        `Pod lead for ${p.name}: ${id ? ix.empName(id) : 'none'}`,
                      );
                    }}
                  >
                    <option value="">Not set</option>
                    {people.filter((e) => e.active).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                </label>
                <div className="meta">{people.filter((e) => e.active).length} people · {brands.length} brands</div>
                {people.length === 0 && brands.length === 0 && (
                  <button className="link bad" onClick={() => updateDs((d) => ({ ...d, pods: d.pods.filter((x) => x.id !== p.id) }), `Removed pod ${p.name}`)} data-testid="remove-pod">Remove empty pod</button>
                )}
              </div>
            );
          })}
          <div className="pod-card add">
            <input placeholder="New pod name" value={podName} onChange={(e) => setPodName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addPod()} data-testid="pod-name" />
            <button className="btn sm" onClick={addPod} data-testid="add-pod">Add pod</button>
            <FormMsg msg={podMsg} />
          </div>
        </div>
      </section>

      <FormMsg msg={msg} />
      {edit && (
        <div className="card editor" data-testid="emp-editor">
          <div className="section-h">{edit.id ? `Edit ${edit.name}` : 'New employee'}</div>
          <div className="form row-wrap">
            <label>Name<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && save()} data-testid="emp-name" autoFocus /></label>
            <label>Pod
              <select value={edit.podId} onChange={(e) => setEdit({ ...edit, podId: e.target.value })} data-testid="emp-pod">
                {!ds.pods.length && <option value="">No pods yet</option>}
                {ds.pods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label>Weekly offs / week<IntInput className="num-in" min={0} max={3} value={edit.weeklyOffsPerWeek} onCommit={(v) => setEdit({ ...edit, weeklyOffsPerWeek: v ?? 1 })} data-testid="emp-wo" /></label>
            <label className="check"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} data-testid="emp-active" /> Active</label>
            <div>
              <div className="lbl">Preferred weekly off (soft)</div>
              <div className="seg small">
                {WEEKDAY_SHORT.map((w, i) => (
                  <button
                    key={w}
                    className={edit.preferredOffDays.includes(i as Weekday) ? 'on' : ''}
                    onClick={() => setEdit({ ...edit, preferredOffDays: edit.preferredOffDays.includes(i as Weekday) ? edit.preferredOffDays.filter((x) => x !== i) : [...edit.preferredOffDays, i as Weekday].sort() })}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="row">
            <button className="btn primary" onClick={save} data-testid="emp-save">Save</button>
            <button className="btn ghost" onClick={() => { setEdit(null); setMsg(null); }}>Cancel</button>
            <span className="meta">Brand assignments are managed under Brands & rules.</span>
          </div>
        </div>
      )}

      <div className="table-wrap">
        <table className="tbl" data-testid="emp-table">
          <thead>
            <tr><th>Name</th><th>Pod</th><th>Primary work</th><th>Backup for</th><th className="num">Alloc.</th><th>Prefers off</th><th /></tr>
          </thead>
          <tbody>
            {ds.employees.map((e) => {
              const alloc = ds.assignments.filter((a) => a.employeeId === e.id && a.role === 'PRIMARY').reduce((s, a) => s + a.allocationPct, 0);
              return (
                <tr key={e.id} className={e.active ? '' : 'inactive'}>
                  <td className="strong">{e.name} {e.isLead && <em className="tag">Lead</em>} {!e.active && <em className="tag">Inactive</em>}</td>
                  <td>{ix.podById.get(e.podId)?.name ?? <span className="bad">No pod</span>}</td>
                  <td className="small">{ix.primaryKeys(e.id).map((k) => ix.bpLabel(k)).join(', ') || '—'}</td>
                  <td className="small meta">{ix.backupKeys(e.id).map((k) => ix.bpLabel(k)).join(', ') || '—'}</td>
                  <td className={`num ${alloc > 100 ? 'bad' : ''}`}>{alloc}%</td>
                  <td>{e.preferredOffDays.map((d) => WEEKDAY_SHORT[d]).join(', ') || '—'}</td>
                  <td className="right nowrap">
                    <button className="link" onClick={() => { setEdit(e); setMsg(null); }} data-testid="edit-emp">Edit</button> · <button className="link bad" onClick={() => remove(e)} data-testid="remove-emp">Remove</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
