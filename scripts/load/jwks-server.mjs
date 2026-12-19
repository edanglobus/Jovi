// Serves the run's public keys where the API looks for Supabase's:
// GET /auth/v1/.well-known/jwks.json. The API's token check stays the production code path.
// Usage: node scripts/load/jwks-server.mjs <jwks.json> [port]   (default port 54321)
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const [file, port = "54321"] = process.argv.slice(2);
if (!file) {
  console.error("Usage: node scripts/load/jwks-server.mjs <jwks.json> [port]");
  process.exit(2);
}
const jwks = JSON.parse(readFileSync(file, "utf8"));
// Never serve a private key, even if one was written to the file by mistake.
if (jwks.keys.some((key) => key.d !== undefined)) {
  console.error("The JWKS file holds a private key. Refusing to serve it.");
  process.exit(1);
}
const body = JSON.stringify(jwks);
const say = (line) => process.stdout.write(`${line}\n`);

createServer((req, res) => {
  if (req.method === "GET" && req.url === "/auth/v1/.well-known/jwks.json") {
    res.writeHead(200, { "content-type": "application/json" }).end(body);
    return;
  }
  res.writeHead(404).end();
}).listen(Number(port), "127.0.0.1", () => {
  say(`jwks server on http://127.0.0.1:${port}`);
});
