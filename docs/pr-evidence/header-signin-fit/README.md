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
1280 px comes from the theme's second header row (the sector bar), not from Sign In. It is the same before and after
(tracked separately in #118).

The sector page (Automotive & Mobility) passes at every width: one "Contribute to this sector" next to the heading (below it on
phones), no field button, and nothing at the bottom of the page.

## Tap area (Gate 1)

On phones the Sign In was smaller than a 44x44px touch target: 70x40 ("Sign In", 360-420px) and 32x32 (the icon, below 360px).
With the header script refused, the plugin's own Sign In was smaller still, because the theme's menu-button box (its 10px left
padding) lay over its right 6px: 64x40 and 26x32. An invisible `::after` on the link (no colour, border or content; the
screenshots are pixel-identical) now makes the tap area larger. Sign In is drawn above the theme's box, so the whole link counts.

Measured in headless Edge with phone emulation: what a tap at each pixel lands on (`elementFromPoint`), then real touch and mouse
taps at the edges, with the header menu, with plugin 1.10.3's style, and with its fallback (header script refused):

| Width | Sign In tap area | Logo ends | Menu button starts | Overlap |
|---|---|---|---|---|
| 360-420 | 76x48 (e.g. 360: x 215-291, y 16-64) | 209 | where the tap area ends (360: 291) | none |
| 323-359 | 44x48 (e.g. 323: x 210-254) | 209 | where the tap area ends (323: 254) | none |
| 320-322 | 44x48 (320: x 207-251, 321: x 208-252, 322: x 209-253) | 209 | where the tap area ends (320: 251) | logo: last 2px at 320, last 1px at 321, touching at 322; menu button: none |
| 421 and up | unchanged (421-544: 92x42, 768: 96x44, desktop 102x49 like "Contact Us") | - | - | none |

At every width and in all three cases: a tap on the menu button's first pixel opened the menu and a tap on Sign In's last pixel
went to Sign In. From 323px up a tap on the logo's last pixel went to the logo.

At 320-322px there are only 42-44px between the logo and the menu button. The owner asked for at least 44x44 there (12-2026),
without covering the menu button or changing the look, so the icon keeps its 44x48 tap area and reaches over the logo instead:
its last 2px at 320px and its last 1px at 321px go to Sign In; at 322px it touches the logo (a touch on the logo's last pixel goes to the
logo; a mouse click on its right 3/4 goes to Sign In). Making it 42x48 and touching the logo at 320px was measured too: the same
mouse click on the logo's last pixel went to Sign In, so it gave no cleaner edge than 44x48. Nothing moved: the logo, the menu button, Sign In and the
cookie notice have the same positions as before.
