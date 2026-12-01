import { cloneRoster } from './model';
import type { Action, CellStatus, ISODate, Roster } from './types';

/** Applies a suggested fix. Touched cells are locked so regeneration keeps them. */
export function applyAction(r: Roster, a: Action): Roster {
  const n = cloneRoster(r);
  if (a.kind === 'ADD_COVER') {
    const c = n.cells[a.employeeId]?.[a.date];
    if (!c) return n;
    c.covers = [...new Set([...(c.covers ?? []), a.bpKey])];
    c.locked = true;
  } else {
    const from = n.cells[a.employeeId]?.[a.from];
    const to = n.cells[a.employeeId]?.[a.to];
    if (!from || !to) return n;
    n.cells[a.employeeId][a.from] = { s: 'W', locked: true, covers: a.thenCover ? [a.thenCover] : undefined };
    n.cells[a.employeeId][a.to] = { s: 'WO', locked: true };
  }
  return n;
}

/** Manual edit of a single day. */
export function setCell(r: Roster, empId: string, date: ISODate, s: CellStatus, covers?: string[]): Roster {
  const n = cloneRoster(r);
  if (!n.cells[empId]) n.cells[empId] = {};
  n.cells[empId][date] = { s, locked: true, covers: s === 'W' && covers?.length ? covers : undefined };
  return n;
}

export function unlockCell(r: Roster, empId: string, date: ISODate): Roster {
  const n = cloneRoster(r);
  const c = n.cells[empId]?.[date];
  if (c) delete c.locked;
  return n;
}
