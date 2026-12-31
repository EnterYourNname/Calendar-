# Calendar memory

Updated: 2026-12-31

## Project rules

- Repository: https://github.com/EnterYourNname/Calendar-
- Calendar year: 2027, Baden-Württemberg.
- Rota cycle starts from the week of January 18, 2027. The starting Wednesday/Saturday choice is switchable.
- Vacation counts only when the date is marked Vacation, is a scheduled workday, and is not a holiday. Sundays and rota-off days are excluded and cannot be selected as Vacation.

<!-- calendar-sync:start -->
## Saved calendar snapshot

- Updated: 2026-12-31
- Starting rota: **Wednesday works, Saturday off**.
- Eligible vacation days: **25**.
- Locked dates: none.

### Vacation dates

| Month | Dates |
| --- | --- |
| January | 21, 22, 25, 26 |
| February | 22, 23, 25, 26, 27 |
| April | 23, 24, 28, 29, 30 |
| May | 3, 4 |
| September | 6, 7, 9, 10, 11, 13, 14, 15, 16 |

### Full calendar backup

<!-- JSON backup follows -->
{"year":2027,"patternStart":"wed","vacationDates":["01-21","01-22","01-25","01-26","02-22","02-23","02-25","02-26","02-27","04-23","04-24","04-28","04-29","04-30","05-03","05-04","09-06","09-07","09-09","09-10","09-11","09-13","09-14","09-15","09-16"],"lockedDates":[]}
<!-- calendar-sync:end -->

## Git save workflow

The Cloudflare Worker source is prepared in `calendar-sync/worker.js`, with the deployment workflow in `.github/workflows/deploy-calendar-sync.yml`. It is not deployed yet, and `sync-config.js` is blank until the Worker URL is set. The page never receives a plain GitHub write token. Complete the one-time setup in [CALENDAR_SYNC_SETUP.md](CALENDAR_SYNC_SETUP.md) to enable remote saves.
