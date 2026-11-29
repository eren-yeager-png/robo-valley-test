# "Contribute to This Sector": the button on every sector page, and a link to a sector that is not open

Screenshots of the local throw-away WordPress and app (`tools/contribution-e2e`, made-up data), light theme, at 1440, 1024 and 390 px.
`before` = robovalley-contribution 1.6.0 and rv-contribution-v2 0.1.15 (#92); `after` = this PR (1.6.1 and 0.1.16).

| What | Files |
|---|---|
| A sector page with "+ Contribute to this sector" right of the heading, on its row (full width below it on a phone). The button is the same before and after: it exists since robovalley-contribution 1.5.0. At 1440 px the keyboard focus ring is visible (the check had just tabbed to it). | `sector-page-agriculture-dairy-{1440,1024,390}-{before,after}.png`, `sector-page-education-{1440,1024,390}-after.png` |
| A sector page whose title is switched off: the button at the top right of the content | `sector-page-title-switched-off-{1440,1024,390}-after.png` |
| A sector created during the check (Admin > Sectors, and a new WordPress page under Robots by Sector) with a long name: the button with no overlap | `sector-page-new-sector-long-name-{1440,1024,390}-after.png` |
| The app's Member portal sector page: the same button | `app-sector-page-agriculture-dairy-{1440,390}-after.png` |
| The current form opened with `?sector=` of a sector that is not open: before, an unexplained empty list; after, one line says so | `current-form-unknown-sector-{1440,1024,390}-{before,after}.png`, `current-form-archived-sector-1440-after.png` |
| Share Your Idea opened the same way: before, a silent "Not sure"; after, a note under the Sector question | `share-your-idea-unknown-sector-{1440,1024,390}-{before,after}.png` |

No page scrolls sideways at any width.
