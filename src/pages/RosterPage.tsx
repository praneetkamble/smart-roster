import { useMemo, useState } from 'react';
import { CALENDAR_SHORT, Index, WEEKDAY_SHORT } from '../core';
import { useStore } from '../store';
import { RosterGrid } from '../components/RosterGrid';
import type { GridRow, Selection } from '../components/RosterGrid';
import { CellPanel, DayPanel } from '../components/SidePanel';
import { EmployeeView } from '../components/EmployeeView';
import { MonthHeader } from '../components/MonthHeader';

type View = 'company' | 'pod' | 'brand' | 'process' | 'employee';

/** Keeps a picked id valid when the list changes (e.g. the item was deleted). */
function pickValid(id: string, ids: string[]) {
  return ids.includes(id) ? id : ids[0] ?? '';
}

export function RosterPage() {
  const { state, roster, issues } = useStore();
  const ix = useMemo(() => new Index(state.ds), [state.ds]);
  const [view, setView] = useState<View>('company');
  const [podSel, setPodId] = useState(state.ds.pods[0]?.id ?? '');
  const [brandSel, setBrandId] = useState(state.ds.brands[0]?.id ?? '');
  const [procSel, setProcessId] = useState(state.ds.processes[0]?.id ?? '');
  const [empSel, setEmpId] = useState(state.ds.employees.find((e) => e.active)?.id ?? '');
  // A selection belongs to the month it was made in; switching months clears it.
  const [picked, setPicked] = useState<{ month: string; sel: Selection }>({ month: state.month, sel: {} });
  const sel = picked.month === state.month ? picked.sel : {};
  const setSel = (s: Selection) => setPicked({ month: state.month, sel: s });

  const podId = pickValid(podSel, state.ds.pods.map((p) => p.id));
  const brandId = pickValid(brandSel, state.ds.brands.map((b) => b.id));
  const processId = pickValid(procSel, state.ds.processes.map((p) => p.id));
  const empId = pickValid(empSel, state.ds.employees.filter((e) => e.active).map((e) => e.id));

  const allKeys = state.ds.rules.map((r) => `${r.brandId}|${r.processId}`);
  const subFor = (id: string) => ix.primaryKeys(id).map((k) => ix.bpLabel(k)).join(', ') || (ix.empById.get(id)?.isLead ? 'Pod lead · backup' : 'No primary assignment');

  const { rows, keys } = useMemo(() => {
    const rows: GridRow[] = [];
    let keys: string[] = allKeys;
    const podEmps = (p: string) =>
      ix
        .activeEmployees()
        .filter((e) => e.podId === p)
        .sort((a, b) => Number(b.isLead) - Number(a.isLead) || a.name.localeCompare(b.name));
    if (view === 'company') {
      rows.push({ kind: 'gaps', label: 'Coverage health', keys: allKeys });
      for (const p of state.ds.pods) {
        rows.push({ kind: 'group', label: p.name, sub: `Lead · ${p.leadId ? ix.empName(p.leadId) : 'not set'}` });
        for (const e of podEmps(p.id)) rows.push({ kind: 'emp', empId: e.id, sub: subFor(e.id) });
      }
      const orphans = ix.activeEmployees().filter((e) => !ix.podById.has(e.podId));
      if (orphans.length) {
        rows.push({ kind: 'group', label: 'No pod' });
        for (const e of orphans) rows.push({ kind: 'emp', empId: e.id, sub: subFor(e.id) });
      }
    } else if (view === 'pod') {
      const p = ix.podById.get(podId);
      keys = allKeys.filter((k) => ix.brandById.get(k.split('|')[0])?.podId === podId);
      rows.push({ kind: 'gaps', label: 'Pod coverage health', keys });
      rows.push({ kind: 'group', label: `${p?.name ?? ''} team`, sub: `Lead · ${p?.leadId ? ix.empName(p.leadId) : 'not set'}` });
      for (const e of podEmps(podId)) rows.push({ kind: 'emp', empId: e.id, sub: subFor(e.id) });
      if (keys.length) rows.push({ kind: 'group', label: 'Brand coverage in this pod' });
      for (const k of keys) rows.push({ kind: 'cov', key: k });
    } else if (view === 'brand') {
      keys = allKeys.filter((k) => k.startsWith(`${brandId}|`));
      const people = [...new Set(keys.flatMap((k) => ix.primaries(k)))];
      const backups = [...new Set(keys.flatMap((k) => ix.backups(k)))].filter((b) => !people.includes(b));
      if (people.length) rows.push({ kind: 'group', label: 'Assigned team' });
      for (const id of people)
        rows.push({
          kind: 'emp',
          empId: id,
          sub:
            ix.primaryKeys(id).filter((k) => k.startsWith(`${brandId}|`)).map((k) => ix.processById.get(k.split('|')[1])?.code).join(' + ') +
            (ix.primaryKeys(id).some((k) => !k.startsWith(`${brandId}|`)) ? ' · also other brands' : ''),
        });
      if (backups.length) {
        rows.push({ kind: 'group', label: 'Trained backups' });
        for (const id of backups) rows.push({ kind: 'emp', empId: id, sub: `Backup for ${ix.backupKeys(id).filter((k) => k.startsWith(`${brandId}|`)).map((k) => ix.processById.get(k.split('|')[1])?.code).join(', ')}` });
      }
      if (keys.length) rows.push({ kind: 'group', label: 'Daily coverage by process' });
      for (const k of keys) {
        const ru = ix.ruleByKey.get(k)!;
        rows.push({ kind: 'cov', key: k, label: `${ix.processById.get(ru.processId)?.code ?? ru.processId} · ${CALENDAR_SHORT[ru.calendar]}` });
      }
    } else if (view === 'process') {
      keys = allKeys.filter((k) => k.endsWith(`|${processId}`));
      const people = [...new Set(keys.flatMap((k) => ix.primaries(k)))];
      if (keys.length) rows.push({ kind: 'group', label: `${ix.processById.get(processId)?.name} — coverage by brand` });
      for (const k of keys) rows.push({ kind: 'cov', key: k, label: `${ix.brandById.get(k.split('|')[0])?.name} · ${CALENDAR_SHORT[ix.ruleByKey.get(k)!.calendar]}` });
      if (people.length) rows.push({ kind: 'group', label: 'People on this process' });
      for (const id of people) rows.push({ kind: 'emp', empId: id, sub: keys.filter((k) => ix.primaries(k).includes(id)).map((k) => ix.brandById.get(k.split('|')[0])?.name).join(', ') });
    }
    return { rows, keys };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- allKeys/subFor derive from ix + state.ds
  }, [view, podId, brandId, processId, ix, state.ds]);

  if (!roster)
    return (
      <div className="page">
        <MonthHeader />
        <div className="empty" data-testid="no-roster">
          <strong>No roster for this month yet.</strong>
          <span>Generate builds one from the current team, rules, leave and holidays. Nothing is published until you choose to.</span>
        </div>
      </div>
    );

  const brand = ix.brandById.get(brandId);
  const brandPeople = new Set(keys.flatMap((k) => ix.primaries(k))).size;
  const emptyMsg =
    view === 'brand' && !keys.length ? 'This brand has no process rules yet. Add them under Brands & rules.' :
    view === 'process' && !keys.length ? 'No brand runs this process yet.' :
    view === 'pod' && rows.length <= 2 ? 'This pod has no people or brands yet.' : null;
  const validSel = sel.empId && !roster.cells[sel.empId] ? {} : sel;

  return (
    <div className="page">
      <MonthHeader />
      <div className="viewbar">
        <div className="tabs" role="tablist" aria-label="Roster view">
          {(['company', 'pod', 'brand', 'process', 'employee'] as View[]).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => { setView(v); setSel({}); }} data-testid={`view-${v}`}>
              {v === 'company' ? 'Company' : v[0].toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
        {view === 'pod' && (
          <select value={podId} onChange={(e) => { setPodId(e.target.value); setSel({}); }} data-testid="pod-select" aria-label="Pod">
            {state.ds.pods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        {view === 'brand' && (
          <select value={brandId} onChange={(e) => { setBrandId(e.target.value); setSel({}); }} data-testid="brand-select" aria-label="Brand">
            {state.ds.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        {view === 'process' && (
          <select value={processId} onChange={(e) => { setProcessId(e.target.value); setSel({}); }} data-testid="process-select" aria-label="Process">
            {state.ds.processes.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
          </select>
        )}
        {view === 'employee' && (
          <select value={empId} onChange={(e) => { setEmpId(e.target.value); setSel({}); }} data-testid="emp-select" aria-label="Employee">
            {state.ds.employees.filter((e) => e.active).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        )}
        <Legend />
      </div>

      {view === 'brand' && brand && (
        <div className="brand-card">
          <div className="brand-card-h">
            <h3>{brand.name}</h3>
            <div className="meta">{ix.podById.get(brand.podId)?.name ?? 'No pod'} · {brandPeople === 0 ? 'nobody assigned' : brandPeople === 1 ? 'single-resource brand' : `${brandPeople} people`}</div>
          </div>
          <div className="rule-pills">
            {keys.map((k) => {
              const ru = ix.ruleByKey.get(k)!;
              const wd = Object.entries(ru.minStaffByWeekday);
              return (
                <div className="rule-pill" key={k}>
                  <b>{ix.processById.get(ru.processId)?.code}</b> {CALENDAR_SHORT[ru.calendar]} · min {ru.minStaff}
                  {wd.length > 0 && ` (${wd.map(([d, n]) => `${WEEKDAY_SHORT[Number(d)]} ${n}`).join(', ')})`}
                  {ru.dateOverrides.length > 0 && ` · ${ru.dateOverrides.map((o) => `${o.date.slice(5)}: ${o.minStaff}${o.note ? ` ${o.note}` : ''}`).join(', ')}`} · {ru.shiftStart}–{ru.shiftEnd}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="split">
        <div className="split-main">
          {view === 'employee' ? (
            <EmployeeView ix={ix} roster={roster} empId={empId} issues={issues} onSelect={setSel} />
          ) : emptyMsg ? (
            <div className="empty">{emptyMsg}</div>
          ) : (
            <RosterGrid ix={ix} roster={roster} rows={rows} selection={validSel} onSelect={setSel} />
          )}
        </div>
        <aside className="split-side">
          {validSel.empId && validSel.date ? (
            <CellPanel ix={ix} roster={roster} empId={validSel.empId} date={validSel.date} issues={issues} onClose={() => setSel({})} />
          ) : validSel.date ? (
            <DayPanel ix={ix} roster={roster} date={validSel.date} keys={view === 'company' || view === 'employee' ? undefined : keys} onClose={() => setSel({})} />
          ) : (
            <div className="panel hint">
              <div className="eyebrow">How to read this</div>
              <p>Click a <b>date</b> to see who is working that day and whether every operating process is covered.</p>
              <p>Click a <b>cell</b> to change that person's day. Every change is re-checked at once and the counts above update.</p>
              <p>Coverage cells read <b>have/need</b>. Red is uncovered, amber is short, green is met, dark green is above minimum, a dash is closed.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function Legend() {
  return (
    <div className="legend" aria-label="Legend">
      <span><i className="sw c-w" />Working</span>
      <span><i className="sw c-cover" />Covering</span>
      <span><i className="sw c-wo" />Weekly off</span>
      <span><i className="sw c-ph" />Holiday</span>
      <span><i className="sw c-l" />Leave</span>
      <span><i className="sw c-co" />Comp-off</span>
      <span><i className="sw locked-sw" />Set by hand</span>
    </div>
  );
}
