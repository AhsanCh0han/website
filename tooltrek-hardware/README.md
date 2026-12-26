# TOOLTREK HARDWARE — backend v4

Express + SQLite backend for the storefront and admin panel. Same API as before (the existing
frontend keeps working), rebuilt with server-side pricing, safe authentication and uploads, input
validation, versioned database migrations, backups and an automated test suite.

## Quick start

```bash
cd backend
npm install
cp .env.example .env        # then edit it (see below)
npm start
```

On the **very first run** with an empty database the server creates an admin account and prints a
random password **once** in the console. Save it, log in at `/admin/login.html`, and change it under
Settings. (Or set `ADMIN_USERNAME` / `ADMIN_PASSWORD` in `.env` before the first run.)

### Required `.env` settings for production
| Variable | Why |
|---|---|
| `NODE_ENV=production` | Turns on strict checks. |
| `JWT_SECRET=<48+ random chars>` | Signs admin logins. The server refuses to start without it. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `TRUST_PROXY=1` | Set when nginx/Caddy/Cloudflare Tunnel is in front, so rate limits see real visitor IPs. |
| `CURRENCY=PKR` | Currency in product SEO data (also editable in Admin → Settings). |

All options are documented in `.env.example`.

## Upgrading your existing site (keeps all your data)

1. **Stop** the old server and **copy `backend/data/` somewhere safe** (extra safety; the new version also makes its own backup).
2. Unzip this package over your project folder. Replace `backend/` (but keep your existing `backend/data/` folder), and let `frontend/admin/settings.html` be replaced (one-line change, see below).
3. Delete the old `backend/sqlite-loader.js` (it now lives in `src/db/`), then `cd backend && npm install` and create `.env` as above.
4. Start it. The database upgrades in place (`backups/pre-migration-…db` is written first).
5. **If your old admin password was the default, production mode will refuse to start.** That is intentional. Run:
   `npm run reset-admin -- admin` → it prints a new random password once. Start again.
6. Remove files that should never have been in git (they stay in history, so the old default password is public — step 5 makes that harmless):
   ```bash
   git rm --cached backend/data/tooltrek.db* backend/data/users.json backend/data/orders.json backend/data/quotes.json
   git rm -r --cached frontend/uploads
   git add .gitignore && git commit -m "Harden backend v4; stop tracking live data"
   ```

## What changed

**Security**
- No more hard-coded JWT secret or default password. Random first-run password; production refuses weak/known secrets and the old default password.
- Tokens are re-checked against the database on every request; changing a password signs out all other sessions.
- Login rate limiting (per IP and per username); order/quote spam limiting; constant-time-ish login (no username probing).
- **Orders: prices, names, SKUs, stock, shipping and totals come from the database only.** Client prices/discounts are ignored; quantities are validated; stock is deducted atomically (no overselling); cancelling/deleting restocks exactly once.
- "Custom build" cart lines (price set in the browser) are stored at 0 and the order is flagged `[CUSTOM BUILD — price to be confirmed]` for you to price.
- Product page (`/product/:key`): everything is HTML-escaped; JSON-LD is script-safe.
- Uploads: JPEG/PNG/WebP/GIF only (SVG blocked), verified by file contents, random names, served with `nosniff` + sandbox CSP, cleaned up if the request fails.
- Security headers (CSP, HSTS in production, frame protection…), CORS closed unless `CORS_ORIGINS` is set, smaller body limit, no stack traces to clients.
- Settings accept only known keys; `javascript:` links and bad URLs are rejected.

**Logic & reliability**
- Versioned migrations (`PRAGMA user_version`) with automatic pre-upgrade backup.
- Clear 400/404/409 errors instead of silent defaults or 500s (duplicate SKU, unknown category, bad numbers…).
- Product URLs stay stable when you rename a product; slug clashes get `-2`, `-3`.
- Renaming a category updates its products; deleting a category that still has products is blocked.
- Failed saves no longer lose images (old files are deleted only after the database commit).
- Faster catalogue (no N+1 queries), graceful shutdown, health check, request log.

## Commands
```bash
npm start                      # run
npm run dev                    # run with auto-restart
npm test                       # 63 automated tests
npm run backup                 # snapshot the database into backend/backups/ (keeps newest 14)
npm run reset-admin -- admin   # new random admin password
npm run reset-db -- --yes      # wipe the database (backs up first)
```
Schedule `npm run backup` daily (Windows Task Scheduler / cron) and also copy `frontend/uploads/`.

## Frontend change (optional but included)
`frontend/admin/settings.html`: after a password change the new token is stored, so you aren't logged out. Without it everything still works; you just log in again.

## Notes
- `CSP_MODE=report-only` shows violations in the browser console without blocking, if you ever add new scripts/CDNs.
- The storefront still uses inline scripts, so the CSP allows `'unsafe-inline'`. Moving them into `.js` files would let you tighten it.
- Admin login token is kept in `localStorage` (as before). With the CSP and escaping in place this is acceptable; httpOnly cookies would be a larger frontend change.
- Uploaded product images are not in the database — back up `frontend/uploads/`.
