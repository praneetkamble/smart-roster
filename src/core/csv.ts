import { monthDates } from './dates';
import { Index, coverers } from './model';
import type { Dataset, Roster } from './types';

const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Employee-by-day roster followed by a brand/process coverage block. */
export function rosterToCsv(ds: Dataset, r: Roster): string {
  const ix = new Index(ds);
  const dates = monthDates(r.year, r.month);
  const rows: string[][] = [];
  rows.push(['Employee', 'Pod', 'Assignments', ...dates]);
  for (const e of ix.activeEmployees()) {
    const row = r.cells[e.id];
    if (!row) continue;
    rows.push([
      e.name,
      ix.podById.get(e.podId)?.name ?? '',
      ix.primaryKeys(e.id).map((k) => ix.bpLabel(k)).join('; '),
      ...dates.map((d) => {
        const c = row[d];
        if (!c) return '';
        return c.covers?.length ? `${c.s} +cover ${c.covers.map((k) => ix.bpLabel(k)).join('/')}` : c.s;
      }),
    ]);
  }
  rows.push([]);
  rows.push(['Coverage (have/need)', '', '', ...dates]);
  for (const rule of ds.rules) {
    const key = `${rule.brandId}|${rule.processId}`;
    rows.push([
      ix.bpLabel(key),
      ix.podById.get(ix.brandById.get(rule.brandId)?.podId ?? '')?.name ?? '',
      '',
      ...dates.map((d) => {
        const need = ix.requiredFor(key, d);
        return need ? `${coverers(ix, r, key, d).length}/${need}` : 'closed';
      }),
    ]);
  }
  return rows.map((r) => r.map((v) => esc(String(v))).join(',')).join('\n');
}
