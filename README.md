# Smart Roster

A browser-based roster planner for a customer-experience operations team that runs processes (CS, ACC, NDR, Retention, Returns, Reviews) for many D2C brands. It generates a monthly roster, checks it against every rule, explains each conflict, and handles changes after the roster is out.

- **Live app:** https://smart-roster-tau.vercel.app
- **Demo video:** see the submission email (3–5 min walkthrough)
- **Approach note:** [APPROACH.md](APPROACH.md)

The app opens with sample data and a generated December 2026 roster. Everything is saved in your browser (localStorage). **Settings → Reset sample data** puts it back to the start.

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # scheduler unit tests (vitest, 74 tests)
npm run test:e2e   # browser tests (Playwright, 36 tests × desktop 1440 px + mobile 390 px)
npm run build      # production build in dist/
```

Node 20+ is enough. There is no backend, database or API key, so there is no `.env.example`.

## What it does

| Area | Where |
| --- | --- |
| Employees, pods, pod leads, preferred weekly offs | Team & pods |
| Brands, processes, operating calendars, minimum staff (default, per weekday, per date), working hours, primary/backup assignments | Brands & rules |
| Leave, comp-offs, public holidays | Leave & holidays |
| Generate / regenerate a month, company, pod, brand, process and employee views, day view, manual edits | Roster |
| Conflict list with explanations and simulated fixes | Issues |
| Mark someone unavailable after publishing, see impact, apply safe fixes | Handle a change |
| Limits (max shift span, max consecutive days, backup capacity), data reset/download | Settings |

All edits go through the UI. Adding a brand, process, pod, person, rule or assignment needs no code change.

## Sample data (fictional)

- 32 employees in 4 pods, each with a pod lead.
- 24 brands. 19 (79%) are run by one person who handles all of that brand's processes. 5 have two or three people:
  - Monsoon Threads: three people on separate processes (CS, ACC, NDR) with one shared CS queue.
  - Brewhaus Coffee: two people on separate processes, each the other's backup.
  - SoleCraft: two people sharing both processes.
  - Glow Theory and Greenbowl Snacks: two people sharing a 365-day CS queue plus a third on other processes. Glow Theory needs two on CS on Mondays.
- Calendars include 365-day processes, daily-except-holiday, Mon–Sat, and Mon–Fri.
- Some problems are left in on purpose so the checks have something to find. Lumen Eyewear runs 365 days with no trained backup. Isha's two brands have shift windows 14 hours apart. Harsh is allocated 120%.
- Planned leave and comp-offs are set in December 2026 and January 2027.

## Assumptions

1. **Weekly off.** Everyone gets one weekly off per Monday–Sunday week by default. This can be changed per person. A week belongs to the month that contains its Sunday, so a week that crosses a month boundary is planned in the later month.
2. **Public holidays** are the assumed calendar for a Mumbai office: Christmas (25 Dec 2026), New Year's Day (1 Jan 2027, a company holiday, which is an assumption), Republic Day (26 Jan 2027), Chhatrapati Shivaji Maharaj Jayanti (19 Feb 2027), Maharashtra Day (1 May), Independence Day (15 Aug) and Gandhi Jayanti (2 Oct). They are editable and should be checked against the official notification.
3. A holiday does not replace the weekly off. On a holiday, only the minimum number of people needed by processes that run that day are called in. Each of them is flagged as having earned a comp-off.
4. A person working on a day covers all of their primary brand-processes that are open that day. They count as one head for each of those processes. Allocation % is only used to spot over-commitment.
5. **Hard constraints:** approved leave, approved comp-offs, the weekly off, the minimum staff on operating days, and the maximum span of a working day (10 h by default).
   **Soft constraints:** preferred weekly-off days, spreading teammates' offs apart, rotating weekend offs, and the maximum consecutive working days (6).
6. A trained backup can take on at most 2 extra processes a day (configurable). Only trained backups are used automatically. An untrained person or the pod lead is only suggested.
7. Shifts are modelled as working hours per brand-process. A person's day must fit between the earliest start and the latest end of everything they cover that day.

## Project layout

```
src/core/            pure TypeScript scheduler (no React)
  types.ts           data model
  model.ts           calendars, required staff, lookups, coverage counting
  generate.ts        monthly roster generation
  validate.ts        all checks + suggested fixes (simulated)
  actions.ts         applying fixes / manual edits
  changes.ts         mark unavailable, impact diff, auto-resolve
  seed.ts            sample data
  __tests__/         vitest unit tests
src/pages, src/components   React UI
e2e/                 Playwright tests (fail on any console error)
QA_CHECKLIST.md      every feature and the test that covers it
```

## Tell us how you think

**1. How did you model employees, brands, processes, pods, and their relationships?**

I kept the people side and the client side separate. A pod has a lead, and an employee belongs to one pod. Brands and processes are their own lists. The link between them is an *assignment*: employee + brand + process, marked either PRIMARY (they own it every working day) or BACKUP (trained to step in). A *coverage rule* sits on brand + process and holds the operating calendar, minimum staff (with per-weekday and per-date overrides) and working hours. That split is what lets one person own three brands, three people share one brand, or two people share one process, all without special cases. The brand's operating calendar lives on the rule, and a person's working days live on the roster. They are never mixed.

**2. How does your system generate a roster and determine whether it satisfies the required constraints?**

Generation goes in a fixed order. First it keeps any day a manager set by hand and locks approved leave and comp-offs. Then it handles holidays by calling in only the minimum needed. Then it places weekly offs, and last it fills leftover gaps with trained backups. For weekly offs, every candidate day gets a cost. A day the person's brands are closed is free. A day that needs a backup costs more, and a day that would leave a process uncovered costs the most. Preferences, spreading teammates apart and fair weekends are small tie-breakers. Free choices are placed first, then the most constrained person picks next. A separate validator checks the finished roster from scratch, so a generated roster, a hand-edited one and a partly fixed one all go through the same checks.

**3. How did you handle the difference between single-resource brands and brands with multiple employees?**

The scheduler doesn't branch on "single" or "multi". It only asks: if this person is off on this day, does every process they own still have enough people? On a multi-person brand the answer is often yes, so offs get spread across the team. For a single-resource brand that runs on Sundays, the answer is no unless a trained backup is working that day. So the off lands where a backup is free, and the backup is shown covering it. If there is no backup at all, the person still gets their weekly off and the gap is reported.

**4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?**

Every process of that brand shows as a coverage gap for that day, with the reason (for example "Priya Nair is on leave"). If one absence hits more than one brand, there's an extra warning. Each gap comes with fixes that are simulated against the whole month before they are shown, so you can see how many errors each one removes. The fixes are: a trained backup who is working that day, moving a weekly off within the same week, someone in the same pod who already does that process for another brand, or the pod lead. "Apply safe fixes" only uses trained backups and weekly-off moves. The other options need a person to approve them. The demo shows this with Priya, who runs all of Saffron Leaf.

**5. How does your system handle conflicting requirements or insufficient staffing?**

It doesn't hide them. Hard rules come first. Leave and the weekly off are never quietly cancelled to make the numbers work. If coverage still can't be met, the gap stays in the roster and is listed as a must-fix issue that blocks publishing. Soft rules lose to coverage. When a preferred weekly off isn't given, there's an info note saying which process needed that day. Rule problems that no roster can fix, like two shifts 14 hours apart or someone allocated 120%, are flagged with a pointer to the rule that needs changing.

**6. Which parts of the process did you automate, and which did you leave under human control? Why?**

I automated the mechanical parts: building the month, placing weekly offs, using trained backups, checking every rule after every change, and simulating each suggested fix. I left judgement calls to the manager. That covers using someone who isn't trained on a brand, pulling in the pod lead, overriding a person's day, cancelling leave, and publishing. Those decisions affect people and clients in ways the data doesn't capture, so the tool lays out the options and their impact and a person decides. Manual edits are locked, so regenerating never undoes them.

**7. If the company doubled its team and brand count, what would you change about your solution?**

I tested this by doubling the sample data to 64 people and 48 brands. Checking a roster still takes about 40 ms (about 85 ms with every suggested fix simulated). Generating a month goes from about 0.4 s to 2–2.7 s, because the weekly-off step re-scores everyone after each placement. So I'd cache those scores and only re-score people who share a brand or backup with the person just placed. The bigger change is storage and sharing. I'd move data to a real database with logins, roles (ops manager, pod lead) and an approval step, so several people can work on the same roster. I'd also make validation incremental, re-checking only the days and processes a change touches. If the rules grew more complex (skills, multiple shifts per day, fairness across months), I'd replace the greedy weekly-off step with a constraint solver such as OR-Tools CP-SAT and keep the same validator in front of it.

**8. If you had one additional week to work on this, what would you improve first?**

Continuity across months. Right now a month doesn't read the previous month's roster, so a long run of working days across a month boundary or uneven weekend offs over a quarter aren't caught. After that, I'd add a proper comp-off balance (earned vs taken) and a side-by-side comparison of two generated plans. I'd also add a short shift-handover view for pod leads.

## Tools

I used AI coding assistants while building this, which the brief allows. The scheduling rules, assumptions and tests are written out here so they can be checked.
