// Tests a new version on its own url before it gets traffic (deploy-env.yml).
// Outside prod it also logs in as a test owner, lists jobs, creates one and cancels it.
// Prints one ok or fail line per step, never a password, a token or an answer's body.
// Spec: agent-os/specs/2026-12-22-1700-safer-dev-deploys.
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";

/** The test owner's own business. Every write stays in it. */
const BUSINESS = "Deploy check";
/** Real customers are only in prod, so nothing is created there. */
const LOG_IN_ENVS = ["dev", "staging"];
const HEALTH_TRIES = 10;
const TIMEOUT_MS = 30_000;

/** A step failed. The message is safe to print. */
class StepFailed extends Error {}

function httpsOrigin(text) {
  try {
    const url = new URL(text);
    return url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Runs every step. Returns true when none failed (a skipped login part passes). */
export async function runDeploySmoke(options) {
  const { baseUrl, envName, rollback = false, email, password, fetch, wait, log } = options;
  const origin = httpsOrigin(baseUrl);
  if (!origin) {
    log("fail url: must be https");
    return false;
  }

  let token = "";
  const call = async (method, path, body) => {
    const response = await fetch(`${origin}${path}`, {
      method,
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      // A redirect would send the password on to another host.
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await response.text();
    return { status: response.status, text, json: parseJson(text) };
  };
  const expect = async (status, ...request) => {
    const answer = await call(...request);
    if (answer.status === status) return answer.json;
    const code = answer.json?.error?.code;
    // Only our own error codes are printed, never free text from the answer.
    const known = /^[a-z_]{1,60}$/.test(code ?? "") ? ` ${code}` : "";
    throw new StepFailed(`status ${answer.status}${known}`);
  };
  const step = async (name, run) => {
    try {
      const result = await run();
      log(`ok ${name}`);
      return result;
    } catch (error) {
      // Another error's text could hold a header or a body, so only its kind is printed.
      const reason = error instanceof StepFailed ? error.message : `no answer (${error?.name})`;
      log(`fail ${name}: ${reason}`);
      throw new StepFailed(name);
    }
  };

  const checkPages = async () => {
    await step("health", async () => {
      for (let tries = 1; ; tries += 1) {
        const status = await call("GET", "/health").then(
          (answer) => answer.status,
          () => "no answer",
        );
        if (status === 200) return;
        if (tries === HEALTH_TRIES) throw new StepFailed(`${status} after ${tries} tries`);
        await wait(3000);
      }
    });
    await step("web page", async () => {
      const page = await call("GET", "/");
      if (!page.text.includes('<div id="root">')) throw new StepFailed("/ is not the web page");
    });
    await step("web config", async () => {
      const config = await expect(200, "GET", "/config.json");
      if (config?.EXPO_PUBLIC_APP_ENV !== envName) {
        throw new StepFailed(`/config.json does not name ${envName}`);
      }
    });
  };

  const logIn = () =>
    step("log in", async () => {
      token = "";
      const body = await expect(200, "POST", "/auth/password-logins", { name: email, password });
      token = body?.session?.accessToken ?? "";
      if (!token) throw new StepFailed("no session in the answer");
    });

  const findBusiness = async () => {
    const found = await step("list businesses", async () => {
      const body = await expect(200, "GET", "/v1/me/businesses");
      return body?.businesses?.find((one) => one.owner && one.name === BUSINESS)?.id;
    });
    if (found) return found;
    const id = randomUUID();
    await step("create the business", () =>
      expect(201, "POST", "/v1/businesses", {
        id,
        name: BUSINESS,
        timeZone: "America/New_York",
        tradePack: "locksmith",
      }),
    );
    // The token lists the person's businesses, so a new business needs a new token.
    await logIn();
    return id;
  };

  const useJobs = async (businessId) => {
    const jobTypeId = await step("list job types", async () => {
      const body = await expect(200, "GET", `/v1/job-types?businessId=${businessId}`);
      const id = body?.jobTypes?.[0]?.id;
      if (!id) throw new StepFailed("no job types");
      return id;
    });
    const jobId = randomUUID();
    await step("create a job", () =>
      expect(201, "POST", "/v1/jobs", {
        id: jobId,
        businessId,
        jobTypeId,
        // A number kept for fiction and no email: nobody is ever messaged.
        phone: "+12025550143",
        customerName: "Deploy check",
        address: "1 Test Street, New York, NY 10001",
        notes: "Made by the deploy smoke test",
        allowOpenJob: true,
      }),
    );
    try {
      await step("list jobs", async () => {
        const body = await expect(200, "POST", "/v1/jobs/search", {
          businessId,
          statuses: ["new"],
          limit: 100,
        });
        if (!body?.items?.some((job) => job.id === jobId)) {
          throw new StepFailed("the new job is not in the list");
        }
      });
    } finally {
      await step("cancel the job", async () => {
        const body = await expect(200, "POST", `/v1/jobs/${jobId}/cancel`, {
          businessId,
          reason: "Deploy smoke test",
        });
        if (body?.job?.status !== "canceled") throw new StepFailed("the job is not canceled");
      });
    }
  };

  try {
    await checkPages();
    if (!LOG_IN_ENVS.includes(envName)) return true;
    if (rollback) {
      // Today's calls may not fit an old version, and a rollback must not be blocked by that.
      log("Rollback: login and job test skipped");
      return true;
    }
    if (!email && !password) {
      log(
        `::warning::Login and job test skipped: set SMOKE_EMAIL (variable) and SMOKE_PASSWORD (secret) in GitHub environment ${envName}.`,
      );
      return true;
    }
    await step("test owner settings", async () => {
      if (!email || !password) throw new StepFailed("set both SMOKE_EMAIL and SMOKE_PASSWORD");
    });
    await logIn();
    await useJobs(await findBusiness());
    return true;
  } catch (error) {
    if (error instanceof StepFailed) return false;
    throw error;
  }
}

const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
if (isMain) {
  const env = process.env;
  const ok = await runDeploySmoke({
    baseUrl: env.BASE_URL,
    envName: env.ENV_NAME,
    rollback: env.ROLLBACK === "true",
    email: env.SMOKE_EMAIL,
    password: env.SMOKE_PASSWORD,
    fetch: (url, init) => fetch(url, init),
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    log: (line) => process.stdout.write(`${line}\n`),
  });
  process.exit(ok ? 0 : 1);
}
