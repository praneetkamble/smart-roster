import { generateRoster, validate, sampleDataset } from '../src/core';
import type { Dataset } from '../src/core';
const base = sampleDataset();
const dbl = (ds: Dataset): Dataset => {
  const s = (x: string) => x + '-2';
  return {
    ...ds,
    pods: [...ds.pods, ...ds.pods.map((p) => ({ ...p, id: s(p.id), name: p.name + ' II', leadId: p.leadId && s(p.leadId) }))],
    employees: [...ds.employees, ...ds.employees.map((e) => ({ ...e, id: s(e.id), podId: s(e.podId) }))],
    brands: [...ds.brands, ...ds.brands.map((b) => ({ ...b, id: s(b.id), podId: s(b.podId) }))],
    rules: [...ds.rules, ...ds.rules.map((r) => ({ ...r, id: s(r.id), brandId: s(r.brandId) }))],
    assignments: [...ds.assignments, ...ds.assignments.map((a) => ({ ...a, id: s(a.id), employeeId: s(a.employeeId), brandId: s(a.brandId) }))],
  };
};
for (const [name, ds] of [['32 people', base], ['64 people', dbl(base)]] as const) {
  for (let i = 0; i < 2; i++) {
    let t = performance.now(); const r = generateRoster(ds, 2026, 12); const g = performance.now() - t;
    t = performance.now(); validate(ds, r); const v = performance.now() - t;
    t = performance.now(); validate(ds, r, { suggestions: true }); const vs = performance.now() - t;
    console.log(name, 'generate', g.toFixed(0), 'validate', v.toFixed(0), 'validate+suggestions', vs.toFixed(0));
  }
}
