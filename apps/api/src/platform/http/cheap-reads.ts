import type { MiddlewareHandler } from "hono";
import { compress } from "hono/compress";
import type { AppEnv } from "./context";

const isJson = (type: string | null) => type?.startsWith("application/json") ?? false;

/** Gzip only JSON (not files or streams), and only from 1 KiB, where it pays (B179). */
export const gzipJson = (): MiddlewareHandler<AppEnv> => {
  const zip = compress({ encoding: "gzip", threshold: 1024, contentTypeFilter: isJson });
  return (c, next) =>
    zip(c, async () => {
      await next();
      // compress reads the size from Content-Length, which c.json does not set. JSON is already
      // whole in memory, so measuring it costs nothing.
      if (!isJson(c.res.headers.get("Content-Type")) || c.res.headers.has("Content-Length")) return;
      const bytes = await c.res.arrayBuffer();
      const headers = new Headers(c.res.headers);
      headers.set("Content-Length", String(bytes.byteLength));
      c.res = new Response(bytes, { status: c.res.status, headers });
    });
};

/** Every answer not marked otherwise (errors too) says no-store: never cache money or access. */
export const noStore = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  await next();
  if (!c.res.headers.has("Cache-Control")) c.res.headers.set("Cache-Control", "no-store");
};
