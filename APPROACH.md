# Approach note

**Problem framing.** The roster has to answer one question for every operating day: does each brand + process have at least its minimum number of people, without breaking anyone's leave or weekly off? I separated the *brand's operating calendar* (coverage rules on brand + process) from the *person's working days* (the roster). Assignments link the two, as PRIMARY owner or trained BACKUP.

**Architecture.** It's a static React + TypeScript app (Vite) deployed on Vercel. All scheduling logic is a pure TypeScript module (`src/core`) with no UI code, covered by vitest unit tests. Data persists in localStorage with a reset to the sample data. There's no backend, which keeps it easy to test from a link.

**Generation (deterministic, greedy with costs).**
1. Keep manager-locked days, then lock approved leave and comp-offs.
2. Public holidays: everyone off, except the minimum needed by processes that run that day. Those people earn a comp-off.
3. Weekly offs: each person gets one per Mon–Sun week, placed on the cheapest day. A day their brands are closed is free. A day needing a trained backup costs 60, and a day leaving a gap costs 1000. Preferences, spreading teammates apart and fair weekends are small tie-breakers, so coverage always beats preference. Free choices go first, then the most constrained person.
4. Leftover gaps are filled with trained backups, within each backup's capacity and a maximum day span.

**Validation is separate from generation.** One validator checks any roster (generated, hand-edited or repaired). It looks for coverage gaps and short staffing, processes with nobody assigned, one absence hitting several brands, incompatible shift spans, over-allocation, missing weekly offs, people rostered on leave or comp-off, invalid covers, long working stretches, unmet preferences and holidays worked. Errors block publishing. Warnings and info are shown for a person to decide.

**Changes.** Marking someone unavailable changes only their affected days. The app then shows the impact per process and day, and offers fixes that are simulated against the whole month. "Apply safe fixes" uses only trained backups and weekly-off swaps. Untrained cover or the pod lead stays a human decision.

**Key trade-offs.** I chose a greedy cost model over a solver because it is fast, deterministic and easy to explain for every decision. The validator is what guarantees correctness. A solver can replace the generator later without changing anything else. Months are planned independently for now, and cross-month continuity is the first thing I'd add.
