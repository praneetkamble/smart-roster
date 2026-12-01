import { weekOwesOff, monthDates, monthWeeks, weekday } from './dates';
import { Index, coverers, dutiesOn, isHoliday } from './model';
import type { Cell, Dataset, ISODate, Roster } from './types';

/**
 * Builds a monthly roster.
 *
 * Order of decisions (hard constraints first, preferences last):
 *  1. Manager-locked cells from the previous version are kept as they are.
 *  2. Approved leave and comp-offs are fixed days off.
 *  3. Public holidays: everyone is off unless a process that runs on the
 *     holiday needs them; the minimum number of people is called in.
 *  4. Weekly offs: one per Mon–Sun week (configurable). Each off is placed on
 *     the cheapest day: a day the person's brands are closed is free, a day
 *     that needs a trained backup costs more, a day that leaves a process
 *     uncovered costs the most. Preferences and spreading teammates apart are
 *     small tie-breaking costs, so coverage always wins over a preference.
 *  5. Remaining gaps (leave, comp-off) are filled with trained backups.
 *  6. Anything still unmet is left visible; validate() reports it. The
 *     generator never hides a gap by quietly cancelling someone's rest day.
 */
export function generateRoster(ds: Dataset, year: number, month: number, prev?: Roster): Roster {
  const ix = new Index(ds);
  const dates = monthDates(year, month);
  const emps = ix.activeEmployees();
  const r: Roster = { year, month, cells: {}, status: 'DRAFT', generatedAt: new Date().toISOString() };
  const keepPrev = prev && prev.year === year && prev.month === month;

  // 1-2. Locked cells, leave, comp-off, otherwise tentatively working.
  for (const e of emps) {
    r.cells[e.id] = {};
    for (const d of dates) {
      const locked = keepPrev ? prev!.cells[e.id]?.[d] : undefined;
      if (locked?.locked) r.cells[e.id][d] = { ...locked, covers: locked.covers ? [...locked.covers] : undefined };
      else if (ix.leaveOn(e.id, d)) r.cells[e.id][d] = { s: 'L' };
      else if (ix.compOffOn(e.id, d)) r.cells[e.id][d] = { s: 'CO' };
      else r.cells[e.id][d] = { s: 'W' };
    }
  }
  const free = (id: string, d: ISODate): Cell | null => {
    const c = r.cells[id]?.[d];
    return c && !c.locked ? c : null;
  };

  // 3. Public holidays.
  const holidaysWorked = new Map<string, number>();
  for (const d of dates.filter((x) => isHoliday(ds, x))) {
    for (const e of emps) {
      const c = free(e.id, d);
      if (c && c.s === 'W') c.s = 'PH';
    }
    for (const rule of ds.rules) {
      const key = `${rule.brandId}|${rule.processId}`;
      const need = ix.requiredFor(key, d);
      if (!need) continue;
      let have = coverers(ix, r, key, d).length;
      const pool = ix
        .primaries(key)
        .filter((id) => free(id, d)?.s === 'PH')
        .sort((a, b) => {
          // Prefer people needed by more running processes today, then whoever has worked fewer holidays.
          const na = ix.primaryKeys(a).filter((k) => ix.requiredFor(k, d) > 0).length;
          const nb = ix.primaryKeys(b).filter((k) => ix.requiredFor(k, d) > 0).length;
          return nb - na || (holidaysWorked.get(a) ?? 0) - (holidaysWorked.get(b) ?? 0) || a.localeCompare(b);
        });
      for (const id of pool) {
        if (have >= need) break;
        free(id, d)!.s = 'W';
        holidaysWorked.set(id, (holidaysWorked.get(id) ?? 0) + 1);
        have++;
      }
    }
  }

  // 4. Weekly offs.
  const weekendOffs = new Map<string, number>();
  const backupUses = new Map<string, number>();
  const empBrands = new Map(emps.map((e) => [e.id, new Set(ix.primaryKeys(e.id).map((k) => k.split('|')[0]))]));

  const findBackup = (key: string, d: ISODate, exclude: string): string | null => {
    const cands = ix
      .backups(key)
      .filter((id) => id !== exclude && r.cells[id]?.[d]?.s === 'W')
      .filter((id) => (r.cells[id][d].covers?.length ?? 0) < ds.settings.maxBackupCoversPerDay)
      .filter((id) => !coverers(ix, r, key, d).some((c) => c.id === id))
      .filter((id) => {
        const span = ix.shiftSpan([...dutiesOn(ix, r, id, d), key]);
        return !span || span.hours <= ds.settings.maxShiftHours;
      })
      .sort((a, b) => (backupUses.get(a) ?? 0) - (backupUses.get(b) ?? 0) || a.localeCompare(b));
    return cands[0] ?? null;
  };

  type Plan = { cost: number; day: ISODate; backups: [string, string][] };
  const planOff = (empId: string, week: ISODate[]): Plan | null => {
    const e = ix.empById.get(empId)!;
    let best: Plan | null = null;
    for (const d of week) {
      const c = free(empId, d);
      if (!c || c.s !== 'W') continue;
      let cost = 0;
      const backups: [string, string][] = [];
      if (c.covers?.length) cost += 2000; // already promised as someone's cover
      for (const key of ix.primaryKeys(empId)) {
        const need = ix.requiredFor(key, d);
        if (!need) continue;
        const left = coverers(ix, r, key, d).filter((x) => x.id !== empId).length;
        if (left >= need) continue;
        const b = findBackup(key, d, empId);
        if (b) {
          cost += 60;
          // Don't borrow a backup on the day that is their own natural off (all their brands closed).
          const bKeys = ix.primaryKeys(b);
          if (bKeys.length && bKeys.every((k) => ix.requiredFor(k, d) === 0)) cost += 300;
          backups.push([b, key]);
        } else cost += 1000;
      }
      const wd = weekday(d);
      if (e.preferredOffDays.length && !e.preferredOffDays.includes(wd)) cost += 25;
      // Spread offs: teammates on the same brand, then the same pod.
      for (const o of emps) {
        if (o.id === empId || r.cells[o.id][d].s !== 'WO') continue;
        const shared = [...empBrands.get(empId)!].some((b) => empBrands.get(o.id)!.has(b));
        if (shared) cost += 15;
        else if (o.podId === e.podId) cost += 3;
      }
      // Fairness: weekend offs rotate unless someone asked for them.
      if ((wd === 0 || wd === 6) && !e.preferredOffDays.includes(wd)) cost += 2 * (weekendOffs.get(empId) ?? 0);
      // Avoid long runs without a break: longest working stretch up to the end
      // of this week if the off goes on d.
      let run = 0, longest = 0;
      for (const x of dates) {
        if (x > week[week.length - 1]) break;
        run = x !== d && r.cells[empId][x].s === 'W' ? run + 1 : 0;
        longest = Math.max(longest, run);
      }
      if (longest > ds.settings.maxConsecutiveDays) cost += 40;
      if (!best || cost < best.cost) best = { cost, day: d, backups };
    }
    return best;
  };

  for (const week of monthWeeks(year, month)) {
    if (!weekOwesOff(week)) continue;
    const owed = new Map<string, number>();
    for (const e of emps) {
      const already = week.filter((d) => r.cells[e.id][d].s === 'WO').length;
      if (e.weeklyOffsPerWeek - already > 0) owed.set(e.id, e.weeklyOffsPerWeek - already);
    }
    // Free choices first (a closed day or a preference-only cost), so natural
    // offs are locked in before anyone borrows that person as a backup. After
    // that, most-constrained first: whoever's cheapest option is the most
    // expensive picks next.
    while (owed.size) {
      let cheap: { id: string; plan: Plan } | null = null;
      let tight: { id: string; plan: Plan } | null = null;
      for (const id of [...owed.keys()].sort()) {
        const plan = planOff(id, week);
        if (!plan) continue;
        if (plan.cost < 30) {
          if (!cheap || plan.cost < cheap.plan.cost) cheap = { id, plan };
        } else if (!tight || plan.cost > tight.plan.cost) tight = { id, plan };
      }
      const pick = cheap ?? tight;
      if (!pick) break; // nobody has a free working day left this week; validator reports it
      const cell = r.cells[pick.id][pick.plan.day];
      cell.s = 'WO';
      delete cell.covers;
      for (const [b, key] of pick.plan.backups) {
        const bc = r.cells[b][pick.plan.day];
        bc.covers = [...(bc.covers ?? []), key];
        backupUses.set(b, (backupUses.get(b) ?? 0) + 1);
      }
      const wd = weekday(pick.plan.day);
      if (wd === 0 || wd === 6) weekendOffs.set(pick.id, (weekendOffs.get(pick.id) ?? 0) + 1);
      const left = owed.get(pick.id)! - 1;
      if (left > 0) owed.set(pick.id, left);
      else owed.delete(pick.id);
    }
  }

  // 5. Fill remaining gaps (leave, comp-off, holidays) with trained backups.
  for (const d of dates) {
    for (const rule of ds.rules) {
      const key = `${rule.brandId}|${rule.processId}`;
      const need = ix.requiredFor(key, d);
      let have = coverers(ix, r, key, d).length;
      while (have < need) {
        const b = findBackup(key, d, '');
        if (!b) break;
        const bc = r.cells[b][d];
        bc.covers = [...(bc.covers ?? []), key];
        backupUses.set(b, (backupUses.get(b) ?? 0) + 1);
        have++;
      }
    }
  }
  return r;
}
