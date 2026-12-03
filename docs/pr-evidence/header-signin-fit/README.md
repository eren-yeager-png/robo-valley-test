# Header Sign In: phone fit and transparent style

Screenshots of the website's home page, signed out, in a headless Edge with phone emulation at 320, 360 and 390 px and desktop at
768, 1280 and 1366 px. Only GET requests were sent.

- `before/`: the page as served, with the current `public/rv-header-menu.css`.
- `after/`: the same page, with this branch's `public/rv-header-menu.css` given to that one browser instead of the served copy.
- `after-fallback/`: the same page, with the header script refused and this branch's fallback script and style (plugin 1.10.3)
  added to the page in that one browser. The plugin's own "Sign In" then takes the menu's place.

`header-<width>.png` shows the top of the page, and `phone-screen-<width>.png` the whole first screen (with the cookie notice).

| Width | Before | After (menu and fallback alike) |
|---|---|---|
| 320 | phone row 72 px wider than its box; page laid out 392 px wide; menu button and cookie notice partly off screen | page 320 px; logo 185 px (unchanged); Sign In = 32 px icon at 215-247; menu button 251-296; cookie notice 12-300 |
| 360 | row 32 px too wide; page 392 px; menu button and cookie notice partly off screen | page 360 px; logo 185 px; "Sign In" 70x40 at 217-287 (8 px after the logo, 4 px before the button); menu button 291-336 |
| 390 | row 2 px too wide; page 392 px | page 390 px; "Sign In" 70x40 at 247-317; menu button 321-366 |
| 768, 1280, 1366 | Sign In with a white fill | the same place and size as before (768: 568-664; 1280/1366: 102x49 next to "Contact Us"); transparent like "Contact Us", no computed-style difference |

At 420 px and below the phone Sign In takes no width in the theme's header row: its negative margins equal its width, so the theme's
own row (logo, gap, menu button) fits the screen exactly, and Sign In sits in the empty space between the logo and the menu button.
The logo, the menu button and "Contact Us" are not restyled. "after" was measured three ways with the same result: the branch's
stylesheet with plugin 1.10.2's page, the same with plugin 1.10.3's style added, and 1.10.3's fallback with the header script refused.

Green text on the light-green header (#377a00 on #eaf7eb) is 4.8:1, the same as "Contact Us". The 7 px sideways scroll at
1280 px comes from the theme's second header row (the sector bar), not from Sign In. It is the same before and after.

The sector page (Automotive & Mobility) passes at every width: one "Contribute to this sector" next to the heading (below it on
phones), no field button, and nothing at the bottom of the page.
