import { Fragment } from 'react';
import { WEEKDAY_SHORT, coverers, holidayName, monthDates, parseISO, weekday } from '../core';
import type { Index, ISODate, Roster } from '../core';

export type GridRow =
  | { kind: 'group'; label: string; sub?: string }
  | { kind: 'emp'; empId: string; sub?: string }
  | { kind: 'cov'; key: string; label?: string }
  | { kind: 'gaps'; label: string; keys: string[] };

export interface Selection {
  empId?: string;
  date?: ISODate;
}

const STATUS_LABEL: Record<string, string> = { WO: 'WO', PH: 'PH', L: 'L', CO: 'CO' };

export function RosterGrid({
  ix,
  roster,
  rows,
  selection,
  onSelect,
}: {
  ix: Index;
  roster: Roster;
  rows: GridRow[];
  selection: Selection;
  onSelect: (s: Selection) => void;
}) {
  const dates = monthDates(roster.year, roster.month);
  const cols = `var(--rh-w) repeat(${dates.length}, minmax(26px, 1fr))`;
  return (
    <div className="grid-wrap">
      <div className="grid" style={{ gridTemplateColumns: cols }}>
        <div className="gh gh-corner">{roster.year}-{String(roster.month).padStart(2, '0')}</div>
        {dates.map((d) => {
          const wd = weekday(d);
          const ph = holidayName(ix.ds, d);
          return (
            <button
              key={d}
              data-testid={`day-${d}`}
              className={`gh ${wd === 0 ? 'sun' : ''} ${ph ? 'hol' : ''} ${selection.date === d && !selection.empId ? 'sel' : ''}`}
              title={ph ? `${ph} (public holiday)` : `${WEEKDAY_SHORT[wd]} ${parseISO(d).d}: who is working?`}
              onClick={() => onSelect({ date: d })}
            >
              <span className="gh-wd">{WEEKDAY_SHORT[wd][0]}</span>
              <span className="gh-d">{parseISO(d).d}</span>
            </button>
          );
        })}
        {rows.map((row, i) => (
          <Fragment key={i}>{renderRow(ix, roster, row, dates, selection, onSelect)}</Fragment>
        ))}
      </div>
    </div>
  );
}

function renderRow(ix: Index, r: Roster, row: GridRow, dates: ISODate[], sel: Selection, onSelect: (s: Selection) => void) {
  if (row.kind === 'group')
    return (
      <div className="g-group" style={{ gridColumn: `1 / span ${dates.length + 1}` }}>
        <strong>{row.label}</strong>
        {row.sub && <span>{row.sub}</span>}
      </div>
    );
  if (row.kind === 'emp') {
    const e = ix.empById.get(row.empId);
    if (!e || !r.cells[row.empId]) return null;
    return (
      <>
        <button data-testid={`row-${e.id}`} className={`rh ${sel.empId === e.id && !sel.date ? 'sel' : ''}`} onClick={() => onSelect({ empId: e.id })}>
          <span className="rh-name">
            {e.name}
            {e.isLead && <em className="tag">Lead</em>}
          </span>
          {row.sub && <span className="rh-sub">{row.sub}</span>}
        </button>
        {dates.map((d) => {
          const c = r.cells[row.empId][d] ?? { s: 'W' as const };
          const selected = sel.empId === row.empId && sel.date === d;
          const cls = c.s === 'W' ? (c.covers?.length ? 'c-cover' : 'c-w') : `c-${c.s.toLowerCase()}`;
          const title =
            c.s === 'W'
              ? c.covers?.length
                ? `Working + covering ${c.covers.map((k) => ix.bpLabel(k)).join(', ')}`
                : 'Working'
              : { WO: 'Weekly off', PH: 'Public holiday off', L: 'Leave', CO: 'Comp-off' }[c.s];
          return (
            <button
              key={d}
              data-testid={`cell-${row.empId}-${d}`}
              data-status={c.s}
              className={`gc ${cls} ${selected ? 'sel' : ''} ${c.locked ? 'locked' : ''}`}
              title={`${e.name} · ${d}: ${title}${c.locked ? ' (manually set)' : ''}`}
              onClick={() => onSelect({ empId: row.empId, date: d })}
            >
              {c.s === 'W' ? (c.covers?.length ? `+${c.covers.length}` : '') : STATUS_LABEL[c.s]}
            </button>
          );
        })}
      </>
    );
  }
  if (row.kind === 'cov') {
    return (
      <>
        <div className="rh rh-cov">
          <span className="rh-name">{row.label ?? ix.bpLabel(row.key)}</span>
          <span className="rh-sub">coverage (have/need)</span>
        </div>
        {dates.map((d) => {
          const need = ix.requiredFor(row.key, d);
          if (!need)
            return (
              <div key={d} data-testid={`cov-${row.key}-${d}`} className="cv cv-closed" title="Closed (not an operating day)">
                –
              </div>
            );
          const have = coverers(ix, r, row.key, d);
          const cls = have.length === 0 ? 'cv-zero' : have.length < need ? 'cv-short' : have.length > need ? 'cv-surplus' : 'cv-ok';
          return (
            <button
              key={d}
              data-testid={`cov-${row.key}-${d}`}
              className={`cv ${cls}`}
              title={`${ix.bpLabel(row.key)} ${d}: ${have.length}/${need}${have.length ? ` (${have.map((h) => ix.empName(h.id) + (h.asBackup ? ' as backup' : '')).join(', ')})` : ''}`}
              onClick={() => onSelect({ date: d })}
            >
              {have.length}/{need}
            </button>
          );
        })}
      </>
    );
  }
  // gaps summary row
  return (
    <>
      <div className="rh rh-cov">
        <span className="rh-name">{row.label}</span>
        <span className="rh-sub">processes short per day</span>
      </div>
      {dates.map((d) => {
        const short = row.keys.filter((k) => {
          const need = ix.requiredFor(k, d);
          return need > 0 && coverers(ix, r, k, d).length < need;
        }).length;
        return (
          <button key={d} data-testid={`health-${d}`} className={`cv health ${short ? 'cv-zero' : 'cv-ok'}`} onClick={() => onSelect({ date: d })} title={short ? `${short} process(es) short on this day` : 'All operating processes covered'}>
            {short || ''}
          </button>
        );
      })}
    </>
  );
}
