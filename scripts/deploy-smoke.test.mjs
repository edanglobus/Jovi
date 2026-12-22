// Tests for the deploy smoke test. Spec: agent-os/specs/2026-12-22-1700-safer-dev-deploys.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runDeploySmoke } from "./deploy-smoke.mjs";

const URL_NEXT = "https://next---jovi-api-abc-ue.a.run.app";
const EMAIL = "smoke@example.com";
const PASSWORD = "correct-horse-battery";
const TOKEN = "header.payload.signature";
const MINE = { id: "b-smoke", name: "Deploy check", owner: true };

const answer = (status, body) => ({
  status,
  text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
});

/** A small fake API. `override` maps "METHOD /path" to an answer or a function of the call. */
function fakeApi({ businesses = [MINE], override = {} } = {}) {
  const calls = [];
  const jobs = [];
  const routes = {
    "GET /health": () => answer(200, { status: "ok" }),
    "GET /": () => answer(200, '<html><div id="root"></div></html>'),
    "GET /config.json": () => answer(200, { EXPO_PUBLIC_APP_ENV: "dev" }),
    "POST /auth/password-logins": () => answer(200, { session: { accessToken: TOKEN } }),
    "GET /v1/me/businesses": () => answer(200, { businesses }),
    "POST /v1/businesses": ({ body }) => {
      businesses.push({ id: body.id, name: body.name, owner: true });
      return answer(201, { business: { id: body.id } });
    },
    "GET /v1/job-types": () => answer(200, { jobTypes: [{ id: "type-1" }] }),
    "POST /v1/jobs": ({ body }) => {
      jobs.push({ id: body.id, status: "new" });
      return answer(201, { job: jobs.at(-1) });
    },
    "POST /v1/jobs/search": () => answer(200, { items: jobs }),
    "POST /v1/jobs/:id/cancel": () => answer(200, { job: { status: "canceled" } }),
    ...override,
  };
  const fetch = async (url, init = {}) => {
    const { pathname, search } = new URL(url);
    const path = pathname.replace(/^\/v1\/jobs\/[^/]+\/cancel$/, "/v1/jobs/:id/cancel");
    const call = {
      name: `${init.method ?? "GET"} ${path}`,
      search,
      redirect: init.redirect,
      token: init.headers?.authorization,
      body: init.body ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    return routes[call.name](call);
  };
  return { calls, fetch, names: () => calls.map((call) => call.name) };
}

async function smoke(api, settings = {}) {
  const lines = [];
  const ok = await runDeploySmoke({
    baseUrl: URL_NEXT,
    envName: "dev",
    email: EMAIL,
    password: PASSWORD,
    fetch: api.fetch,
    wait: async () => undefined,
    log: (line) => lines.push(line),
    ...settings,
  });
  return { ok, output: lines.join("\n") };
}

describe("deploy smoke test", () => {
  it("Given a healthy new version, when the smoke test runs with a test owner, then it logs in, lists jobs, creates a job, finds it and cancels it", async () => {
    const api = fakeApi();
    const { ok, output } = await smoke(api);

    assert.equal(ok, true, output);
    assert.deepEqual(api.names(), [
      "GET /health",
      "GET /",
      "GET /config.json",
      "POST /auth/password-logins",
      "GET /v1/me/businesses",
      "GET /v1/job-types",
      "POST /v1/jobs",
      "POST /v1/jobs/search",
      "POST /v1/jobs/:id/cancel",
    ]);
    for (const call of api.calls.slice(4)) assert.equal(call.token, `Bearer ${TOKEN}`, call.name);
  });

  it('Given the test owner has no business yet, when the smoke test runs, then it makes "Deploy check" and logs in again', async () => {
    const api = fakeApi({ businesses: [] });
    const { ok, output } = await smoke(api);

    assert.equal(ok, true, output);
    const made = api.calls.find((call) => call.name === "POST /v1/businesses");
    assert.equal(made.body.name, "Deploy check");
    const logins = api.names().filter((name) => name === "POST /auth/password-logins");
    assert.equal(logins.length, 2);
    const job = api.calls.find((call) => call.name === "POST /v1/jobs");
    assert.equal(job.body.businessId, made.body.id);
  });

  it('Given the test owner has other businesses, when the smoke test runs, then it writes only in "Deploy check"', async () => {
    const api = fakeApi({
      businesses: [
        { id: "b-real", name: "Edan's shop", owner: true },
        { id: "b-other", name: "Deploy check", owner: false },
        MINE,
      ],
    });
    const { ok } = await smoke(api);

    assert.equal(ok, true);
    for (const call of api.calls.filter((c) => c.body?.businessId)) {
      assert.equal(call.body.businessId, MINE.id, call.name);
    }
  });

  it("Given /health does not answer at first, when the smoke test runs, then it tries again; if it never answers, it fails", async () => {
    let tries = 0;
    const slow = fakeApi({
      override: {
        "GET /health": () => {
          tries += 1;
          if (tries < 3) throw new Error("connect refused");
          return answer(200, { status: "ok" });
        },
      },
    });
    assert.equal((await smoke(slow)).ok, true);

    const dead = fakeApi({ override: { "GET /health": () => answer(503, "") } });
    const { ok, output } = await smoke(dead);
    assert.equal(ok, false);
    assert.match(output, /fail health/);
    assert.ok(!dead.names().includes("POST /auth/password-logins"));
  });

  it("Given / is not the web page or /config.json names another environment, when the smoke test runs, then it fails", async () => {
    const noWeb = await smoke(fakeApi({ override: { "GET /": () => answer(200, "hello") } }));
    assert.equal(noWeb.ok, false);
    assert.match(noWeb.output, /fail web page/);

    const wrongEnv = await smoke(
      fakeApi({
        override: { "GET /config.json": () => answer(200, { EXPO_PUBLIC_APP_ENV: "prod" }) },
      }),
    );
    assert.equal(wrongEnv.ok, false);
    assert.match(wrongEnv.output, /fail web config/);
  });

  it("Given the login is refused, when the smoke test runs, then it fails and names the step and the status", async () => {
    const refused = () => answer(422, { error: { code: "login_failed" } });
    const { ok, output } = await smoke(
      fakeApi({ override: { "POST /auth/password-logins": refused } }),
    );

    assert.equal(ok, false);
    assert.match(output, /fail log in: status 422 login_failed/);
  });

  it("Given the new job is not in the list, when the smoke test runs, then it fails and still cancels the job", async () => {
    const api = fakeApi({ override: { "POST /v1/jobs/search": () => answer(200, { items: [] }) } });
    const { ok, output } = await smoke(api);

    assert.equal(ok, false);
    assert.match(output, /fail list jobs/);
    assert.ok(api.names().includes("POST /v1/jobs/:id/cancel"));
  });

  it("Given the cancel is refused, when the smoke test runs, then it fails", async () => {
    const api = fakeApi({ override: { "POST /v1/jobs/:id/cancel": () => answer(500, {}) } });
    const { ok, output } = await smoke(api);

    assert.equal(ok, false);
    assert.match(output, /fail cancel the job: status 500/);
  });

  it("Given no test owner settings, when the smoke test runs, then it warns, skips the login part and passes", async () => {
    const api = fakeApi();
    const { ok, output } = await smoke(api, { email: "", password: "" });

    assert.equal(ok, true);
    assert.match(output, /::warning::.*SMOKE_EMAIL.*SMOKE_PASSWORD/);
    assert.ok(!api.names().includes("POST /auth/password-logins"));
  });

  it("Given only one of the two test owner settings, when the smoke test runs, then it fails", async () => {
    const { ok, output } = await smoke(fakeApi(), { password: "" });

    assert.equal(ok, false);
    assert.match(output, /fail test owner settings/);
  });

  it("Given the prod environment, when the smoke test runs, then it never logs in", async () => {
    const api = fakeApi({
      override: { "GET /config.json": () => answer(200, { EXPO_PUBLIC_APP_ENV: "prod" }) },
    });
    const { ok } = await smoke(api, { envName: "prod" });

    assert.equal(ok, true);
    assert.deepEqual(api.names(), ["GET /health", "GET /", "GET /config.json"]);
  });

  it("Given a rollback, when the smoke test runs, then it checks only the pages", async () => {
    const api = fakeApi();
    const { ok } = await smoke(api, { rollback: true });

    assert.equal(ok, true);
    assert.deepEqual(api.names(), ["GET /health", "GET /", "GET /config.json"]);
  });

  it("Given the API answers with a redirect, when the smoke test runs, then no call follows it", async () => {
    const api = fakeApi();
    await smoke(api);

    for (const call of api.calls) assert.equal(call.redirect, "error", call.name);
  });

  it("Given a url that is not https, when the smoke test runs, then it fails before the password is sent", async () => {
    for (const baseUrl of ["http://jovi.example.com", "", "not a url"]) {
      const api = fakeApi();
      const { ok } = await smoke(api, { baseUrl });
      assert.equal(ok, false, baseUrl);
      assert.equal(api.calls.length, 0, baseUrl);
    }
  });

  it("Given any step fails, when the output is read, then no password or token appears in it", async () => {
    const leaky = () => {
      throw new Error(`boom ${PASSWORD} ${TOKEN}`);
    };
    for (const name of ["POST /auth/password-logins", "GET /v1/me/businesses", "POST /v1/jobs"]) {
      const { ok, output } = await smoke(fakeApi({ override: { [name]: leaky } }));
      assert.equal(ok, false, name);
      assert.ok(!output.includes(PASSWORD), name);
      assert.ok(!output.includes(TOKEN), name);
    }
  });
});
