// The owner web, served by the API's own service (B107, ADR 0021): same origin as /v1 and
// /auth/web-session, so the remembered-session cookie works and the API needs no CORS.
// Spec: agent-os/specs/2026-12-21-0645-host-owner-web.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";
import { JOIN_PATH } from "@jovi/shared";
import type { Context, Hono } from "hono";
import type { AppEnv } from "./context";

export interface WebHostOptions {
  /** WEB_DIR: the web build folder (index.html, assets/). */
  dir: string;
  /** The public settings answered as /config.json (platform/config webPublicConfig). */
  publicConfig: Record<string, string>;
}

export interface WebHost {
  mount(app: Hono<AppEnv>): void;
}

// The API's own paths. They keep their own answers and JSON 404, never the web page.
// A new top-level path mounted in app.ts must be added here too.
const API_PREFIXES = ["/v1/", "/auth/", "/email/", "/r/", "/e/", "/j/"];
const API_PATHS = new Set([
  "/v1",
  "/auth",
  "/email",
  "/r",
  "/e",
  "/j",
  "/health",
  "/docs",
  "/openapi.json",
]);

const isApiPath = (path: string) =>
  API_PATHS.has(path) || API_PREFIXES.some((prefix) => path.startsWith(prefix));

const TYPES: Record<string, string> = {
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};
// Not `.map`: 11 MB that only Sentry and developers ask for (B860), and zipping them would slow each start.
const COMPRESSIBLE = new Set([".js", ".mjs", ".css", ".html", ".json", ".svg", ".txt"]);
const GZIP_FROM_BYTES = 1024;

// Vite names files under assets/ by content hash, so a browser may keep them for good.
const ASSET_CACHE = "public, max-age=31536000, immutable";
const ROOT_FILE_CACHE = "public, max-age=3600";
// Asked again each time, so it always fits the page and script beside it.
const ALWAYS_NEW = "no-cache";
/** Sets the look before the first paint (B672): an old copy would flash the wrong one. */
const FIRST_PAINT_FILE = "/look.js";

function cacheOf(path: string): string {
  if (path === FIRST_PAINT_FILE) return ALWAYS_NEW;
  return path.startsWith("/assets/") ? ASSET_CACHE : ROOT_FILE_CACHE;
}

interface FileBody {
  type: string;
  plain: Uint8Array;
  gzip?: Uint8Array;
}

/** Scripts and styles only from this origin; data only to it, to Supabase (auth, live jobs) and to Sentry (errors). */
function securityPolicy(supabaseUrl: string | undefined, sentryDsn: string | undefined): string {
  const supabase = supabaseUrl ? [supabaseUrl, supabaseUrl.replace(/^http/, "ws")] : [];
  // Its origin only: the DSN holds a key as the user name.
  const sentry = sentryDsn ? [new URL(sentryDsn).origin] : [];
  return [
    "default-src 'self'",
    "script-src 'self'",
    // React sets style attributes; no inline scripts are allowed.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${supabaseUrl ? ` ${supabaseUrl}` : ""}`,
    "font-src 'self' data:",
    ["connect-src 'self'", ...supabase, ...sentry].join(" "),
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

/** The path inside the web folder, or undefined when it is malformed or leaves the folder. */
function fileIn(root: string, rawPath: string): string | undefined {
  let path: string;
  try {
    path = decodeURIComponent(rawPath);
  } catch {
    return undefined;
  }
  if (path.includes("\0") || path.includes("\\")) return undefined;
  const full = resolve(root, `.${path}`);
  // The folder itself ("/") stands for the page.
  if (full === root) return resolve(root, "index.html");
  return full.startsWith(root + sep) ? full : undefined;
}

function readBody(full: string): FileBody {
  const extension = extname(full).toLowerCase();
  const plain = readFileSync(full);
  const body: FileBody = { type: TYPES[extension] ?? "application/octet-stream", plain };
  if (COMPRESSIBLE.has(extension) && plain.byteLength >= GZIP_FROM_BYTES) {
    body.gzip = gzipSync(plain);
  }
  return body;
}

/**
 * The web calls the API on its own origin (ADR 0021). Without PUBLIC_API_URL that origin is the
 * page's: Cloud Run sends x-forwarded-proto https. A forged Host only changes the forger's answer.
 */
function withApiUrl(config: Record<string, string>, c: Context<AppEnv>): Record<string, string> {
  if (config.EXPO_PUBLIC_API_URL) return config;
  const url = new URL(c.req.url);
  const proto = c.req.header("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto === "https" || proto === "http") url.protocol = `${proto}:`;
  return { ...config, EXPO_PUBLIC_API_URL: url.origin };
}

/** The join page's link holds an invite token (B478): no trace of it leaves the page. */
function setLinkPrivacy(c: Context<AppEnv>): void {
  const isJoin = c.req.path === JOIN_PATH;
  c.header("Referrer-Policy", isJoin ? "no-referrer" : "strict-origin-when-cross-origin");
  if (isJoin) c.header("X-Robots-Tag", "noindex");
}

/**
 * Where to send a browser that opened a page on another address of this service (the run.app
 * url): there the page's calls to PUBLIC_API_URL are blocked (one origin, ADR 0021). Only page
 * loads carry `sec-fetch-mode: navigate`, so apps and the deploy test never see a redirect.
 */
function rightAddress(apiUrl: string | undefined, c: Context<AppEnv>): string | undefined {
  if (!apiUrl || c.req.header("sec-fetch-mode") !== "navigate") return undefined;
  const right = new URL(apiUrl);
  const here = new URL(c.req.url);
  // Without the port: a proxy may add :443 to the Host, which would loop.
  if (here.hostname === right.hostname) return undefined;
  // Joined as text: new URL("//evil.example", base) would leave our address.
  return `${right.origin}${here.pathname}${here.search}`;
}

/** Reads the build once; throws naming WEB_DIR when the folder holds no build (fail fast). */
export function createWebHost(options: WebHostOptions): WebHost {
  const root = resolve(options.dir);
  const indexPath = resolve(root, "index.html");
  if (!existsSync(indexPath)) {
    throw new Error("WEB_DIR has no index.html. Check the web build is in the image");
  }
  const policy = securityPolicy(
    options.publicConfig.EXPO_PUBLIC_SUPABASE_URL,
    options.publicConfig.EXPO_PUBLIC_SENTRY_DSN,
  );
  // The build never changes while the image runs: read and zip every file once, so a request
  // never touches the disk and an unknown path adds nothing to memory.
  const files = new Map<string, FileBody>();
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      const full = join(entry.parentPath, entry.name);
      files.set(full, readBody(full));
    }
  }

  const send = (c: Context<AppEnv>, body: FileBody, cache: string) => {
    c.header("Cache-Control", cache);
    c.header("Content-Type", body.type);
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Vary", "Accept-Encoding");
    if (body.gzip && /\bgzip\b/.test(c.req.header("accept-encoding") ?? "")) {
      c.header("Content-Encoding", "gzip");
      return c.body(new Uint8Array(body.gzip));
    }
    return c.body(new Uint8Array(body.plain));
  };

  /** What a GET answers: a file, the page, or undefined for 404. */
  const pick = (
    path: string,
    rawPath: string,
  ): "page" | { file: FileBody; cache: string } | undefined => {
    if (isApiPath(path)) return undefined;
    const full = fileIn(root, rawPath);
    if (!full) return undefined;
    const asset = path.startsWith("/assets/");
    const file = full === indexPath ? undefined : files.get(full);
    if (file) return { file, cache: cacheOf(path) };
    // A missing hashed file is a real 404: answering the page would break as a script.
    return asset ? undefined : "page";
  };

  const page = files.get(indexPath) ?? readBody(indexPath);

  return {
    mount(app) {
      app.get("/config.json", (c) => {
        c.header("Cache-Control", "no-store");
        c.header("X-Content-Type-Options", "nosniff");
        c.header("Content-Type", "application/json; charset=utf-8");
        return c.body(JSON.stringify(withApiUrl(options.publicConfig, c)));
      });
      // Added after every API route, so those always match first.
      app.get("*", (c) => {
        const answer = pick(c.req.path, new URL(c.req.url).pathname);
        if (!answer) return c.notFound();
        if (answer === "page") {
          const elsewhere = rightAddress(options.publicConfig.EXPO_PUBLIC_API_URL, c);
          if (elsewhere) {
            c.header("Cache-Control", "no-store");
            return c.redirect(elsewhere, 302);
          }
          c.header("Content-Security-Policy", policy);
          setLinkPrivacy(c);
          return send(c, page, ALWAYS_NEW);
        }
        return send(c, answer.file, answer.cache);
      });
    },
  };
}
