import { CALENDAR_SHORT, cancelLeaveDay, coverers, dutiesOn, fmtDate, holidayName, isHoliday, setCell, unlockCell } from '../core';
import type { CellStatus, Index, ISODate, Issue, Roster } from '../core';
import { uid, useStore } from '../store';
import { IssueCard } from './IssueCard';

export function DayPanel({ ix, roster, date, keys, onClose }: { ix: Index; roster: Roster; date: ISODate; keys?: string[]; onClose: () => void }) {
  const ph = holidayName(ix.ds, date);
  const ruleKeys = (keys ?? ix.ds.rules.map((r) => `${r.brandId}|${r.processId}`)).filter((k) => ix.ruleByKey.has(k));
  const open = ruleKeys.filter((k) => ix.requiredFor(k, date) > 0);
  const closed = ruleKeys.length - open.length;
  const rows = open.map((k) => ({ k, need: ix.requiredFor(k, date), have: coverers(ix, roster, k, date) }));
  rows.sort((a, b) => Number(a.have.length >= a.need) - Number(b.have.length >= b.need));
  const short = rows.filter((r) => r.have.length < r.need).length;
  const off = Object.entries(roster.cells).filter(([id, row]) => ix.empById.get(id)?.active && row[date] && row[date].s !== 'W');
  const working = Object.entries(roster.cells).filter(([id, row]) => ix.empById.get(id)?.active && row[date]?.s === 'W').length;
  return (
    <div className="panel" data-testid="day-panel">
      <div className="panel-h">
        <div>
          <div className="eyebrow">Day</div>
          <h3>{fmtDate(date)}</h3>
          {ph && <div className="meta">Public holiday · {ph}</div>}
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close">×</button>
      </div>
      <div className="mini-ledger">
        <div><b>{working}</b><span>working</span></div>
        <div><b>{open.length}</b><span>open</span></div>
        <div><b>{closed}</b><span>closed</span></div>
        <div className={short ? 'bad' : 'ok'}><b>{short}</b><span>short</span></div>
      </div>
      {rows.length === 0 ? (
        <p className="meta">No process operates on this day.</p>
      ) : (
        <table className="tbl compact">
          <thead>
            <tr><th>Brand · process</th><th className="num">Have</th><th>Who</th></tr>
          </thead>
          <tbody>
            {rows.map(({ k, need, have }) => (
              <tr key={k} className={have.length < need ? 'row-bad' : ''}>
                <td>
                  {ix.bpLabel(k)}
                  <div className="meta">{CALENDAR_SHORT[ix.ruleByKey.get(k)!.calendar]}</div>
                </td>
                <td className="num">{have.length}/{need}</td>
                <td>{have.length ? have.map((h) => <div key={h.id}>{ix.empName(h.id)}{h.asBackup && <em className="tag">cover</em>}</div>) : <span className="bad">Nobody</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!keys && off.length > 0 && (
        <>
          <h4>Off ({off.length})</h4>
          <div className="chips">
            {off.map(([id, row]) => (
              <span key={id} className={`chip c-${row[date].s.toLowerCase()}`}>{ix.empName(id)} · {row[date].s}</span>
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
const WORD: Record<CellStatus, string> = { W: 'working', WO: 'weekly off', L: 'leave', CO: 'comp-off', PH: 'holiday off' };

export function CellPanel({ ix, roster, empId, date, issues, onClose }: { ix: Index; roster: Roster; empId: string; date: ISODate; issues: Issue[]; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const e = ix.empById.get(empId);
  const c = roster.cells[empId]?.[date];
  if (!e || !c) return null;
  const duties = dutiesOn(ix, roster, empId, date);
  const holiday = isHoliday(ix.ds, date);
  const leave = ix.leaveOn(empId, date);
  const compOff = ix.compOffOn(empId, date);
  const coverOptions = [
    ...ix.backupKeys(empId).filter((k) => ix.requiredFor(k, date) > 0).map((k) => ({ k, trained: true })),
    ...ix.ds.rules
      .map((r) => `${r.brandId}|${r.processId}`)
      .filter((k) => !ix.backupKeys(empId).includes(k) && !ix.primaryKeys(empId).includes(k))
      .filter((k) => ix.requiredFor(k, date) > 0 && coverers(ix, roster, k, date).length < ix.requiredFor(k, date))
      .map((k) => ({ k, trained: false })),
  ].filter((o) => !(c.covers ?? []).includes(o.k));
  const related = issues.filter(
    (i) => i.date === date && (i.employeeId === empId || [...duties, ...ix.primaryKeys(empId)].includes(`${i.brandId}|${i.processId}`)),
  );

  const apply = (s: CellStatus, covers?: string[]) => {
    const next = { ...setCell(roster, empId, date, s, covers), status: 'DRAFT' as const };
    const log = `Manual edit: ${e.name} on ${fmtDate(date)} → ${WORD[s]}${covers?.length ? ` covering ${covers.map((k) => ix.bpLabel(k)).join(', ')}` : ''}`;
    let ds = state.ds;
    // Keep leave / comp-off records in step with what the roster shows.
    if ((leave && s !== 'L') || (compOff && s !== 'CO')) {
      const what = leave ? `approved ${leave.type.toLowerCase()} leave` : 'an approved comp-off';
      if (!window.confirm(`${e.name} has ${what} on ${fmtDate(date)}. Cancel it for this day and set the day to ${WORD[s]}?`)) return;
      ds = cancelLeaveDay(ds, empId, date);
    }
    if (s === 'L' && !leave) ds = { ...ds, leaves: [...ds.leaves, { id: uid('lv'), employeeId: empId, start: date, end: date, type: 'UNPLANNED', note: 'Set from the roster' }] };
    if (s === 'CO' && !compOff) ds = { ...ds, compOffs: [...ds.compOffs, { id: uid('co'), employeeId: empId, date, note: 'Set from the roster' }] };
    if (ds !== state.ds) dispatch({ type: 'setBoth', ds, roster: next, log });
    else dispatch({ type: 'setRoster', roster: next, log, keepVersion: true });
  };

  return (
    <div className="panel" data-testid="cell-panel">
      <div className="panel-h">
        <div>
          <div className="eyebrow">Edit day</div>
          <h3>{e.name}</h3>
          <div className="meta">{fmtDate(date)}{holidayName(ix.ds, date) ? ` · ${holidayName(ix.ds, date)}` : ''}</div>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close">×</button>
      </div>
      {leave && <div className="note">On record: {leave.type.toLowerCase()} leave {leave.start === leave.end ? leave.start : `${leave.start} → ${leave.end}`}</div>}
      {compOff && <div className="note">On record: comp-off{compOff.note ? ` (${compOff.note})` : ''}</div>}
      <div className="seg" role="group" aria-label="Day status">
        {STATUS_OPTS.map((o) => (
          <button
            key={o.s}
            className={c.s === o.s ? 'on' : ''}
            disabled={o.s === 'PH' && !holiday && c.s !== 'PH'}
            title={o.s === 'PH' && !holiday ? 'Not a public holiday' : ''}
            onClick={() => c.s !== o.s && apply(o.s, o.s === 'W' ? c.covers : undefined)}
            data-testid={`set-${o.s}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <div className="meta">
        {c.locked ? 'Set by hand. Regenerating keeps this day.' : 'Set by the generator.'}{' '}
        {c.locked && (
          <button className="link" data-testid="unlock" onClick={() => dispatch({ type: 'setRoster', roster: { ...unlockCell(roster, empId, date), status: 'DRAFT' }, keepVersion: true, log: `${e.name} ${fmtDate(date)}: handed back to the generator` })}>
            Let the generator decide
          </button>
        )}
      </div>
      <h4>Responsibilities</h4>
      <ul className="plain">
        {ix.primaryKeys(empId).length === 0 && !(c.covers ?? []).length && <li className="meta">No primary assignment.</li>}
        {ix.primaryKeys(empId).map((k) => (
          <li key={k}>
            {ix.bpLabel(k)} <span className="meta">{ix.requiredFor(k, date) ? `needs ${ix.requiredFor(k, date)}` : 'closed'}</span>
          </li>
        ))}
        {(c.covers ?? []).map((k) => (
          <li key={k}>
            {ix.bpLabel(k)} <em className="tag">cover</em>{' '}
            <button className="link" onClick={() => apply('W', (c.covers ?? []).filter((x) => x !== k))} data-testid="remove-cover">remove</button>
          </li>
        ))}
      </ul>
      {c.s === 'W' && coverOptions.length > 0 && (
        <>
          <h4>Add cover</h4>
          <div className="chips">
            {coverOptions.slice(0, 12).map((o) => (
              <button key={o.k} className="chip chip-btn" onClick={() => apply('W', [...(c.covers ?? []), o.k])} data-testid="add-cover">
                + {ix.bpLabel(o.k)} {o.trained ? <em className="tag">trained</em> : <em className="tag warn">short today</em>}
              </button>
            ))}
          </div>
        </>
      )}
      {related.length > 0 && (
        <>
          <h4>Issues on this day</h4>
          {related.map((i) => <IssueCard key={i.id} issue={i} compact />)}
        </>
      )}
    </div>
  );
}
