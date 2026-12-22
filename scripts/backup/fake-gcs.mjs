// A small Google Cloud Storage for the backup tests: create, list (paged), mark and download.
import { createHash } from "node:crypto";
import { createServer } from "node:http";

export async function fakeGcs({ pageSize = 1000 } = {}) {
  const objects = new Map();
  // Name to { customTime, storageClass }.
  const about = new Map();
  const calls = [];
  // Answers to give instead of the real one, first in first out: { status } or { md5Hash }.
  const next = [];
  const md5 = (body) => createHash("md5").update(body).digest("base64");
  /** Status and body of each call. */
  const create = (name, storageClass, body, forced) => {
    if (objects.has(name)) return [412, {}];
    objects.set(name, body);
    about.set(name, { storageClass });
    return [200, { name, md5Hash: forced?.md5Hash ?? md5(body) }];
  };
  const list = (query) => {
    const prefix = query.get("prefix") ?? "";
    const from = Number(query.get("pageToken") ?? 0);
    const names = [...objects.keys()].filter((key) => key.startsWith(prefix)).sort();
    const page = names.slice(from, from + pageSize);
    const items = page.map((key) => ({
      name: key,
      md5Hash: md5(objects.get(key)),
      customTime: about.get(key)?.customTime,
    }));
    const more = from + pageSize < names.length;
    return [200, { items, ...(more && { nextPageToken: String(from + pageSize) }) }];
  };
  const answer = (method, url, body) => {
    if (server.refuse?.(method, url.searchParams)) return [403, {}];
    const forced = next.shift();
    if (forced?.status) return [forced.status, { error: "forced secret detail" }];
    if (method === "POST") {
      return create(
        url.searchParams.get("name"),
        url.searchParams.get("storageClass"),
        body,
        forced,
      );
    }
    const name = url.pathname.match(/\/o\/(.+)$/)?.[1];
    if (!name) return list(url.searchParams);
    const found = objects.get(decodeURIComponent(name));
    if (method === "PATCH" && found) {
      about.set(decodeURIComponent(name), {
        ...about.get(decodeURIComponent(name)),
        ...JSON.parse(body),
      });
      return [200, {}];
    }
    return found ? [200, found] : [404, {}];
  };
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const url = new URL(request.url, "http://fake");
    calls.push({ method: request.method, query: Object.fromEntries(url.searchParams) });
    const [status, body] = answer(request.method, url, Buffer.concat(chunks));
    response.writeHead(status);
    response.end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return {
    endpoint: `http://127.0.0.1:${server.address().port}`,
    objects,
    about,
    calls,
    next,
    /** Set to a test on (method, query): true answers 403. */
    set refuse(test) {
      server.refuse = test;
    },
    close: () => new Promise((done) => server.close(done)),
  };
}
