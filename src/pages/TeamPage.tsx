import { useMemo, useState } from 'react';
import { Index, WEEKDAY_SHORT } from '../core';
import type { Employee, Weekday } from '../core';
import { uid, useStore } from '../store';

const blank = (podId: string): Employee => ({ id: '', name: '', podId, isLead: false, active: true, preferredOffDays: [], weeklyOffsPerWeek: 1 });

export function TeamPage() {
  const { state, updateDs } = useStore();
  const ix = useMemo(() => new Index(state.ds), [state.ds]);
  const [edit, setEdit] = useState<Employee | null>(null);
  const [podName, setPodName] = useState('');
  const ds = state.ds;

  const save = () => {
    if (!edit || !edit.name.trim()) return;
    if (edit.id) updateDs((d) => ({ ...d, employees: d.employees.map((e) => (e.id === edit.id ? edit : e)) }), `Updated employee ${edit.name}`);
    else updateDs((d) => ({ ...d, employees: [...d.employees, { ...edit, id: uid('e') }] }), `Added employee ${edit.name}`);
    setEdit(null);
  };
  const remove = (e: Employee) => {
    if (!confirm(`Remove ${e.name}? Their assignments, leave and comp-offs are removed too.`)) return;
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
  };

  return (
    <div className="page">
      <div className="page-h">
        <h2>Team & pods</h2>
        <button className="btn primary" onClick={() => setEdit(blank(ds.pods[0]?.id ?? ''))} data-testid="add-emp">Add employee</button>
      </div>
      <div className="pods">
        {ds.pods.map((p) => (
          <div className="pod-card" key={p.id}>
            <input className="inline" value={p.name} onChange={(e) => updateDs((d) => ({ ...d, pods: d.pods.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)) }))} />
            <label className="small muted">Lead
              <select
                value={p.leadId ?? ''}
                onChange={(e) =>
                  updateDs(
                    (d) => ({
                      ...d,
                      pods: d.pods.map((x) => (x.id === p.id ? { ...x, leadId: e.target.value || null } : x)),
                      employees: d.employees.map((em) => (em.id === e.target.value ? { ...em, isLead: true, podId: p.id } : em.id === p.leadId ? { ...em, isLead: false } : em)),
                    }),
                    `Pod lead for ${p.name} changed`,
                  )
                }
              >
                <option value="">Not set</option>
                {ds.employees.filter((e) => e.podId === p.id).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </label>
            <div className="muted small">{ds.employees.filter((e) => e.podId === p.id && e.active).length} people · {ds.brands.filter((b) => b.podId === p.id).length} brands</div>
          </div>
        ))}
        <div className="pod-card add">
          <input className="inline" placeholder="New pod name" value={podName} onChange={(e) => setPodName(e.target.value)} />
          <button className="btn sm" onClick={() => { if (podName.trim()) { updateDs((d) => ({ ...d, pods: [...d.pods, { id: uid('pod'), name: podName.trim(), leadId: null }] }), `Added pod ${podName}`); setPodName(''); } }}>Add pod</button>
        </div>
      </div>

      {edit && (
        <div className="card editor">
          <h3>{edit.id ? `Edit ${edit.name}` : 'New employee'}</h3>
          <div className="form row-wrap">
            <label>Name<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} data-testid="emp-name" /></label>
            <label>Pod
              <select value={edit.podId} onChange={(e) => setEdit({ ...edit, podId: e.target.value })}>
                {ds.pods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label>Weekly offs / week<input type="number" min={0} max={3} value={edit.weeklyOffsPerWeek} onChange={(e) => setEdit({ ...edit, weeklyOffsPerWeek: Number(e.target.value) })} /></label>
            <label className="check"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active</label>
            <div>
              <div className="lbl">Preferred weekly off (soft)</div>
              <div className="seg small">
                {WEEKDAY_SHORT.map((w, i) => (
                  <button
                    key={w}
                    className={edit.preferredOffDays.includes(i as Weekday) ? 'on' : ''}
                    onClick={() => setEdit({ ...edit, preferredOffDays: edit.preferredOffDays.includes(i as Weekday) ? edit.preferredOffDays.filter((x) => x !== i) : [...edit.preferredOffDays, i as Weekday] })}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="row">
            <button className="btn primary" onClick={save} data-testid="emp-save">Save</button>
            <button className="btn ghost" onClick={() => setEdit(null)}>Cancel</button>
            {edit.id && <span className="muted small">Assignments are managed under Brands & rules.</span>}
          </div>
        </div>
      )}

      <table className="tbl">
        <thead>
          <tr><th>Name</th><th>Pod</th><th>Primary work</th><th>Backup for</th><th>Alloc.</th><th>Prefers off</th><th /></tr>
        </thead>
        <tbody>
          {ds.employees.map((e) => {
            const alloc = ds.assignments.filter((a) => a.employeeId === e.id && a.role === 'PRIMARY').reduce((s, a) => s + a.allocationPct, 0);
            return (
              <tr key={e.id} className={e.active ? '' : 'inactive'}>
                <td>{e.name} {e.isLead && <em className="tag">Lead</em>} {!e.active && <em className="tag">Inactive</em>}</td>
                <td>{ix.podById.get(e.podId)?.name}</td>
                <td className="small">{ix.primaryKeys(e.id).map((k) => ix.bpLabel(k)).join(', ') || '—'}</td>
                <td className="small muted">{ix.backupKeys(e.id).map((k) => ix.bpLabel(k)).join(', ') || '—'}</td>
                <td className={`num ${alloc > 100 ? 'bad' : ''}`}>{alloc}%</td>
                <td>{e.preferredOffDays.map((d) => WEEKDAY_SHORT[d]).join(', ') || '—'}</td>
                <td className="right">
                  <button className="link" onClick={() => setEdit(e)}>Edit</button> · <button className="link bad" onClick={() => remove(e)}>Remove</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
