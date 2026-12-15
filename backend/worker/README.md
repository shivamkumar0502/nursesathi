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

1. Create a MongoDB Atlas database and database user.
2. Allow Cloudflare Workers outbound connectivity in the Atlas network access configuration. Avoid opening the cluster to the entire internet unless required by your chosen Atlas plan/setup.
3. From this directory, set the secret:

   ```bash
   npx wrangler secret put MONGODB_URI
   npx wrangler secret put JWT_SECRET
   npx wrangler secret put FILE_SIGNING_SECRET
   npx wrangler secret put RAZORPAY_KEY_ID
   npx wrangler secret put RAZORPAY_KEY_SECRET
   npx wrangler secret put RAZORPAY_WEBHOOK_SECRET
   ```

   Set Razorpay secrets only when the merchant account and webhook are configured. Configure the Razorpay webhook URL as `https://<worker-domain>/api/payments/webhook` and subscribe to `payment.captured` and `order.paid`. Use Razorpay test credentials and a test webhook secret for local/staging verification; never put credentials in frontend environment variables.

6. The `ASSETS` R2 binding in `wrangler.toml` must point to the intended NurseSathi bucket. Create both the production and preview buckets before deploying file upload routes.

4. Update `CORS_ORIGIN` in `wrangler.toml` to the exact Hostinger frontend origin.
5. Deploy:

   ```bash
   npx wrangler deploy
   ```

## Implemented endpoints

- `GET /api/health` — checks MongoDB connectivity and returns 503 if the database is unavailable.
- `POST /api/auth/register` — validates input, hashes new passwords with PBKDF2-SHA-256, verifies legacy Express scrypt hashes and upgrades them after successful login, enforces unique email, and returns a signed JWT.
- `POST /api/auth/login` — verifies credentials and blocked-account status.
- `GET /api/auth/me` — validates the bearer token and returns the current user.

Registration and login require a `JWT_SECRET` of at least 32 characters. Set it as a Worker secret, not a plain-text variable. The current auth throttle is an in-memory per-IP guard inside the Durable Object; configure Cloudflare edge rate limiting/WAF before public production traffic because in-memory counters reset when the object is evicted.

New registrations require passwords of at least 8 characters. Existing migrated users retain their numeric MongoDB `_id` values and snake_case fields; the Worker reads both legacy and current field formats. A successful legacy login upgrades only that user’s password hash to PBKDF2 without changing their ID.

## Payments and private files

- `GET /api/payments/plans`, authenticated `POST /api/payments/order`, `POST /api/payments/verify`, and signed `POST /api/payments/webhook` are handled by the Worker payment module.
- Payment verification and webhook delivery use a MongoDB transaction to mark an order paid and extend Premium once. The payment order ID has a unique sparse index.
- Razorpay credentials are server-only Worker secrets. Checkout is disabled when credentials are missing.
- Admin PDF/image uploads use the `ASSETS` R2 binding. PDF objects are private and delivered through short-lived account-bound signed URLs; entitlement is checked again at delivery time. Images are public immutable assets.
- Configure a separate `FILE_SIGNING_SECRET` (at least 32 random characters). If it is absent, the Worker currently falls back to `JWT_SECRET`; setting the separate secret is recommended so file-link signing can be rotated independently.

## Local checks

```bash
npm run typecheck
npm test
```

The frontend production build must also pass from `frontend/` using `npm run build`.

## Migration policy

Do not point the current frontend at this Worker until its required routes have been migrated and verified. The legacy Express backend is retained as the reference implementation. Migrate feature-by-feature (authentication, tests, attempts/results, content, admin, payments), preserving API contracts where possible.

## Security notes

- Keep `MONGODB_URI`, JWT/session secrets and Razorpay secrets in Worker secrets, never in source control or `wrangler.toml`.
- Replace the placeholder frontend origin before deployment.
- Keep validating API parity against the Express implementation. Before production, verify Razorpay test-mode order/verify/webhook flows, R2 upload and entitlement checks, Cloudflare rate limiting, frontend regression tests, and backup/rollback procedures. Do not remove Express/SQLite until the Worker has full feature parity and production-readiness checks are signed off.
