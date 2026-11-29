# The current Contribute form's sector list: what it says when it cannot load (rv-contribution-v2 0.1.15)

Screenshots of `/contribute-now/` on the local throw-away WordPress (`tools/contribution-e2e`), signed in as the made-up student
(role ST, under 18), at 1440, 1024 and 390 px, light theme. The app is this branch's build. Made-up data only.

| Case | How it was made (local only) | Files |
|---|---|---|
| The app's database has no sector tables (migration 012 not applied). **Before:** plugin 0.1.14, the one sentence for every failure. **After:** plugin 0.1.15 names the reason (503 `NOT_SET_UP`). | A scratch database with migrations 001-011 only | `student-contribute-now-no-sector-tables-{1440,1024,390}-{before,after}.png` |
| Too many requests from one network address (429). **After:** plugin 0.1.15 says when to reload. | 30 requests to the list within a minute from the same address, then the page | `student-contribute-now-busy-network-{1440,1024,390}-after.png` |
| The list works. **After:** plugin 0.1.15 with 24 sectors, the list open, 2 chosen, the robot question for each. | A scratch database at 029, then 030 and 031 applied with the guarded runner | `student-contribute-now-picker-24-sectors-{1440,1024,390}-after.png` |

In every case the page has no horizontal scroll. The browser console keeps the real failed request (for example `503 (Service
Unavailable) /api/contributions/sectors`); nothing is hidden.
