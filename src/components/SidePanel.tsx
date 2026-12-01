import { CALENDAR_SHORT, coverers, dutiesOn, fmtDate, holidayName, setCell, unlockCell } from '../core';
import type { CellStatus, Index, ISODate, Issue, Roster } from '../core';
import { useStore } from '../store';
import { IssueCard } from './IssueCard';

export function DayPanel({ ix, roster, date, keys }: { ix: Index; roster: Roster; date: ISODate; keys?: string[] }) {
  const ph = holidayName(ix.ds, date);
  const ruleKeys = (keys ?? ix.ds.rules.map((r) => `${r.brandId}|${r.processId}`)).filter((k) => ix.ruleByKey.has(k));
  const open = ruleKeys.filter((k) => ix.requiredFor(k, date) > 0);
  const closed = ruleKeys.length - open.length;
  const rows = open.map((k) => ({ k, need: ix.requiredFor(k, date), have: coverers(ix, roster, k, date) }));
  rows.sort((a, b) => Number(a.have.length >= a.need) - Number(b.have.length >= b.need));
  const off = Object.entries(roster.cells).filter(([, row]) => row[date]?.s !== 'W');
  return (
    <div className="panel">
      <div className="panel-h">
        <div>
          <div className="eyebrow">Day view</div>
          <h3>{fmtDate(date)}</h3>
          {ph && <div className="muted">Public holiday: {ph}</div>}
        </div>
      </div>
      <div className="muted small">
        {open.length} processes operating, {closed} closed. {rows.filter((r) => r.have.length < r.need).length} short.
      </div>
      <table className="tbl compact">
        <thead>
          <tr>
            <th>Brand · process</th>
            <th>Need</th>
            <th>Who</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ k, need, have }) => (
            <tr key={k} className={have.length < need ? 'row-bad' : ''}>
              <td>
                {ix.bpLabel(k)}
                <div className="muted small">{CALENDAR_SHORT[ix.ruleByKey.get(k)!.calendar]}</div>
              </td>
              <td className="num">
                {have.length}/{need}
              </td>
              <td>
                {have.length ? have.map((h) => <div key={h.id}>{ix.empName(h.id)}{h.asBackup && <em className="tag">backup</em>}</div>) : <span className="bad">Nobody</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!keys && (
        <>
          <h4>Off today ({off.length})</h4>
          <div className="chips">
            {off.map(([id, row]) => (
              <span key={id} className={`chip c-${row[date].s.toLowerCase()}`}>
                {ix.empName(id)} · {row[date].s}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const STATUS_OPTS: { s: CellStatus; label: string }[] = [
  { s: 'W', label: 'Working' },
  { s: 'WO', label: 'Weekly off' },
  { s: 'L', label: 'Leave' },
  { s: 'CO', label: 'Comp-off' },
  { s: 'PH', label: 'Holiday off' },
];

export function CellPanel({ ix, roster, empId, date, issues }: { ix: Index; roster: Roster; empId: string; date: ISODate; issues: Issue[] }) {
  const { dispatch } = useStore();
  const e = ix.empById.get(empId)!;
  const c = roster.cells[empId][date];
  const duties = dutiesOn(ix, roster, empId, date);
  const coverOptions = [
    ...ix.backupKeys(empId).map((k) => ({ k, trained: true })),
    ...ix.ds.rules
      .map((r) => `${r.brandId}|${r.processId}`)
      .filter((k) => !ix.backupKeys(empId).includes(k) && !ix.primaryKeys(empId).includes(k))
      .filter((k) => ix.requiredFor(k, date) > 0 && coverers(ix, roster, k, date).length < ix.requiredFor(k, date))
      .map((k) => ({ k, trained: false })),
  ];
  const related = issues.filter((i) => i.date === date && (i.employeeId === empId || duties.some((k) => `${i.brandId}|${i.processId}` === k) || ix.primaryKeys(empId).some((k) => `${i.brandId}|${i.processId}` === k)));
  const set = (s: CellStatus, covers?: string[]) =>
    dispatch({ type: 'setRoster', roster: { ...setCell(roster, empId, date, s, covers), status: 'DRAFT' }, log: `Manual edit: ${e.name} on ${fmtDate(date)} set to ${s}${covers?.length ? ` covering ${covers.map((k) => ix.bpLabel(k)).join(', ')}` : ''}`, keepVersion: true });
  const leave = ix.leaveOn(empId, date);
  return (
    <div className="panel">
      <div className="panel-h">
        <div>
          <div className="eyebrow">Edit day</div>
          <h3>{e.name}</h3>
          <div className="muted">{fmtDate(date)}{holidayName(ix.ds, date) ? ` · ${holidayName(ix.ds, date)}` : ''}</div>
        </div>
      </div>
      {leave && <div className="note">Approved {leave.type.toLowerCase()} leave {leave.start} → {leave.end}</div>}
      <div className="seg">
        {STATUS_OPTS.map((o) => (
          <button key={o.s} className={c.s === o.s ? 'on' : ''} onClick={() => set(o.s, o.s === 'W' ? c.covers : undefined)}>
            {o.label}
          </button>
        ))}
      </div>
      <div className="muted small">
        {c.locked ? 'Set manually. Regenerating keeps this day as it is.' : 'Set by the generator.'}{' '}
        {c.locked && (
          <button className="link" onClick={() => dispatch({ type: 'setRoster', roster: unlockCell(roster, empId, date), keepVersion: true })}>
            Let the generator decide
          </button>
        )}
      </div>
      <h4>Responsibilities</h4>
      <ul className="plain">
        {ix.primaryKeys(empId).map((k) => (
          <li key={k}>
            {ix.bpLabel(k)} <span className="muted small">{ix.requiredFor(k, date) ? `needs ${ix.requiredFor(k, date)} today` : 'closed today'}</span>
          </li>
        ))}
        {(c.covers ?? []).map((k) => (
          <li key={k}>
            {ix.bpLabel(k)} <em className="tag">cover</em>{' '}
            <button className="link" onClick={() => set('W', (c.covers ?? []).filter((x) => x !== k))}>
              remove
            </button>
          </li>
        ))}
      </ul>
      {c.s === 'W' && coverOptions.length > 0 && (
        <>
          <h4>Add cover for</h4>
          <div className="chips">
            {coverOptions
              .filter((o) => !(c.covers ?? []).includes(o.k))
              .slice(0, 12)
              .map((o) => (
                <button key={o.k} className="chip chip-btn" onClick={() => set('W', [...(c.covers ?? []), o.k])}>
                  + {ix.bpLabel(o.k)} {o.trained ? <em className="tag">trained</em> : <em className="tag warn">short today</em>}
                </button>
              ))}
          </div>
        </>
      )}
      {related.length > 0 && (
        <>
          <h4>Issues touching this day</h4>
          {related.map((i) => (
            <IssueCard key={i.id} issue={i} compact />
          ))}
        </>
      )}
    </div>
  );
}
