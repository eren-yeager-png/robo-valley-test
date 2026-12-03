# Header Sign In: phone fit and transparent style

Screenshots of the website's home page, signed out, in a headless Edge with phone emulation at 320, 360 and 390 px and desktop at
768, 1280 and 1366 px. Only GET requests were sent.

- `before/`: the page as served, with the current `public/rv-header-menu.css`.
- `after/`: the same page, with this branch's `public/rv-header-menu.css` given to that one browser instead of the served copy.
- `after-fallback/`: the same page, with the header script refused and this branch's fallback script and style (plugin 1.10.3)
  added to the page in that one browser. The plugin's own "Sign In" then takes the menu's place.

`header-<width>.png` shows the top of the page, and `phone-screen-<width>.png` the whole first screen (with the cookie notice).

| Width | Before | After (menu and fallback) |
|---|---|---|
| 320 | phone row 72 px wider than its box; page laid out 392 px wide; menu button and cookie notice partly off screen | page 320 px; menu button at 251-296; cookie notice 12-300; logo 115 px wide |
| 360 | row 32 px too wide; page 392 px; menu button and cookie notice partly off screen | page 360 px; menu button at 291-336; cookie notice 16-340; logo 155 px |
| 390 | row 2 px too wide; page 392 px | page 390 px; menu button at 321-366; logo at its full 185 px |
| 768, 1280, 1366 | Sign In with a white fill | Sign In transparent like "Contact Us"; same size, border, corners, font and colour (no computed-style difference) |

Green text on the light-green header (#377a00 on #eaf7eb) is 4.8:1, the same as "Contact Us". The 7 px sideways scroll at
1280 px comes from the theme's second header row (the sector bar), not from Sign In. It is the same before and after.

The sector page (Automotive & Mobility) passes at every width: one "Contribute to this sector" next to the heading (below it on
phones), no field button, and nothing at the bottom of the page.
