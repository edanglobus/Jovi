// The owner web, served by the API's own service (B107, ADR 0021): same origin as /v1 and
// /auth/web-session, so the remembered-session cookie works and the API needs no CORS.
// Spec: agent-os/specs/2026-12-21-0645-host-owner-web.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";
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
const API_PREFIXES = ["/v1/", "/auth/", "/email/", "/r/"];
const API_PATHS = new Set(["/v1", "/auth", "/email", "/r", "/health", "/docs", "/openapi.json"]);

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
const COMPRESSIBLE = new Set([".js", ".mjs", ".css", ".html", ".json", ".map", ".svg", ".txt"]);
const GZIP_FROM_BYTES = 1024;

// Vite names files under assets/ by content hash, so a browser may keep them for good.
const ASSET_CACHE = "public, max-age=31536000, immutable";
const ROOT_FILE_CACHE = "public, max-age=3600";

interface FileBody {
  type: string;
  plain: Uint8Array;
  gzip?: Uint8Array;
}

/** Scripts and styles only from this origin; data only to it and to Supabase (auth, live jobs). */
function securityPolicy(supabaseUrl: string | undefined): string {
  const supabase = supabaseUrl ? [supabaseUrl, supabaseUrl.replace(/^http/, "ws")] : [];
  return [
    "default-src 'self'",
    "script-src 'self'",
    // React sets style attributes; no inline scripts are allowed.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${supabaseUrl ? ` ${supabaseUrl}` : ""}`,
    "font-src 'self' data:",
    `connect-src 'self' ${supabase.join(" ")}`.trim(),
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

/** Reads the build once; throws naming WEB_DIR when the folder holds no build (fail fast). */
export function createWebHost(options: WebHostOptions): WebHost {
  const root = resolve(options.dir);
  const indexPath = resolve(root, "index.html");
  if (!existsSync(indexPath)) {
    throw new Error("WEB_DIR has no index.html. Check the web build is in the image");
  }
  const policy = securityPolicy(options.publicConfig.EXPO_PUBLIC_SUPABASE_URL);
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
    if (file) return { file, cache: asset ? ASSET_CACHE : ROOT_FILE_CACHE };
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
          c.header("Content-Security-Policy", policy);
          c.header("Referrer-Policy", "strict-origin-when-cross-origin");
          return send(c, page, "no-cache");
        }
        return send(c, answer.file, answer.cache);
      });
    },
  };
}
