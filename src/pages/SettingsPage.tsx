import { initialState, useStore } from '../store';
import type { Settings } from '../core';

const FIELDS: { k: keyof Settings; label: string; help: string }[] = [
  { k: 'maxShiftHours', label: 'Longest working day (hours)', help: 'If the earliest start and latest end of someone\'s processes on a day are further apart than this, it is flagged as incompatible shifts.' },
  { k: 'maxConsecutiveDays', label: 'Max consecutive working days', help: 'Longer stretches are flagged as a warning.' },
  { k: 'maxBackupCoversPerDay', label: 'Max extra processes a backup can absorb per day', help: 'Limits how many brand-processes one person covers on top of their own work.' },
];

export function SettingsPage() {
  const { state, updateDs, dispatch } = useStore();
  return (
    <div className="page">
      <div className="page-h"><h2>Settings</h2></div>
      <div className="two-col">
        <section className="card">
          <h3>Scheduling limits</h3>
          <div className="form">
            {FIELDS.map((f) => (
              <label key={f.k}>
                {f.label}
                <input type="number" min={0} value={state.ds.settings[f.k]} onChange={(e) => updateDs((d) => ({ ...d, settings: { ...d.settings, [f.k]: Number(e.target.value) } }), `Setting changed: ${f.label} → ${e.target.value}`)} />
                <span className="muted small">{f.help}</span>
              </label>
            ))}
          </div>
        </section>
        <section className="card">
          <h3>Data</h3>
          <p className="muted small">Everything is stored in this browser (localStorage). Nothing is sent to a server.</p>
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
            <button className="btn bad" data-testid="reset" onClick={() => { if (confirm('Replace everything with the sample data?')) dispatch({ type: 'replace', state: initialState() }); }}>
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
