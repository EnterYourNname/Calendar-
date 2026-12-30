# Calendar memory

Updated: 2026-12-30

## Current project state

- Repository: https://github.com/EnterYourNname/Calendar-
- The redesigned top control panel and two-choice Wednesday/Saturday rota switch are on `main` at commit `cc233068af7bb5ff0af01bc70f7a53f3f9e20e1b`.
- The local preview is separate from the published site.
- Rota choice currently used for calculations: **Wednesday works, Saturday off**.
- Local vacation-count rule: count a date only when it is marked Vacation, its rota baseline is Work, and it is not a holiday. Sundays and all rota-off days are excluded, even if a date is manually colored Vacation.
- Current local total: **25 vacation days**. Verified against the dates shown in the calendar.
- No dates are locked.
- A total of 26 requires one more eligible scheduled workday to be marked Vacation; current visible entries produce 25.

## Local date changes captured

These are the current browser edits compared with the rota-aware baseline:

| Date (2027) | Baseline | Current |
| --- | --- | --- |
| Feb 26 | Work | Vacation |
| Feb 27 | Work | Vacation |
| Mar 25 | Vacation | Work |
| Apr 23 | Work | Vacation |
| Apr 24 | Work | Vacation |
| Apr 28 | Work | Vacation |
| Sep 11 | Work | Vacation |
| Sep 15 | Work | Vacation |
| Sep 17 | Vacation | Work |

These edits are stored in the local preview browser state and in the setup backup JSON. They have not been applied to the deployed `index.html`.

## Notes for a future Git update

When asked to save these calendar edits to the app, apply the nine date changes above to the schedule data/overrides and retain the rota-aware vacation-counting rule. Keep the Wednesday/Saturday starting choice user-switchable and saved per browser. Then verify the generated count and publish only when requested.
