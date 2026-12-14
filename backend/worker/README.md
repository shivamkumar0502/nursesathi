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
```

## Cloudflare setup

1. Create a MongoDB Atlas database and database user.
2. Allow Cloudflare Workers outbound connectivity in the Atlas network access configuration. Avoid opening the cluster to the entire internet unless required by your chosen Atlas plan/setup.
3. From this directory, set the secret:

   ```bash
   npx wrangler secret put MONGODB_URI
   npx wrangler secret put JWT_SECRET
   ```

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

## Migration policy

Do not point the current frontend at this Worker until its required routes have been migrated and verified. The legacy Express backend is retained as the reference implementation. Migrate feature-by-feature (authentication, tests, attempts/results, content, admin, payments), preserving API contracts where possible.

## Security notes

- Keep `MONGODB_URI`, JWT/session secrets and Razorpay secrets in Worker secrets, never in source control or `wrangler.toml`.
- Replace the placeholder frontend origin before deployment.
- Add authentication, authorization, schema validation, rate limiting and payment webhook idempotency before exposing those routes.
