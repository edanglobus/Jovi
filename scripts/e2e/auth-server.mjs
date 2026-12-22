// A small stand-in for Supabase Auth in the browser test: only the calls our API and web make for
// a password log in. Tokens are signed with this run's own key and carry the claims our real token
// hook makes, so the API's token check and permissions run as in production.
// The real Supabase Auth is tested after each deploy to dev (scripts/deploy-smoke.mjs).
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { makeRunKeys, mintToken } from "../load/tokens.mjs";

const TOKEN_SECONDS = 3600;

const readBody = async (request) => {
  let text = "";
  for await (const chunk of request) text += chunk;
  return text ? JSON.parse(text) : {};
};

/**
 * @param {{ sql: import("postgres").Sql, secretKey: string, webOrigin: string, port: number }} options
 *   `sql` is the database owner.
 */
export async function startAuthServer({ sql, secretKey, webOrigin, port }) {
  const url = `http://127.0.0.1:${port}`;
  const keys = await makeRunKeys();
  const links = new Map();
  const refreshTokens = new Map();
  const unknownCalls = [];

  const emailOf = async (id) => {
    const [row] = await sql`select email from identity.login_emails where user_id = ${id}`;
    return row?.email;
  };
  const newSession = async (userId) => {
    const event = JSON.stringify({ user_id: userId, claims: {} });
    const [row] = await sql`
      select identity.custom_access_token_hook(${event}::text::jsonb) -> 'claims' as claims`;
    const accessToken = await mintToken({
      keys,
      user: { id: userId },
      claims: row.claims,
      supabaseUrl: url,
      runSeconds: TOKEN_SECONDS,
    });
    const refreshToken = randomUUID();
    refreshTokens.set(refreshToken, userId);
    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: "bearer",
      expires_in: TOKEN_SECONDS,
      expires_at: Math.floor(Date.now() / 1000) + TOKEN_SECONDS,
      user: { id: userId, email: await emailOf(userId) },
    };
  };
  /** The `sub` of a token this server made. The API checks the signature; this is a stand-in. */
  const callerOf = (request) => {
    const payload = request.headers.authorization?.split(".")[1] ?? "";
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).sub;
  };

  /** Calls only the API may make, with the secret key. */
  const adminRoutes = {
    "POST /admin/generate_link": async ({ body }) => {
      const [row] =
        await sql`select user_id from identity.login_emails where email = ${body.email}`;
      const hashed = randomUUID();
      links.set(hashed, row.user_id);
      return { hashed_token: hashed };
    },
    "POST /verify": ({ body }) => {
      const userId = links.get(body.token_hash);
      links.delete(body.token_hash);
      return userId ? newSession(userId) : undefined;
    },
  };
  const publicRoutes = {
    "GET /.well-known/jwks.json": () => keys.jwks,
    "GET /user": async ({ request }) => {
      const id = callerOf(request);
      return { id, email: await emailOf(id), aud: "authenticated" };
    },
    "POST /token": ({ body }) => {
      const userId = refreshTokens.get(body.refresh_token);
      refreshTokens.delete(body.refresh_token);
      return userId ? newSession(userId) : undefined;
    },
  };

  const answer = async (request) => {
    const { pathname } = new URL(request.url, url);
    const path = pathname.replace(/^\/auth\/v1/, "");
    const name = `${request.method} ${path}`;
    const call = { request, body: await readBody(request) };
    if (publicRoutes[name]) return publicRoutes[name](call);
    const isAdmin = request.headers.apikey === secretKey;
    if (isAdmin && adminRoutes[name]) return adminRoutes[name](call);
    const userId = path.match(/^\/admin\/users\/([^/]+)$/)?.[1];
    if (isAdmin && userId && request.method === "GET") {
      return { id: userId, email: await emailOf(userId) };
    }
    unknownCalls.push(name);
    return undefined;
  };

  const server = createServer(async (request, response) => {
    // The browser calls from the web's own origin.
    response.setHeader("access-control-allow-origin", webOrigin);
    response.setHeader(
      "access-control-allow-headers",
      request.headers["access-control-request-headers"] ?? "*",
    );
    if (request.method === "OPTIONS") return response.writeHead(204).end();
    const body = await answer(request).catch((error) => {
      unknownCalls.push(`${request.method} ${request.url}: ${error.message}`);
      return undefined;
    });
    response
      .writeHead(body ? 200 : 400, { "content-type": "application/json" })
      .end(JSON.stringify(body ?? { msg: "not in the stand-in" }));
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  return {
    url,
    /** Calls it could not answer, to explain a failure. Never holds a token. */
    unknownCalls,
    stop: () => server.close(),
  };
}
