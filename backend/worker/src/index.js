import { MongoDBConnection } from "./mongodb-connection.js";

const API_PREFIX = "/api";
const MAX_BODY_BYTES = 27 * 1024 * 1024;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

function allowedOrigins(env) {
  return (env.CORS_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function applyCors(response, request, env) {
  const origin = request.headers.get("Origin");
  const allowed = allowedOrigins(env);
  const headers = new Headers(response.headers);

  if (origin && allowed.includes(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Request-Id, Idempotency-Key, X-Admin-Bootstrap-Secret");
    headers.set("Access-Control-Max-Age", "86400");
  }

  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("X-Request-Id", request.headers.get("X-Request-Id") || crypto.randomUUID());

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      const origin = request.headers.get("Origin");
      if (origin && !allowedOrigins(env).includes(origin)) {
        return json({ error: "Origin not allowed", code: "CORS_ORIGIN_DENIED" }, 403);
      }
      return applyCors(new Response(null, { status: 204 }), request, env);
    }

    if (url.pathname !== API_PREFIX && !url.pathname.startsWith(`${API_PREFIX}/`)) {
      return applyCors(json({ error: "Not found", code: "NOT_FOUND" }, 404), request, env);
    }

    const origin = request.headers.get("Origin");
    if (origin && !allowedOrigins(env).includes(origin)) {
      return json({ error: "Origin not allowed", code: "CORS_ORIGIN_DENIED" }, 403);
    }

    const contentLength = Number(request.headers.get("Content-Length") || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return applyCors(json({ error: "Request body too large", code: "PAYLOAD_TOO_LARGE" }, 413), request, env);
    }

    if (!env.MONGODB_CONNECTION) {
      return applyCors(json({ error: "API is not configured", code: "SERVICE_UNAVAILABLE" }, 503), request, env);
    }

    try {
      const id = env.MONGODB_CONNECTION.idFromName("nursesathi-primary-mongodb");
      const stub = env.MONGODB_CONNECTION.get(id, { locationHint: "apac" });
      const response = await stub.fetch(request);
      return applyCors(response, request, env);
    } catch (error) {
      console.error("Unhandled API error", {
        name: error?.name,
        message: error?.message,
        path: url.pathname,
      });
      return applyCors(
        json({ error: "Internal server error", code: "INTERNAL_ERROR" }, 500),
        request,
        env,
      );
    }
  },
};

export { MongoDBConnection };
