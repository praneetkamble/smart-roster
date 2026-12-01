import { initialState, useStore } from '../store';
import { IntInput } from '../components/ui';
import type { Settings } from '../core';

const FIELDS: { k: keyof Settings; label: string; help: string; min: number; max: number }[] = [
  { k: 'maxShiftHours', label: 'Longest working day (hours)', help: 'If the earliest start and latest end of someone\'s processes on a day are further apart than this, it is flagged as incompatible shifts.', min: 1, max: 24 },
  { k: 'maxConsecutiveDays', label: 'Max consecutive working days', help: 'Longer stretches are flagged as a warning.', min: 1, max: 31 },
  { k: 'maxBackupCoversPerDay', label: 'Max extra processes a backup can absorb per day', help: 'Limits how many brand-processes one person covers on top of their own work.', min: 0, max: 5 },
];

export function SettingsPage() {
  const { state, updateDs, dispatch } = useStore();
  return (
    <div className="page">
      <div className="page-h"><div><div className="eyebrow">Configuration</div><h2>Settings</h2></div></div>
      <div className="two-col">
        <section className="card">
          <div className="section-h">Scheduling limits</div>
          <div className="form">
            {FIELDS.map((f) => (
              <label key={f.k}>
                {f.label}
                <IntInput className="num-in" min={f.min} max={f.max} value={state.ds.settings[f.k]} data-testid={`set-${f.k}`} onCommit={(v) => updateDs((d) => ({ ...d, settings: { ...d.settings, [f.k]: v ?? f.min } }), `Setting changed: ${f.label} → ${v}`)} />
                <span className="meta">{f.help}</span>
              </label>
            ))}
          </div>
        </section>
        <section className="card">
          <div className="section-h">Data</div>
          <p className="meta">Everything is stored in this browser (localStorage). Nothing is sent to a server.</p>
          <div className="row">
            <button
              className="btn"
              onClick={() => {
                const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'smart-roster-data.json';
                a.click();
              }}
            >
              Download data (JSON)
            </button>
            <button className="btn bad" data-testid="reset" onClick={() => { if (window.confirm('Replace everything with the sample data? Your changes in this browser will be lost.')) { dispatch({ type: 'replace', state: initialState() }); window.location.hash = '#/roster'; } }}>
              Reset sample data
            </button>
          </div>
          <h4>Assumptions used</h4>
          <ul className="assumptions">
            <li>One weekly off per Mon–Sun week by default (configurable per person). A week belongs to the month that contains its Sunday.</li>
            <li>A public holiday does not replace the weekly off. People are called in on a holiday only if a process that runs that day needs them; that earns a comp-off.</li>
            <li>A working employee covers all of their primary brand-processes that are open that day. Allocation % is used to spot over-commitment, not to split headcount.</li>
            <li>Approved leave and comp-offs are hard constraints. Preferred weekly-off days are soft and lose to coverage.</li>
            <li>Only trained backups are used automatically. Using someone untrained, or the pod lead, is offered as a suggestion for a person to approve.</li>
            <li>Holiday dates are an assumed Mumbai office calendar and can be edited.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
