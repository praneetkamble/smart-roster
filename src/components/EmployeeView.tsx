import { WEEKDAY_SHORT, dutiesOn, holidayName, monthDates, parseISO, weekday } from '../core';
import type { Index, Issue, Roster } from '../core';
import type { Selection } from './RosterGrid';
import { IssueCard } from './IssueCard';

const WORD: Record<string, string> = { W: 'Working', WO: 'Weekly off', PH: 'Holiday', L: 'Leave', CO: 'Comp-off' };

export function EmployeeView({ ix, roster, empId, issues, onSelect }: { ix: Index; roster: Roster; empId: string; issues: Issue[]; onSelect: (s: Selection) => void }) {
  const e = ix.empById.get(empId);
  const row = roster.cells[empId];
  if (!e || !row) return <div className="empty">This employee is not on this month's roster (inactive or added after generation).</div>;
  const dates = monthDates(roster.year, roster.month);
  const count = (s: string) => dates.filter((d) => row[d].s === s).length;
  const phWorked = dates.filter((d) => row[d].s === 'W' && holidayName(ix.ds, d) && dutiesOn(ix, roster, empId, d).length).length;
  const covers = dates.reduce((n, d) => n + (row[d].covers?.length ?? 0), 0);
  const lead = e.podId ? ix.podById.get(e.podId)?.leadId : null;
  const lead0 = (weekday(dates[0]) + 6) % 7; // Monday-first offset
  const mine = issues.filter((i) => i.employeeId === empId || (i.brandId && ix.primaryKeys(empId).includes(`${i.brandId}|${i.processId}`)));
  return (
    <div className="emp-view">
      <div className="emp-head">
        <div>
          <h3>{e.name}{e.isLead && <em className="tag">Pod lead</em>}</h3>
          <div className="muted small">
            {ix.podById.get(e.podId)?.name} · reports to {lead && lead !== e.id ? ix.empName(lead) : 'operations manager'} · prefers off on {e.preferredOffDays.length ? e.preferredOffDays.map((d) => WEEKDAY_SHORT[d]).join('/') : 'no preference'}
          </div>
        </div>
        <div className="stats">
          <div><b>{count('W')}</b><span>working</span></div>
          <div><b>{count('WO')}</b><span>weekly offs</span></div>
          <div><b>{count('PH')}</b><span>holidays off</span></div>
          <div><b>{count('L')}</b><span>leave</span></div>
          <div><b>{count('CO')}</b><span>comp-offs</span></div>
          <div><b>{phWorked}</b><span>holidays worked</span></div>
          <div><b>{covers}</b><span>backup covers</span></div>
        </div>
      </div>
      <div className="assign-list">
        {ix.primaryKeys(empId).map((k) => <span className="chip" key={k}>{ix.bpLabel(k)}</span>)}
        {ix.backupKeys(empId).map((k) => <span className="chip chip-muted" key={k}>backup: {ix.bpLabel(k)}</span>)}
      </div>
      <div className="cal">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="cal-h">{d}</div>)}
        {Array.from({ length: lead0 }).map((_, i) => <div key={`b${i}`} />)}
        {dates.map((d) => {
          const c = row[d];
          const duties = dutiesOn(ix, roster, empId, d);
          return (
            <button key={d} className={`cal-d ${c.s === 'W' ? (c.covers?.length ? 'c-cover' : 'c-w') : `c-${c.s.toLowerCase()}`}`} onClick={() => onSelect({ empId, date: d })}>
              <div className="cal-n">{parseISO(d).d}{c.locked && <span className="lockdot" title="Set manually" />}</div>
              <div className="cal-s">{WORD[c.s]}</div>
              {holidayName(ix.ds, d) && <div className="cal-x">{holidayName(ix.ds, d)}</div>}
              {c.s === 'W' && <div className="cal-x">{duties.map((k) => ix.bpLabel(k)).join(', ') || 'No process open'}</div>}
            </button>
          );
        })}
      </div>
      {mine.length > 0 && (
        <div className="emp-issues">
          <h4>Issues involving {e.name.split(' ')[0]} ({mine.length})</h4>
          {mine.slice(0, 12).map((i) => <IssueCard key={i.id} issue={i} />)}
        </div>
      )}
    </div>
  );
}
