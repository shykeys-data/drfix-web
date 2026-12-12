# DrFix web store

Online store for [DrFix](https://drfix.ng): new and pre-owned phones, laptops, printers and accessories, Starlink kits and installation, custom desktops, and repairs.

React 19 front end · Node.js 22 + Express API · MySQL · Paystack

The full requirements are in [`docs/DEVELOPER_BRIEF.md`](docs/DEVELOPER_BRIEF.md).

## Project layout

```
app.js              Startup file for DirectAdmin / Passenger
server/             Express API (routes, auth, Paystack, validation)
sql/                schema.sql and seed.sql
scripts/migrate.js  Creates tables, loads the starter catalogue and the first admin
client/             React source and the esbuild script
public/             Built front end, served by Express (committed, so the server needs no build)
```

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
7. **Create tables.** Run the `migrate` script (Run JS script → `migrate`). Then remove `ADMIN_INITIAL_PASSWORD` from the environment and restart the app.
8. **Paystack.** In the Paystack dashboard set the webhook URL to `https://preview.drfix.ng/api/payments/paystack/webhook`.
9. Open `https://preview.drfix.ng`, then sign in at `/admin` to add prices and photos.

## Working on the front end

```bash
npm install esbuild react react-dom --no-save
node client/build.mjs      # writes public/index.html and hashed files in public/assets
```

## Admin

`/admin` → Orders (change status, mark bank transfers paid), Requests (repairs, Starlink, custom PCs), Products (add, edit, set price and stock, hide), Settings (delivery fee, returns policy, shop address).
