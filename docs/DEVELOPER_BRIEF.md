# DrFix website: Developer's Brief

Prepared by Oluwaseyi Oshunwusi for DrFix. Version 1.0, December 2026.

## 1. What DrFix is

DrFix sells new and pre-owned phones, laptops, tablets, printers, printer consumables, smartwatches and accessories across Nigeria. It also sells and installs Starlink kits nationwide, builds custom desktops for individuals and businesses, and repairs gadgets.

The owner wants the website to lead with the shop. Repairs and after-sales support sit in the background: reachable from the menu, a home page banner and the footer, but never the first thing a visitor sees.

## 2. Goals

1. Sell products online with card or bank transfer payment.
2. Get Starlink and custom PC enquiries into one place the owner can track.
3. Let customers report a fault and talk to a technician on WhatsApp or by email before they bring a device in.
4. Let the owner add products, set prices and manage orders without a developer.

## 3. Business rules (confirmed by the owner)

| Topic | Rule |
| --- | --- |
| Payment | Card (Paystack) and bank transfer. **No pay on delivery.** Crypto is out of scope for now. |
| Delivery | Nationwide delivery, or collect in store. |
| Opening hours | Monday to Saturday, 9am to 6pm. Walk-ins welcome. |
| Pre-owned warranty | 1 month on every pre-owned device. Condition label: "Pre-owned". |
| Custom PCs | 1-year manufacturer warranty. Individual and bulk business orders. |
| Starlink | Sell kits, install and troubleshoot, anywhere in Nigeria. |
| Contact | WhatsApp +234 815 234 2493 · support@drfix.ng |
| Brand | Logo by Eveon Studio. Charcoal `#323335`, amber `#FCB040`, white. Headings in Outfit, body in Lexend. |

### Still waiting on the owner

- Product prices and stock counts
- Shop address
- Returns policy
- Delivery fees and delivery times
- Bank account details for transfers
- Paystack account and API keys
- Product photos

The site runs without these. Products with no price show "Price on request" and a WhatsApp button. The owner fills the rest in from the admin panel and environment settings.

## 4. Pages

| Page | URL | Purpose |
| --- | --- | --- |
| Home | `/` | Rotating hero, trust strip, deals, services, categories, new arrivals, brands, repair banner, FAQ |
| Shop | `/shop` | Product grid with filters: category, condition, brand, storage, price range. Sort and search. |
| Product | `/product/:slug` | Photo, price, stock, warranty, specs, add to cart, ask on WhatsApp |
| Cart and checkout | `/cart` | Quantities, delivery or collect, contact details, card or bank transfer |
| Order status | `/order/:ref` | Confirmation, bank details for transfers, Paystack verification on return |
| Starlink | `/services/starlink` | Buy, install, buy-and-install or troubleshoot request |
| Custom PC | `/services/custom-pc` | Personal or business build quote |
| Report a fault | `/repair` | Device, issues, description, walk-in or pickup, reply channel |
| Back office | `/admin` | Dashboard, orders, customers, products, inventory, service requests, reports, staff, settings, activity log (see README) |

The design follows the approved mockup: dark charcoal with amber accents, glass header and mobile tab bar, rounded "double-bezel" cards, and motion that respects reduced-motion settings.

## 5. Technical stack

| Layer | Choice | Why |
| --- | --- | --- |
| Front end | React 19, bundled with esbuild into `public/` | Fast single-page shop; the built files ship in the repo, so the server needs no build step |
| API | Node.js 22 + Express 4 | Node 22 is the newest supported LTS on the host; Node 20 stopped getting security fixes in April 2026 |
| Database | MySQL / MariaDB 10.6 via `mysql2` | Available on the DirectAdmin host |
| Hosting | DirectAdmin "Setup Node.js App" (Phusion Passenger) | `app.js` is the startup file |
| Payments | Paystack hosted checkout + webhook | Card details never touch DrFix servers |

## 6. Data model

- `categories`: slug, name, sort order
- `products`: name, brand, category, condition (new / pre-owned), storage, description, specs, price, old price, stock, image URL, featured, deal, visible
- `orders` and `order_items`: random reference, customer, delivery method and address, payment method, status, totals, Paystack reference
- `service_requests`: repair, Starlink and custom PC requests with a reference, contact channel and status
- `admins`: name, email, bcrypt password hash, role (owner / sales / technician), active, token version (bumped to sign someone out)
- `settings`: delivery fee, delivery info, returns policy, shop address
- `stock_movements`: every stock change with reason, quantity, balance after, unit cost, order and staff member
- `order_events`, `request_events`: timelines; `payment_events`: each Paystack notification once (unique per reference and event)
- `audit_log`: back-office actions
- Products also carry SKU, cost price, low-stock level and extra photos; order lines keep the unit cost at the time of sale, so profit stays correct when costs change
- Schema changes are versioned migrations in `scripts/migrations/`, applied automatically when the app starts

Money is stored in whole naira and converted to kobo only when sent to Paystack.

## 7. Order and payment flow

1. The browser sends product IDs and quantities only. The server reads prices from the database, checks stock and works out the total.
2. **Card:** the server opens a Paystack transaction and sends the customer to Paystack's checkout. Paystack returns them to `/order/:ref`, and the server verifies the payment with Paystack before marking it paid. The webhook (`/api/payments/paystack/webhook`, HMAC-SHA512 signed) does the same thing in the background in case the customer closes the tab.
3. **Bank transfer:** the order stays pending and the order page shows the account details. The owner marks it paid in the admin panel after the money arrives.
4. Marking an order paid takes the items out of stock. This happens once per order, whichever route marks it paid (the order row is locked).
5. Stock never goes below zero. If two customers pay for the last unit, the second order is still marked paid but flagged "needs attention" so staff can refund or offer a substitute.
6. Cancelling a paid order (owner only) puts its items back in stock.

## 8. Security

- Prices and totals come from the server only.
- Every database query is parameterised.
- Every input is validated for type and length before use.
- Admin sign-in uses bcrypt (cost 12), an 8-hour JWT in an httpOnly, Secure, SameSite=Strict cookie, and a limit of 10 attempts per 15 minutes.
- Order and request forms are rate limited.
- Helmet sets security headers, including a strict Content Security Policy.
- The Paystack webhook signature is checked with a timing-safe compare against the raw request body.
- Order and request references are random, so customers can't guess other people's orders.
- Error messages never expose stack traces or SQL.
- Secrets live in environment variables, never in the repository.
- Each Paystack event is stored once; a replayed webhook is ignored, and a failed one is forgotten so Paystack's retry succeeds.
- Staff roles are enforced on the server for every request; cost prices and profit are only sent to owners.
- Photo uploads accept JPEG, PNG and WebP only, checked by the file's bytes, stored under random names.
- CSV exports neutralise spreadsheet formulas; CSV imports are checked in full before anything is written.
- Structured JSON logs (no query strings or personal data) and a `/api/health` check for uptime monitoring.

## 9. Deployment

Staging first at **preview.drfix.ng**. After the owner approves, the WordPress site on drfix.ng is removed and the store moves to the main domain. Pushes to `main` are tested and deployed by GitHub Actions through the DirectAdmin API. See `README.md` for the setup.

## 10. Phase 2 (not in this release)

- Flutterwave as a second card gateway
- Crypto payments
- Customer accounts and order history
- Email notifications for new orders and requests
- Product reviews
