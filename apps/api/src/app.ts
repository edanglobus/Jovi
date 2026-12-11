import { Hono } from "hono";

/** Builds the HTTP app. Kept apart from server.ts so tests can call it without a port. */
export function createApp() {
  const app = new Hono();

  app.get("/health", (c) => c.json({ status: "ok" }));

  return app;
}
