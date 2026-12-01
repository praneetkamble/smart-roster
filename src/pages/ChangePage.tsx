import { useMemo, useState } from 'react';
import { Index, autoResolve, coverers, errorCount, fmtDate, inRange, markUnavailable, monthDates } from '../core';
import type { Issue, LeaveType } from '../core';
import { useStore } from '../store';
import { IssueCard } from '../components/IssueCard';
import { FormMsg } from '../components/ui';
import { MonthHeader } from '../components/MonthHeader';

interface Impact {
  empId: string;
  start: string;
  end: string;
  newIssues: Issue[];
  resolved: number;
}

export function ChangePage() {
  const { state } = useStore();
  // Remount per month so the date pickers reset to the month being viewed.
  return <ChangeInner key={state.month} />;
}

function ChangeInner() {
  const { state, roster, dispatch, issues } = useStore();
  const ix = useMemo(() => new Index(state.ds), [state.ds]);
  const dates = roster ? monthDates(roster.year, roster.month) : [];
  const active = state.ds.employees.filter((e) => e.active);
  const [empSel, setEmpId] = useState('e-priya');
  const empId = active.some((e) => e.id === empSel) ? empSel : active[0]?.id ?? '';
  const [start, setStart] = useState(dates[9] ?? '');
  const [end, setEnd] = useState(dates[9] ?? '');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [type, setType] = useState<LeaveType>('SICK');
  const [impact, setImpact] = useState<Impact | null>(null);

  if (!roster)
    return (
      <div className="page">
        <MonthHeader />
        <div className="empty">Generate a roster first.</div>
      </div>
    );

  const apply = () => {
    if (!empId) return setMsg({ kind: 'err', text: 'Pick an employee.' });
    if (!start || !end) return setMsg({ kind: 'err', text: 'Pick both dates.' });
    if (end < start) return setMsg({ kind: 'err', text: '"To" must be on or after "From".' });
    if (start < dates[0] || end > dates[dates.length - 1]) return setMsg({ kind: 'err', text: `Dates must be inside ${fmtDate(dates[0])} – ${fmtDate(dates[dates.length - 1])}. Switch month for other dates.` });
    if (!roster.cells[empId]) return setMsg({ kind: 'err', text: `${ix.empName(empId)} isn't on this month's roster yet. Regenerate first.` });
    const already = dates.filter((d) => inRange(d, start, end)).every((d) => ['L'].includes(roster.cells[empId][d]?.s));
    if (already) return setMsg({ kind: 'err', text: `${ix.empName(empId)} is already on leave for all of those days.` });
    setMsg(null);
    const res = markUnavailable(state.ds, roster, empId, start, end, type, 'Reported after roster was generated');
    dispatch({ type: 'setBoth', ds: res.ds, roster: { ...res.roster, status: 'DRAFT' }, log: `${ix.empName(empId)} unavailable ${start} → ${end} (${type.toLowerCase()})` });
    setImpact({ empId, start, end, newIssues: res.newIssues, resolved: res.resolvedIssues.length });
  };

  const fixThese = () => {
    if (!impact) return;
    const res = autoResolve(state.ds, roster, monthDates(roster.year, roster.month).filter((d) => inRange(d, impact.start, impact.end)));
    dispatch({ type: 'setRoster', roster: res.applied.length ? { ...res.roster, status: 'DRAFT' } : roster, keepVersion: true, log: res.applied.length ? `Resolved change: ${res.applied.join('; ')}` : 'No safe automatic fix for this change; the remaining options need a decision' });
  };

  const rows = impact
    ? dates
        .filter((d) => inRange(d, impact.start, impact.end))
        .flatMap((d) =>
          ix.primaryKeys(impact.empId).map((k) => {
            const need = ix.requiredFor(k, d);
            const left = coverers(ix, roster, k, d).map((c) => ix.empName(c.id) + (c.asBackup ? ' (backup)' : ''));
            return { date: d, key: k, need, left, ok: left.length >= need };
          }),
        )
    : [];
  const live = impact ? issues.filter((i) => impact.newIssues.some((n) => n.id === i.id)) : [];

  return (
    <div className="page">
      <MonthHeader />
      <div className="two-col">
        <section className="card">
          <div className="section-h">Report a change</div>
          <p className="muted small">
            Mark someone unavailable after the roster is out. Only the affected days change; the rest of the month stays as it is, so nobody else is reshuffled without a reason.
          </p>
          <div className="form">
            <label>Employee
              <select value={empId} onChange={(e) => setEmpId(e.target.value)} data-testid="chg-emp">
                {active.map((e) => (
                  <option key={e.id} value={e.id}>{e.name} — {ix.primaryKeys(e.id).map((k) => ix.bpLabel(k)).join(', ') || 'no primary work'}</option>
                ))}
              </select>
            </label>
            <div className="row">
              <label>From<input type="date" value={start} min={dates[0]} max={dates[dates.length - 1]} onChange={(e) => { setStart(e.target.value); if (end < e.target.value) setEnd(e.target.value); }} data-testid="chg-start" /></label>
              <label>To<input type="date" value={end} min={start} max={dates[dates.length - 1]} onChange={(e) => setEnd(e.target.value)} data-testid="chg-end" /></label>
              <label>Reason
                <select value={type} onChange={(e) => setType(e.target.value as LeaveType)}>
                  <option value="SICK">Sick</option>
                  <option value="PLANNED">Planned leave</option>
                  <option value="UNPLANNED">Unplanned / emergency</option>
                </select>
              </label>
            </div>
            <FormMsg msg={msg} />
            <button className="btn primary" onClick={apply} data-testid="chg-apply">Mark unavailable and check impact</button>
          </div>
          <h4>Recent changes</h4>
          <ul className="log">
            {state.log.slice(0, 8).map((l, i) => (
              <li key={i}><span className="muted small">{new Date(l.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span> {l.text}</li>
            ))}
          </ul>
        </section>
        <section className="card" data-testid="impact">
          <div className="section-h">Impact</div>
          {!impact ? (
            <p className="muted">The coverage check for the chosen days will show here.</p>
          ) : (
            <>
              <p>
                <strong>{ix.empName(impact.empId)}</strong> off {fmtDate(impact.start)}{impact.end !== impact.start ? ` → ${fmtDate(impact.end)}` : ''}. Their processes on those days:
              </p>
              <table className="tbl compact">
                <thead><tr><th>Day</th><th>Brand · process</th><th>Need</th><th>Still available</th><th /></tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className={r.need && !r.ok ? 'row-bad' : ''}>
                      <td>{fmtDate(r.date)}</td>
                      <td>{ix.bpLabel(r.key)}</td>
                      <td className="num">{r.need || '–'}</td>
                      <td>{r.need ? r.left.join(', ') || 'Nobody' : 'Closed'}</td>
                      <td>{!r.need ? '' : r.ok ? <span className="good">Covered</span> : <span className="bad">Gap</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="impact-sum">
                {rows.every((r) => !r.need || r.ok)
                  ? 'Every minimum is met on these days, by the remaining team and any backups shown above.'
                  : `${impact.newIssues.filter((i) => i.severity === 'ERROR').length} new must-fix issue(s). Month total now ${errorCount(issues)}.`}
              </div>
              {live.some((i) => i.severity === 'ERROR') && (
                <button className="btn primary" onClick={fixThese} data-testid="chg-fix">Apply safe fixes for these days</button>
              )}
              <div className="issue-list">
                {live.map((i) => <IssueCard key={i.id} issue={i} />)}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
