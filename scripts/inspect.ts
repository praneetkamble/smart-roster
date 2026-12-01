import { generateRoster, validate, sampleDataset, Index, autoResolve, errorCount } from '../src/core';
const ds = sampleDataset();
const [y, m] = (process.argv[2] ?? '2026-12').split('-').map(Number);
const t = Date.now();
const r = generateRoster(ds, y, m);
const iss = validate(ds, r, { suggestions: true });
console.log('gen+validate ms', Date.now() - t);
const by: Record<string, number> = {};
for (const i of iss) by[`${i.severity} ${i.type}`] = (by[`${i.severity} ${i.type}`] ?? 0) + 1;
console.log(by);
for (const i of iss.filter((i) => i.severity !== 'INFO')) {
  console.log('-', i.severity, i.title, '|', i.explanation);
  for (const s of i.suggestions ?? []) console.log('    >', s.label, s.safe ? 'safe' : '', s.errorDelta);
}
const ix = new Index(ds);
for (const e of ix.activeEmployees()) console.log(e.name.padEnd(18), Object.values(r.cells[e.id]).map((c) => (c.s === 'W' ? (c.covers?.length ? '+' : '.') : c.s[0])).join(''));
const ar = autoResolve(ds, r);
console.log('autoresolve applied', ar.applied, 'errors after', errorCount(validate(ds, ar.roster)));
