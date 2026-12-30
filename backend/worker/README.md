# NurseSathi Cloudflare Workers API

This is a separate Workers-compatible API runtime. The existing Express/Knex backend remains untouched while endpoints are migrated in small, testable slices.

## Architecture

- Cloudflare Worker: HTTP entry point, CORS, request validation and routing.
- MongoDB Atlas: application data, accessed with the official MongoDB Node.js driver.
- Durable Object: owns the MongoDB client so its connection can be reused while the object remains warm.
- Frontend: continues to call the API using `VITE_API_URL`.

The MongoDB driver requires Node.js compatibility. Database operations must stay inside the Durable Object; do not return MongoDB client/database/collection objects over RPC.

## Local setup

```bash
cd backend/worker
npm install
npx wrangler dev
```

Create `backend/worker/.dev.vars` (never commit it):

```dotenv
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/<database>?retryWrites=true&w=majority
MONGODB_DATABASE=nursesathi
CORS_ORIGIN=http://localhost:5173
JWT_SECRET=<at-least-32-random-characters>
FILE_SIGNING_SECRET=<separate-random-secret-of-at-least-32-characters>
# Optional: configure all three to enable Razorpay checkout
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
```

## Cloudflare setup

### Production environment (do not deploy as part of staging)

The top-level Worker configuration is production-only and points to the existing
`nursesathi` database and `nursesathi-assets` bucket. Its allowed browser origin
is `https://nursesathi.in`. Do not run the top-level `wrangler deploy` during
staging work.

### Isolated staging environment

The `staging` Wrangler environment is configured separately:

- Worker: `nursesathi-api-staging`
- MongoDB database: `nursesathi_staging` (same Atlas cluster is acceptable, but this database only)
- R2 bucket: `nursesathi-assets-staging`
- Local browser test origin: `http://localhost:5173`
- Separate Durable Object namespace for the staging Worker environment

Create the staging R2 bucket once:

```bash
cd backend/worker
npx wrangler r2 bucket create nursesathi-assets-staging
```

Set staging secrets interactively. Use the same Atlas cluster URI only if its database
user has access; the Worker selects `nursesathi_staging` through the environment
variable. Never paste secrets into chat or commit them:

```bash
npx wrangler secret put MONGODB_URI --env staging
npx wrangler secret put JWT_SECRET --env staging
npx wrangler secret put FILE_SIGNING_SECRET --env staging
npx wrangler secret put RAZORPAY_KEY_ID --env staging
npx wrangler secret put RAZORPAY_KEY_SECRET --env staging
npx wrangler secret put RAZORPAY_WEBHOOK_SECRET --env staging
```

Use Razorpay **test-mode** keys and a test webhook secret only. Configure the test
webhook URL as `https://<staging-worker-domain>/api/payments/webhook` and subscribe
to `payment.captured` and `order.paid`.

For the first isolated smoke test, run the frontend locally with
`VITE_API_URL=https://<staging-worker-domain>` and open it at
`http://localhost:5173`. Do not point the live `nursesathi.in` frontend at staging.
If a public staging frontend is later created, add its exact HTTPS origin to the
staging `CORS_ORIGIN` setting before using it.

After the staging bucket and secrets are configured, deploy **only** staging:

```bash
npx wrangler deploy --env staging
```

Verify the staging Worker health endpoint before proceeding to login, test submission,
private PDF access, admin actions and Razorpay test-mode payment verification.

## Implemented API surface

The Worker currently has MongoDB-native handlers for the following API areas:

- Health: `GET /api/health`.
- Authentication/profile: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PUT /api/auth/me`. New passwords use PBKDF2-SHA-256; legacy Express scrypt hashes are verified and upgraded after successful login. Each successful login replaces the account active-session ID; every protected endpoint checks that ID, so the previous browser is signed out on its next API request.
- Tests/results: `GET /api/tests`, `GET /api/tests/:id`, `GET /api/tests/:id/questions`, `POST /api/tests/:id/submit`, `GET /api/tests/:id/leaderboard`, `GET /api/me/attempts`, `GET /api/attempts/:id`.
- Public content: `GET /api/settings`, `GET /api/notes`, `GET /api/classes`, `GET /api/jobs`, `GET /api/jobs/:id`, `GET /api/notifications`, `POST /api/notifications/seen`.
- Admin: dashboard stats; user, test, question, note, class, job and notification management; attempts; site settings; exam categories; payments ledger; one-time admin bootstrap; and `POST /api/admin/users/:id/reset-device` to revoke a student active session. Device reset is admin-only and recorded in `audit_logs`.
- Files: `POST /api/admin/uploads/pdf`, `POST /api/admin/uploads/image`, and authenticated/signed `GET /api/files/:key` delivery through R2.
- Phone notifications: `GET /api/push/key`, `POST /api/push/subscribe`, `POST /api/push/unsubscribe`. Every notification added in the admin panel is also pushed to subscribed phones, 40 per second, by a Durable Object alarm. The signing keys are created on first use and kept in Durable Object storage: no secret to set.
- Payments: `GET /api/payments/plans`, authenticated `POST /api/payments/order`, authenticated `POST /api/payments/verify`, and signed `POST /api/payments/webhook`.

This is implementation coverage, not a declaration that the production cutover is complete. Before switching the live frontend, compare request/response contracts with every frontend call site, run end-to-end regression tests against a staging Worker, verify Razorpay test-mode and R2 flows, and confirm rollback/backup procedures. Keep Express/SQLite intact until those gates pass.

Registration and login require a `JWT_SECRET` of at least 32 characters. Set it as a Worker secret, not a plain-text variable. The current auth throttle is an in-memory per-IP guard inside the Durable Object; configure Cloudflare edge rate limiting/WAF before public production traffic because in-memory counters reset when the object is evicted.

New registrations require passwords of at least 8 characters. Existing migrated users retain their numeric MongoDB `_id` values and snake_case fields; the Worker reads both legacy and current field formats. A successful legacy login upgrades only that user’s password hash to PBKDF2 without changing their ID.

## Payments and private files

- `GET /api/payments/plans`, authenticated `POST /api/payments/order`, `POST /api/payments/verify`, and signed `POST /api/payments/webhook` are handled by the Worker payment module.
- Payment verification and webhook delivery use a MongoDB transaction to mark an order paid and extend Premium once. The payment order ID has a unique sparse index.
- Razorpay credentials are server-only Worker secrets. Checkout is disabled when credentials are missing; the Premium modal now explains that online payment is temporarily unavailable instead of silently hiding the payment section. The Premium WhatsApp contact is independently configurable as `premiumWhatsapp` in Admin → Site settings, defaulting to `9528934865`; the general call helpline remains separate.
- Admin PDF/image uploads use the `ASSETS` R2 binding. PDF objects are private and delivered through short-lived account-bound signed URLs; entitlement is checked again at delivery time. Images are public immutable assets.
- Configure a separate `FILE_SIGNING_SECRET` (at least 32 random characters). If it is absent, the Worker currently falls back to `JWT_SECRET`; setting the separate secret is recommended so file-link signing can be rotated independently.

## Local checks

```bash
npm run typecheck
npm test
```

The frontend production build must also pass from `frontend/` using `npm run build`.

## Migration policy

The Worker has MongoDB-native handlers for the main API areas listed above, but endpoint presence alone does not prove contract parity. Audit every frontend API call against the Express behavior and Worker response shape, then run staging end-to-end checks before changing `VITE_API_URL`. Keep the legacy Express/SQL implementation and SQLite-to-MongoDB migration utility available for rollback and data verification until the cutover is explicitly signed off.

## Security notes

- Keep `MONGODB_URI`, JWT/session secrets and Razorpay secrets in Worker secrets, never in source control or `wrangler.toml`.
- Replace the placeholder frontend origin before deployment.
- Keep validating API parity against the Express implementation. Before production, verify Razorpay test-mode order/verify/webhook flows, R2 upload and entitlement checks, Cloudflare rate limiting, frontend regression tests, and backup/rollback procedures. Do not remove Express/SQLite until the Worker has full feature parity and production-readiness checks are signed off.
