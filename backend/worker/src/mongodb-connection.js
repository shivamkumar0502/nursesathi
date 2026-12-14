import { DurableObject } from "cloudflare:workers";
import { MongoClient } from "mongodb";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...headers },
  });
}

export class MongoDBConnection extends DurableObject {
  client;
  databasePromise;

  constructor(ctx, env) {
    super(ctx, env);
    this.client = new MongoClient(env.MONGODB_URI, {
      maxPoolSize: 1,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 5_000,
      connectTimeoutMS: 5_000,
      maxIdleTimeMS: 20_000,
      retryReads: true,
      retryWrites: true,
    });
  }

  async database() {
    if (!this.env.MONGODB_URI) {
      throw new Error("MONGODB_URI secret is not configured");
    }

    if (!this.databasePromise) {
      this.databasePromise = this.client
        .connect()
        .then(() => this.client.db(this.env.MONGODB_DATABASE || "nursesathi"))
        .catch((error) => {
          this.databasePromise = undefined;
          throw error;
        });
    }

    return this.databasePromise;
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "GET" && ["/health", "/api/health"].includes(url.pathname)) {
      try {
        const db = await this.database();
        await db.command({ ping: 1 });
        return json({
          ok: true,
          service: "nursesathi-api",
          database: "connected",
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        console.error("Database health check failed", error);
        return json(
          { ok: false, service: "nursesathi-api", database: "unavailable" },
          503,
        );
      }
    }

    return json({ error: "Route not found", code: "NOT_FOUND" }, 404);
  }
}
