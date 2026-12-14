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
   ```

4. Update `CORS_ORIGIN` in `wrangler.toml` to the exact Hostinger frontend origin.
5. Deploy:

   ```bash
   npx wrangler deploy
   ```

## Current endpoint

- `GET /api/health` — checks MongoDB connectivity and returns 503 if the database is unavailable.

## Migration policy

Do not point the current frontend at this Worker until its required routes have been migrated and verified. The legacy Express backend is retained as the reference implementation. Migrate feature-by-feature (authentication, tests, attempts/results, content, admin, payments), preserving API contracts where possible.

## Security notes

- Keep `MONGODB_URI`, JWT/session secrets and Razorpay secrets in Worker secrets, never in source control or `wrangler.toml`.
- Replace the placeholder frontend origin before deployment.
- Add authentication, authorization, schema validation, rate limiting and payment webhook idempotency before exposing those routes.
