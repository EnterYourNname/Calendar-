# Calendar Git sync setup

The calendar is a static GitHub Pages site. This adds a Cloudflare Worker as the small authenticated service that commits calendar snapshots to `CALENDAR_MEMORY.md`.

## One-time setup

1. Create a Cloudflare account and a scoped API token with **Workers Scripts: Edit** and **Account Settings: Read** for that account.
2. Create a GitHub App in GitHub Settings → Developer settings → GitHub Apps:
   - Enable user authorization (OAuth).
   - Set repository permission **Contents: Read and write**.
   - Install it only on `EnterYourNname/Calendar-`.
   - Use a temporary callback like `https://calendar-memory-sync.example.workers.dev/auth/callback`. Replace it with the real Worker URL after the first deploy.
3. In the repository's Settings → Secrets and variables → Actions, add:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CALENDAR_GITHUB_APP_ID`
   - `CALENDAR_GITHUB_CLIENT_ID`
   - `CALENDAR_GITHUB_CLIENT_SECRET`
   - `CALENDAR_GITHUB_APP_PRIVATE_KEY`
   - `CALENDAR_SYNC_ENCRYPTION_KEY` (base64 for 32 random bytes; for example, generate locally with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`)
4. Run **Deploy calendar sync worker** from GitHub Actions. Its URL will be `https://calendar-memory-sync.<your-cloudflare-subdomain>.workers.dev`.
5. In GitHub App settings, change the callback URL to the exact deployed URL plus `/auth/callback`.
6. Set `window.CALENDAR_SYNC_API` in `sync-config.js` to the Worker URL and commit that one-line change.

After setup, the first **Save changes** click signs in with GitHub and then saves the current calendar. Later clicks in the same open tab save directly; after a page refresh or token expiry, connect again. The Worker accepts only the configured GitHub account, checks the exact calendar origin, requests an installation token restricted to this repository, and only writes `CALENDAR_MEMORY.md`. The token is encrypted and expires with the short-lived GitHub installation token; no GitHub write token is stored in the page.

Until these one-time account settings and secrets are added, the button reports that sync setup is needed and the calendar continues saving edits locally in the browser.
