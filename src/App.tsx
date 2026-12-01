import { useEffect, useState } from 'react';
import { StoreProvider, useStore } from './store';
import { RosterPage } from './pages/RosterPage';
import { IssuesPage } from './pages/IssuesPage';
import { ChangePage } from './pages/ChangePage';
import { TeamPage } from './pages/TeamPage';
import { BrandsPage } from './pages/BrandsPage';
import { LeavePage } from './pages/LeavePage';
import { SettingsPage } from './pages/SettingsPage';
import { errorCount } from './core';

const PAGES = [
  { id: 'roster', label: 'Roster', el: RosterPage },
  { id: 'issues', label: 'Issues', el: IssuesPage },
  { id: 'change', label: 'Handle a change', el: ChangePage },
  { id: 'team', label: 'Team & pods', el: TeamPage },
  { id: 'brands', label: 'Brands & rules', el: BrandsPage },
  { id: 'leave', label: 'Leave & holidays', el: LeavePage },
  { id: 'settings', label: 'Settings', el: SettingsPage },
] as const;

const current = () => window.location.hash.replace('#/', '') || 'roster';

function Shell() {
  const [page, setPage] = useState(current());
  const { issues, state, roster } = useStore();
  useEffect(() => {
    const on = () => setPage(current());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const P = PAGES.find((p) => p.id === page) ?? PAGES[0];
  const errs = errorCount(issues);
  return (
    <div className="app">
      <aside className="side">
        <div className="brandmark">
          <div className="logo">SR</div>
          <div>
            <div className="app-name">Smart Roster</div>
            <div className="muted small">Operations planning</div>
          </div>
        </div>
        <nav>
          {PAGES.map((p) => (
            <a key={p.id} href={`#/${p.id}`} className={P.id === p.id ? 'on' : ''} data-testid={`nav-${p.id}`}>
              {p.label}
              {p.id === 'issues' && roster && <span className={`badge ${errs ? 'bad' : 'good'}`}>{errs}</span>}
            </a>
          ))}
        </nav>
        <div className="side-foot muted small">
          {state.ds.employees.filter((e) => e.active).length} people · {state.ds.brands.length} brands · {state.ds.pods.length} pods
          <br />
          Data is saved in this browser.
        </div>
      </aside>
      <main className="main">
        <P.el />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
