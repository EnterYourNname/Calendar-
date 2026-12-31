# Calendar memory

Updated: 2026-12-31

## Current saved setup

Source of truth: the rendered calendar in `calendar-local-wed-start.html` in Chrome.

- Calendar year: 2027 (Baden-Württemberg).
- Starting rota: **Wednesday works, Saturday off**.
- Vacation count: **25 eligible workdays**. Vacation on Sundays, holidays, and rota-off days is excluded and the calendar blocks those selections.
- No dates are locked.
- September 17 is **Work**, not Vacation.

### Vacation dates

| Month | Dates |
| --- | --- |
| January | 21, 22, 25, 26 |
| February | 22, 23, 25, 26, 27 |
| April | 23, 24, 28, 29, 30 |
| May | 3, 4 |
| September | 6, 7, 9, 10, 11, 13, 14, 15, 16 |

This is the full effective calendar state shown in the local preview, including the April 23 and September 17 changes.

## Git save workflow

Requested behavior: change the calendar, press **Save to Git**, and commit the current calendar state to this file automatically.

GitHub Pages is static, so the browser must not receive a GitHub write token. The planned integration is a Cloudflare Worker authenticated through a GitHub App installed only on `EnterYourNname/Calendar-`. The Worker will hold the app credentials, validate the signed-in GitHub user, and write only the calendar snapshot to this file. Deployment still needs the GitHub App and Cloudflare secrets configured.
