# DrFix web store

Online store for [DrFix](https://drfix.ng): new and pre-owned phones, laptops, printers and accessories, Starlink kits and installation, custom desktops, and repairs.

React 19 front end · Node.js 22 + Express API · MySQL · Paystack

The full requirements are in [`docs/DEVELOPER_BRIEF.md`](docs/DEVELOPER_BRIEF.md).

## Project layout

```
app.js                Startup file for DirectAdmin / Passenger (runs migrations, then starts the API)
server/               Express API: routes, auth and roles, Paystack, stock, logging
server/routes/admin/  Back-office API: dashboard, orders, customers, products, inventory, requests, reports, staff
sql/                  schema.sql (base tables) and seed.sql (starter catalogue)
scripts/migrate.js    Versioned migrations (scripts/migrations/NNN_name.js) and the first owner account
client/               React source and the esbuild script; client/src/admin is the back office
public/               Built front end, served by Express (committed, so the server can also run without a build)
test/                 API and logic tests (node --test, with an in-memory stand-in for MySQL)
.github/workflows/    Test, build and deploy pipeline
```

## Tests

```bash
npm install
npm test
```

The tests don't need MySQL: `test/fake-db.js` replaces the database module and records every query. They cover the
Paystack webhook (signatures, replays, amount checks, overselling), server-side pricing, role permissions, stock rules and CSV handling.

## Deploying with GitHub Actions

Every push to `main` runs the tests and builds the front end. When deploys are switched on it then sends the app to
DirectAdmin through its API (port 2222, no SSH needed): it uploads a zip, extracts it over the app folder, restarts the app,
and checks that `/version.txt` shows the new commit and `/api/health` reports ok. The app applies any new database
migrations itself when it starts. Setup (once):

1. **DirectAdmin → Login Keys:** create a key for GitHub, allowed command `CMD_API_FILE_MANAGER`.
2. **GitHub → Settings → Secrets and variables → Actions → Secrets:** add `DA_USER` (`drfix`) and `DA_LOGIN_KEY` (the key).
3. **Variables:** add `DEPLOY_ENABLED` = `true`. Optional: `DA_URL`, `APP_PATH`, `SITE_URL` if they differ from the defaults.

When `package.json` gains a new package, click **Run NPM Install** in DirectAdmin → Setup Node.js App once.
Uploaded product photos (`public/uploads/`), installed packages and logs on the server are never overwritten by a deploy.

## Deploying on DirectAdmin (staging: preview.drfix.ng)

1. **Subdomain.** Subdomain Management → add `preview`.
2. **Database.** Databases → create `drfix_store`. Keep the generated user and password.
3. **Upload.** File Manager → upload the repository (without `node_modules`) to `/home/drfix/drfix-web`.
4. **Node.js app.** Setup Node.js App → Create application:
   - Node.js version **22**
   - Application mode **Production**
   - Application root `drfix-web`
   - Application URL `preview.drfix.ng`
   - Startup file `app.js`
5. **Environment variables.** Add every variable from [`env.example`](env.example) and fill in the real values (database password, a random `JWT_SECRET` of 32+ characters, `ADMIN_INITIAL_PASSWORD`, Paystack secret key, bank details).
6. **Install.** Click **Run NPM Install**.
7. **Create tables.** Restart the app (it migrates on start) or run the `migrate` script (Run JS script → `migrate`). Then remove `ADMIN_INITIAL_PASSWORD` from the environment and restart the app.
8. **Paystack.** In the Paystack dashboard set the webhook URL to `https://preview.drfix.ng/api/payments/paystack/webhook`.
9. Open `https://preview.drfix.ng`, then sign in at `/admin` to add prices and photos.

## Working on the front end

```bash
npm install esbuild react react-dom --no-save
node client/build.mjs      # writes public/index.html and hashed files in public/assets
```

## Back office (`/admin`)

| Area | What it does | Who |
| --- | --- | --- |
| Dashboard | Sales today / 7 days / month, profit, sales chart, best sellers, stock to watch, latest orders, new requests | Owner, sales |
| Orders | Filters and search, order detail, confirm bank transfers, status steps, cancel with stock returned, notes, timeline, WhatsApp/email message, printable invoice, CSV export | Owner, sales (only the owner can cancel a paid order) |
| Customers | Built from orders, grouped by phone: spend, orders, addresses, requests, CSV export | Owner, sales |
| Products | Search and filters, photo upload (resized in the browser), extra photos, SKU, cost price and margin, bulk edits, duplicate, CSV import and export | Owner, sales (cost price: owner only) |
| Inventory | Stock levels and value, low/out-of-stock, adjustments with a reason, full stock history, CSV export | Owner, sales |
| Service requests | Repairs, Starlink and custom PC jobs: assign, quote, private notes, timeline | Everyone |
| Reports | Sales by day/week/month, category, brand and product, payment methods, profit and margin, CSV export | Owner, sales (profit: owner only) |
| Staff | Add accounts with a role, one-time temporary password, deactivate, reset password | Owner |
| Settings / Activity log | Shop settings; who did what | Owner |

Roles are checked on the server for every request. Deactivating someone or changing their role signs them out immediately.
