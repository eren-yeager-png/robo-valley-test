# Admin › Users & Roles: the Moderator cell (evidence)

`users-roles-<width>.png` at 1920, 1440, 1280, 1024, 834, 768, 430, 390, 375 and 320 px (the owner's ten widths), plus 1366 px. Full
page, light colour scheme, with scroll bars shown: a 1280 px Windows screen keeps 15 px for the page's scroll bar, so the table
must fit 927 px there, not 942 px.

## How they were made

These are this branch's own build: the real admin layout and Users & Roles page, rendered on the server with made-up accounts. The
data functions are mocked, so no database is involved. The page uses the build's own stylesheets and fonts. It was shown in our own
headless Edge, served on 127.0.0.1, and every request to any other address was refused. The people match the owner's spec image:
- a very long name ("Venkata Satya Sai Lakshmi Narasimha Bhaskara Rama Krishna Prasad Reddy") with a very long email
  (`a.very.long.email.address.for.the.text.wrapping.check@robovalley_school_domain.example.org`);
- Sita Devi;
- Ravi Kumar, a moderator ("Yes" + "Remove moderator", with his sectors);
- the two longest roles ("Management / education official", "3D printing / fabrication service");
- the administrator's own row (the button disabled, the note under it).

## Measurements (7 rows at every width)

| Width | Layout | Pill + button on one line (gap) | Button font · padding | Table vs card / card details | Moderator column | Page scrolls sideways | Email breaks not after `@ . - _ +` | Copied email = stored email | Clipped |
|---|---|---|---|---|---|---|---|---|---|
| 1920 px | table | yes, all 7 (8px) | 15.2px · 10px 20px | fits: 1118 in 1118 | 242px | no | 0 | yes | 0 |
| 1440 px | table | yes, all 7 (8px) | 15.2px · 10px 20px | fits: 1087 in 1087 | 242px | no | 0 | yes | 0 |
| 1366 px | table | yes, all 7 (8px) | 15.2px · 10px 20px | fits: 1013 in 1013 | 242px | no | 0 | yes | 0 |
| **1280 px** | table | yes, all 7 (8px) | 15.2px · 10px 20px | **fits: 927 in 927** | 242px | no | 0 | yes | 0 |
| 1024 px | table | yes, all 7 (8px) | 12px · 6px 12px | scrolls inside the card: 1026 in 671 | 230px | no | 0 | yes | 0 |
| 834 px | table | yes, all 7 (8px) | 12px · 6px 12px | scrolls inside the card: 1117 in 750 | 230px | no | 0 | yes | 0 |
| 768 px | table | yes, all 7 (8px) | 12px · 6px 12px | scrolls inside the card: 1117 in 690 | 230px | no | 0 | yes | 0 |
| 430 px | cards | yes, all 7 (8px) | 12px · 6px 12px | label "Moderator" · View as 366 of 366 px | – | no | 0 | yes | 0 |
| 390 px | cards | yes, all 7 (8px) | 12px · 6px 12px | label "Moderator" · View as 328 of 328 px | – | no | 0 | yes | 0 |
| 375 px | cards | yes, all 7 (8px) | 12px · 6px 12px | label "Moderator" · View as 313 of 313 px | – | no | 0 | yes | 0 |
| **320 px** | cards | yes, all 7 (**6px**) | 12px · **5px 10px** | label **"Mod."** · View as 258 of 258 px | – | no | 0 | yes | 0 |

What each column measures:
- **One line:** the pill and the button share a vertical centre (within 2px), and the button starts after the pill.
- **Clipped:** the button or the pill reaches past its cell (in the table) or its card.
- **Copied email:** the text a selection of the email cell copies, compared with the stored address.
- **Moderator column:** 242 px at 1280 px and up, where "Remove moderator" uses the normal-size button. That is never less than 230 px.
- **Cards:** in every card the button ends 15 px from the card's edge, so the pill and button are right-aligned.
