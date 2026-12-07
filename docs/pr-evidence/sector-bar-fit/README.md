# Sector bar no longer makes the page scroll sideways (#118)

Must-use plugin `wp-content-mu-plugins/rv-contribute-button.php` 1.2.0 → 1.3.0. Only change: one `<style id="rv-sector-bar-fit-css">` block with two rules, both limited to the header that holds the bar (`:has(.rv-sector-bar)`).

1. `min-width:0` on the four Astra wrappers around the bar, so the bar can be narrower than its links on one line and scroll inside itself.
2. The desktop header row that holds the bar keeps its left edge on the site's 1080px frame (`max(20px, (100% - 1080px) / 2)`, the same value the frame rule gives) but may reach the window's right edge. The frame rule is `!important`, so this one is too. The logo/menu row does not match it.

**Why:** Astra's header row is a grid with auto columns, and the four wrappers have `min-width:auto`, so the row could never be narrower than the whole bar on one line (about 1167–1180px). The bar has always run about 100px past the 1080px frame; on windows narrower than about 1300px that overhang became page scroll.

## How this was measured

Live site, signed out, GET requests only, our own headless Edge. The two rules were injected into that browser only; nothing changed on the site. 11 widths per page. "Page scroll" = `scrollWidth - clientWidth` of the page.

## Sideways page scroll

| Page | 1920px | 1536px | 1440px | 1366px | 1280px | 1024px | 922px | 921px | 768px | 390px | 360px |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Home, today | 0px | 0px | 0px | 0px | 14px | 198px | 0px | 0px | 0px | 0px | 0px |
| Home, with 1.3.0 | 0px | 0px | 0px | 0px | 0px | 0px | 0px | 0px | 0px | 0px | 0px |
| Sector page (Automotive & Mobility), today | 0px | 0px | 0px | 0px | 27px | 211px | 0px | 0px | 0px | 0px | 0px |
| Sector page (Automotive & Mobility), with 1.3.0 | 0px | 0px | 0px | 0px | 0px | 0px | 0px | 0px | 0px | 0px | 0px |
| Contact Us (no button), today | 0px | 0px | 0px | 0px | 0px | 20px | 0px | 0px | 0px | 0px | 0px |
| Contact Us (no button), with 1.3.0 | 0px | 0px | 0px | 0px | 0px | 0px | 0px | 0px | 0px | 0px | 0px |


At 922px and below the phone header shows its own copy of the bar. 1.3.0 does not change it: same position and width, same button, 0 page scroll before and after (measured by the reviewer). The per-width table below covers the desktop header's bar only, which is hidden at those widths.

## The bar itself

At 1366px and wider the bar, the Contribution button, the logo and the header height are identical to today (same pixel positions), so "+ Suggest a field" is where it is today, left of the button. At 1280px the bar stops 20px before the window's right edge (the header row's column gap) and scrolls inside itself. At 1024px it does the same, so "Healthcare" and "+ Suggest a field" are reached by scrolling the bar, as on phones.

| Page | Width | Bar (today) | Bar (1.3.0) | Scrolls inside itself (1.3.0) | Bar, button, logo, header height |
|---|---|---|---|---|---|
| home | 1920px | 412.5–1579.1 (1166.6px) | 412.5–1579.1 (1166.6px) | no (fits) | bar and button identical; logo same; header same (146px) |
| home | 1536px | 220.5–1387.1 (1166.6px) | 220.5–1387.1 (1166.6px) | no (fits) | bar and button identical; logo same; header same (146px) |
| home | 1440px | 172.5–1339.1 (1166.6px) | 172.5–1339.1 (1166.6px) | no (fits) | bar and button identical; logo same; header same (146px) |
| home | 1366px | 135.5–1302.1 (1166.6px) | 135.5–1302.1 (1166.6px) | no (fits) | bar and button identical; logo same; header same (146px) |
| home | 1280px | 92.5–1259.1 (1166.6px) | 92.5–1245 (1152.5px) | yes | bar stops at the window edge; logo same; header same (146px) |
| home | 1024px | 20–1186.6 (1166.6px) | 20–989 (969px) | yes | bar stops at the window edge; logo same; header same (146px) |
| automotive | 1920px | 412.5–1592.3 (1179.8px) | 412.5–1592.3 (1179.8px) | no (fits) | bar and button identical; logo same; header same (146px) |
| automotive | 1536px | 220.5–1400.3 (1179.8px) | 220.5–1400.3 (1179.8px) | no (fits) | bar and button identical; logo same; header same (146px) |
| automotive | 1440px | 172.5–1352.3 (1179.8px) | 172.5–1352.3 (1179.8px) | no (fits) | bar and button identical; logo same; header same (146px) |
| automotive | 1366px | 135.5–1315.3 (1179.8px) | 135.5–1315.3 (1179.8px) | no (fits) | bar and button identical; logo same; header same (146px) |
| automotive | 1280px | 92.5–1272.3 (1179.8px) | 92.5–1245 (1152.5px) | yes | bar stops at the window edge; logo same; header same (146px) |
| automotive | 1024px | 20–1199.8 (1179.8px) | 20–989 (969px) | yes | bar stops at the window edge; logo same; header same (146px) |
| contact | 1920px | 412.5–1401.1 (988.6px) | 412.5–1401.1 (988.6px) | no (fits) | bar and button identical; logo same; header same (146px) |
| contact | 1536px | 220.5–1209.1 (988.6px) | 220.5–1209.1 (988.6px) | no (fits) | bar and button identical; logo same; header same (146px) |
| contact | 1440px | 172.5–1161.1 (988.6px) | 172.5–1161.1 (988.6px) | no (fits) | bar and button identical; logo same; header same (146px) |
| contact | 1366px | 135.5–1124.1 (988.6px) | 135.5–1124.1 (988.6px) | no (fits) | bar and button identical; logo same; header same (146px) |
| contact | 1280px | 92.5–1081.1 (988.6px) | 92.5–1081.1 (988.6px) | no (fits) | bar and button identical; logo same; header same (146px) |
| contact | 1024px | 20–1008.6 (988.6px) | 20–989 (969px) | yes | bar stops at the window edge; logo same; header same (146px) |

## Crops (top 260px of the page)

`before/` = live today, `after/` = live with the 1.3.0 rules injected, for home, a sector page and Contact Us at 1024, 1280 and 1366px.
