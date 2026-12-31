# Calendar memory

Updated: 2026-12-31

## Current project state

- Repository: https://github.com/EnterYourNname/Calendar-
- The redesigned top control panel and Wednesday/Saturday rota switch are on `main`.
- Current rota choice: **Wednesday works, Saturday off**.
- Vacation count rule: count only dates marked Vacation that are scheduled workdays and not holidays. Sundays and rota-off days do not count.
- Current saved local total: **25 eligible vacation days**.
- No dates are locked.
- The latest schedule changes include **April 23, 2027 → Vacation** and **September 17, 2027 → Work**.

## Current local date changes

These are the browser edits compared with the rota-aware baseline:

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

The calendar currently stores these edits in browser `localStorage`. They are recorded here as a recovery snapshot, but are not yet part of the deployed `index.html` schedule.

## Save-to-Git requirement

Requested: add a **Save changes** action so calendar edits can be committed to this repository's memory data.

A GitHub Pages site is static and cannot safely push commits to GitHub on its own. Automatic Git sync needs an authenticated backend. Until that is configured, the site can save locally in the browser or provide a downloadable backup for a manual Git commit.
