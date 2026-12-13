import { createHash } from "node:crypto";
import { apiRoutes, buildOpenApi } from "@jovi/shared";
import type { Hono } from "hono";
import type { AppEnv } from "./context";

// Pinned with a hash so a changed CDN file can't run on our page. To upgrade: bump the version,
// then `curl -s <url> | openssl dgst -sha384 -binary | base64` for the new hash.
const VIEWER =
  "https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.88.0/dist/browser/standalone.js";
const VIEWER_HASH = "sha384-EqxZbpc6fWzLoOtNJjm24j61zNQ6Rx5036TDFn84mI+ScgpUOYBghjuYMGddOviy";

// No AI chat, no developer bar, no telemetry: the page only reads our own document.
const boot = `Scalar.createApiReference("#app", { url: "/openapi.json", showDeveloperTools: "never", agent: { disabled: true }, telemetry: false });`;

const page = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Jovi API</title>
  </head>
  <body>
    <div id="app"></div>
    <script src="${VIEWER}" integrity="${VIEWER_HASH}" crossorigin="anonymous"></script>
    <script>${boot}</script>
  </body>
</html>
`;

// The page may call only our own API, so a token pasted into "Try it" can't reach a vendor proxy.
const policy = [
  "default-src 'none'",
  // Hash sources, not the CDN host: only the pinned file and our boot line may run.
  `script-src '${VIEWER_HASH}' 'sha256-${createHash("sha256").update(boot).digest("base64")}'`,
  "connect-src 'self'",
  "style-src 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data:",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

/** The contract as JSON and a page to read it. Only when API_DOCS=on. */
export function mountDocs(app: Hono<AppEnv>) {
  const document = buildOpenApi(apiRoutes);
  app.get("/openapi.json", (c) => c.json(document));
  app.get("/docs", (c) => {
    c.header("content-security-policy", policy);
    return c.html(page);
  });
}
