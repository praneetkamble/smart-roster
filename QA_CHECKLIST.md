# QA checklist

Every line below is exercised by an automated test. `e2e/` tests run in a real Chrome at
**1440 px (desktop)** and **390 px (mobile)**, and every e2e test fails if the page logs a
console error or throws. Run them with `npm run test:e2e` (unit tests: `npm test`).

| Area | What is checked | Test |
|---|---|---|
| **Views** | Company view: health row for all 31 days, red on gap days, 4 pod groups, 32 people | `views.spec` company view |
| | Pod view for each of the 4 pods | `views.spec` pod view |
| | Brand view for each of the 24 brands; 365-day gap shows `0/1` red; per-date override (`/2` on 31 Dec); closed days show `–` | `views.spec` brand view |
| | Process view for each of the 6 processes | `views.spec` process view |
| | Employee view for each of the 32 people; leave days shown | `views.spec` employee view |
| | Day panel from a date header, a health cell and a coverage cell; close button | `views.spec`, `edge.spec` |
| **Generate** | Generate a new month; regenerate keeps hand-set days; regenerating twice gives the same roster | `edits.spec`, `edge.spec` |
| **Manual edits** | Set weekly off (locked marker), hand back to generator | `edits.spec` |
| | Holiday-off only offered on a public holiday | `edits.spec` |
| | Leave/comp-off set on the grid creates a record; changing it back asks first (cancel and accept paths) | `edits.spec` |
| | Cancelling one day of a 3-day leave splits the record and survives regenerate + reload | `edits.spec` |
| | Add and remove a cover | `edits.spec` |
| | Editing from the employee calendar | `edits.spec` |
| **Employees** | Blank name refused; duplicate (case/space-insensitive) refused; add; rename; deactivate; remove an assigned person (gaps appear, no crash) | `data.spec` |
| | Remove the person whose day is open in the editor | `edge.spec` |
| | A deactivated backup no longer counts as cover | `edge.spec` + unit |
| **Pods** | Add, duplicate refused, rename, change lead, remove empty pod | `data.spec` |
| **Brands & rules** | Add, duplicate refused, rename, Escape reverts, blank refused | `data.spec`, `edge.spec` |
| | Brand with a rule but nobody assigned → "No one assigned" + red coverage | `data.spec` |
| | Minimum 0 → nothing required; negative clamps to 0 | `data.spec` |
| | End before start → "Invalid rule" issue | `data.spec` + unit |
| | Date override added | `data.spec` |
| | Assignment added; duplicate refused | `data.spec` |
| | Remove rule, remove brand (also while it is open in the brand view) | `data.spec`, `edge.spec` |
| | Two edits in the same tick (blur-commit + click) both saved | `edge.spec` |
| **Processes** | Bad code refused, duplicate refused, add, remove unused | `data.spec` |
| **Leave / comp-off / holidays** | Missing dates, end before start, overlapping leave, duplicate comp-off, duplicate holiday all refused; valid entries applied after regenerate | `data.spec` |
| | Removing a holiday flags stale PH days until regenerated | `edge.spec` |
| **Settings** | Max shift hours clamps to ≥ 1; raising it clears the shift clash; reset restores the sample | `data.spec` |
| **Conflicts** | Issue list: severity tabs, search, "Show more" paging | `edge.spec` |
| | Applying suggested fixes one by one removes the Lumen gaps | `workflow.spec` |
| | "Apply safe fixes" logs what it did and never adds errors | `workflow.spec` + unit |
| **Publish** | Blocked while must-fix issues exist; enabled at 0; Published survives reload; any hand edit returns to Draft | `workflow.spec` |
| **Change scenarios** | Single-resource owner sick → backup takes both processes | `workflow.spec` |
| | One of three people out → cover found, no gap left | `workflow.spec` |
| | Change form: person already on leave, dates outside the month | `workflow.spec` |
| **CSV** | Download name, BOM, header has every date, one row per person | `workflow.spec` |
| **Months** | Dec 2026 → Jan 2027 (year boundary, 1 Jan and 26 Jan holidays), Feb 2027 (28 days), Feb 2028 (29 days), Nov 2026 (30 days), back to December with edits intact | `workflow.spec`, `edits.spec` |
| | 36 consecutive months generate with no weekly-off or leave errors | unit `robustness.test` |
| **Persistence** | Edits, month and publish state survive reload; corrupt saved data falls back to the sample | `workflow.spec`, `edits.spec` |
| **Layout** | No page or roster view scrolls sideways at 390 px or 1440 px | `layout.spec` |
