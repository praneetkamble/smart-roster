import { useMemo, useState } from 'react';
import { CALENDAR_SHORT, Index, MONTH_NAMES, autoResolve, errorCount, generateRoster, rosterToCsv } from '../core';
import { useStore } from '../store';
import { RosterGrid } from '../components/RosterGrid';
import type { GridRow, Selection } from '../components/RosterGrid';
import { CellPanel, DayPanel } from '../components/SidePanel';
import { EmployeeView } from '../components/EmployeeView';

type View = 'company' | 'pod' | 'brand' | 'process' | 'employee';

export function MonthBar() {
  const { state, dispatch, roster, issues, year, month } = useStore();
  const shift = (n: number) => {
    const t = new Date(Date.UTC(year, month - 1 + n, 1));
    dispatch({ type: 'setMonth', month: `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}` });
  };
  const errors = errorCount(issues);
  const warnings = issues.filter((i) => i.severity === 'WARNING').length;
  const stale = roster && roster.dsVersion < state.dsVersion;
  const generate = () =>
    dispatch({ type: 'setRoster', roster: generateRoster(state.ds, year, month, roster), log: `${roster ? 'Regenerated' : 'Generated'} ${MONTH_NAMES[month - 1]} ${year}${roster ? ' (manual edits kept)' : ''}` });
  const fix = () => {
    if (!roster) return;
    const res = autoResolve(state.ds, roster);
    dispatch({ type: 'setRoster', roster: { ...res.roster, status: 'DRAFT' }, keepVersion: true, log: res.applied.length ? `Applied ${res.applied.length} safe fix(es): ${res.applied.join('; ')}` : 'Safe fixes: nothing could be fixed automatically' });
  };
  const exportCsv = () => {
    if (!roster) return;
    const blob = new Blob([rosterToCsv(state.ds, roster)], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `roster-${state.month}.csv`;
    a.click();
  };
  return (
    <div className="monthbar">
      <div className="month-nav">
        <button className="btn ghost" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
        <div className="month-name">{MONTH_NAMES[month - 1]} {year}</div>
        <button className="btn ghost" onClick={() => shift(1)} aria-label="Next month">›</button>
        {roster && <span className={`status ${roster.status === 'PUBLISHED' ? 'pub' : ''}`}>{roster.status === 'PUBLISHED' ? 'Published' : 'Draft'}</span>}
        {roster && (
          <span className="counts">
            <a href="#/issues" className={errors ? 'bad' : 'good'}>{errors} must-fix</a> · <a href="#/issues">{warnings} warnings</a>
          </span>
        )}
      </div>
      <div className="actions">
        <button className="btn primary" onClick={generate} data-testid="generate">{roster ? 'Regenerate' : 'Generate roster'}</button>
        {roster && <button className="btn" onClick={fix} data-testid="autofix">Apply safe fixes</button>}
        {roster && <button className="btn" onClick={exportCsv}>Export CSV</button>}
        {roster && (
          <button
            className="btn"
            disabled={errors > 0 || roster.status === 'PUBLISHED'}
            title={errors ? `Fix ${errors} must-fix issue(s) before publishing` : ''}
            onClick={() => dispatch({ type: 'setRoster', roster: { ...roster, status: 'PUBLISHED' }, keepVersion: true, log: `Published ${MONTH_NAMES[month - 1]} ${year}` })}
          >
            Publish
          </button>
        )}
      </div>
      {stale && (
        <div className="banner">
          Team, rules or leave changed after this roster was generated. The checks below already use the new data. Regenerate to re-plan; days you edited by hand are kept.
        </div>
      )}
    </div>
  );
}

export function RosterPage() {
  const { state, roster, issues } = useStore();
  const ix = useMemo(() => new Index(state.ds), [state.ds]);
  const [view, setView] = useState<View>('company');
  const [podId, setPodId] = useState(state.ds.pods[0]?.id ?? '');
  const [brandId, setBrandId] = useState(state.ds.brands[0]?.id ?? '');
  const [processId, setProcessId] = useState(state.ds.processes[0]?.id ?? '');
  const [empId, setEmpId] = useState(state.ds.employees[0]?.id ?? '');
  const [sel, setSel] = useState<Selection>({});

  const allKeys = state.ds.rules.map((r) => `${r.brandId}|${r.processId}`);
  const subFor = (id: string) => ix.primaryKeys(id).map((k) => ix.bpLabel(k)).join(', ') || (ix.empById.get(id)?.isLead ? 'Supervises pod, backup' : 'No primary assignment');

  const { rows, keys } = useMemo(() => {
    const rows: GridRow[] = [];
    let keys: string[] = allKeys;
    const podEmps = (p: string) =>
      ix.activeEmployees()
        .filter((e) => e.podId === p)
        .sort((a, b) => Number(b.isLead) - Number(a.isLead) || a.name.localeCompare(b.name));
    if (view === 'company') {
      rows.push({ kind: 'gaps', label: 'All brands', keys: allKeys });
      for (const p of state.ds.pods) {
        rows.push({ kind: 'group', label: p.name, sub: `Lead: ${p.leadId ? ix.empName(p.leadId) : 'not set'}` });
        for (const e of podEmps(p.id)) rows.push({ kind: 'emp', empId: e.id, sub: subFor(e.id) });
      }
    } else if (view === 'pod') {
      const p = ix.podById.get(podId);
      keys = allKeys.filter((k) => ix.brandById.get(k.split('|')[0])?.podId === podId);
      rows.push({ kind: 'group', label: `${p?.name ?? ''} team`, sub: `Lead: ${p?.leadId ? ix.empName(p.leadId) : 'not set'}` });
      for (const e of podEmps(podId)) rows.push({ kind: 'emp', empId: e.id, sub: subFor(e.id) });
      rows.push({ kind: 'group', label: 'Brand coverage in this pod' });
      for (const k of keys) rows.push({ kind: 'cov', key: k });
    } else if (view === 'brand') {
      keys = allKeys.filter((k) => k.startsWith(`${brandId}|`));
      const people = [...new Set(keys.flatMap((k) => ix.primaries(k)))];
      const backups = [...new Set(keys.flatMap((k) => ix.backups(k)))].filter((b) => !people.includes(b));
      rows.push({ kind: 'group', label: 'Assigned team' });
      for (const id of people) rows.push({ kind: 'emp', empId: id, sub: ix.primaryKeys(id).filter((k) => k.startsWith(`${brandId}|`)).map((k) => ix.processById.get(k.split('|')[1])?.code).join(' + ') + (ix.primaryKeys(id).some((k) => !k.startsWith(`${brandId}|`)) ? ' (also other brands)' : '') });
      if (backups.length) {
        rows.push({ kind: 'group', label: 'Trained backups' });
        for (const id of backups) rows.push({ kind: 'emp', empId: id, sub: `Backup for ${ix.backupKeys(id).filter((k) => k.startsWith(`${brandId}|`)).map((k) => ix.processById.get(k.split('|')[1])?.code).join(', ')}` });
      }
      rows.push({ kind: 'group', label: 'Daily coverage by process' });
      for (const k of keys) {
        const ru = ix.ruleByKey.get(k)!;
        rows.push({ kind: 'cov', key: k, label: `${ix.processById.get(ru.processId)?.code} · ${CALENDAR_SHORT[ru.calendar]}` });
      }
    } else if (view === 'process') {
      keys = allKeys.filter((k) => k.endsWith(`|${processId}`));
      const people = [...new Set(keys.flatMap((k) => ix.primaries(k)))];
      rows.push({ kind: 'group', label: `Coverage for ${ix.processById.get(processId)?.name} across brands` });
      for (const k of keys) rows.push({ kind: 'cov', key: k, label: `${ix.brandById.get(k.split('|')[0])?.name} · ${CALENDAR_SHORT[ix.ruleByKey.get(k)!.calendar]}` });
      rows.push({ kind: 'group', label: 'People on this process' });
      for (const id of people) rows.push({ kind: 'emp', empId: id, sub: keys.filter((k) => ix.primaries(k).includes(id)).map((k) => ix.brandById.get(k.split('|')[0])?.name).join(', ') });
    }
    return { rows, keys };
  }, [view, podId, brandId, processId, ix, state.ds]);

  if (!roster)
    return (
      <div className="page">
        <MonthBar />
        <div className="empty">No roster for this month yet. Use Generate roster to build one from the current team, rules, leave and holidays.</div>
      </div>
    );

  const brand = ix.brandById.get(brandId);
  return (
    <div className="page">
      <MonthBar />
      <div className="viewbar">
        <div className="tabs" role="tablist">
          {(['company', 'pod', 'brand', 'process', 'employee'] as View[]).map((v) => (
            <button key={v} role="tab" className={view === v ? 'on' : ''} onClick={() => { setView(v); setSel({}); }} data-testid={`view-${v}`}>
              {v === 'company' ? 'Company' : v[0].toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
        {view === 'pod' && (
          <select value={podId} onChange={(e) => setPodId(e.target.value)}>
            {state.ds.pods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        {view === 'brand' && (
          <select value={brandId} onChange={(e) => setBrandId(e.target.value)} data-testid="brand-select">
            {state.ds.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        {view === 'process' && (
          <select value={processId} onChange={(e) => setProcessId(e.target.value)}>
            {state.ds.processes.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
          </select>
        )}
        {view === 'employee' && (
          <select value={empId} onChange={(e) => setEmpId(e.target.value)} data-testid="emp-select">
            {state.ds.employees.filter((e) => e.active).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        )}
        <Legend />
      </div>

      {view === 'brand' && brand && (
        <div className="brand-card">
          <div>
            <h3>{brand.name}</h3>
            <div className="muted small">{ix.podById.get(brand.podId)?.name} · {new Set(keys.flatMap((k) => ix.primaries(k))).size === 1 ? 'Single-resource brand' : `${new Set(keys.flatMap((k) => ix.primaries(k))).size} people`}</div>
          </div>
          <div className="rule-pills">
            {keys.map((k) => {
              const ru = ix.ruleByKey.get(k)!;
              const wd = Object.entries(ru.minStaffByWeekday);
              return (
                <div className="rule-pill" key={k}>
                  <strong>{ix.processById.get(ru.processId)?.code}</strong> {CALENDAR_SHORT[ru.calendar]} · min {ru.minStaff}
                  {wd.length > 0 && ` (${wd.map(([d, n]) => `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][Number(d)]} ${n}`).join(', ')})`}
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
          ) : (
            <RosterGrid ix={ix} roster={roster} rows={rows} selection={sel} onSelect={setSel} />
          )}
        </div>
        <aside className="split-side">
          {sel.empId && sel.date ? (
            <CellPanel ix={ix} roster={roster} empId={sel.empId} date={sel.date} issues={issues} />
          ) : sel.date ? (
            <DayPanel ix={ix} roster={roster} date={sel.date} keys={view === 'company' || view === 'employee' ? undefined : keys} />
          ) : (
            <div className="panel hint">
              <h3>How to read this</h3>
              <p>Click a date header to see who is working that day and whether every brand and process is covered.</p>
              <p>Click any cell to change that person's day. Every change is re-checked straight away and the counts at the top update.</p>
              <p>Coverage rows show people available against the minimum needed. Red means short; a dash means the process is closed that day.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function Legend() {
  return (
    <div className="legend">
      <span><i className="sw c-w" />Working</span>
      <span><i className="sw c-cover" />+ covering</span>
      <span><i className="sw c-wo" />Weekly off</span>
      <span><i className="sw c-ph" />Holiday</span>
      <span><i className="sw c-l" />Leave</span>
      <span><i className="sw c-co" />Comp-off</span>
    </div>
  );
}
