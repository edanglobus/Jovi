// The phone test (B392): a tech logs in on the Android app and closes a job, on the local stack of
// local-stack.mjs. Then the owner's API must say the same money as the phone showed.
// Runs on promotion PRs (.github/workflows/phone-test.yml). By hand, with one emulator running, the
// app of phone-build.mjs and Maestro: `pnpm e2e:phone`.
// Spec: agent-os/specs/2026-12-27-0000-phone-app-test.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { openSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  API_PORT,
  AUTH_PORT,
  callApi,
  logIn,
  makeAccount,
  makeBusiness,
  newPassword,
  outDir,
  say,
  withLocalStack,
} from "./local-stack.mjs";
import { apk } from "./phone-build.mjs";
import { closeProblems, expected, price } from "./phone-money.mjs";
import { phoneWords } from "./phone-words.mjs";

const flow = resolve(import.meta.dirname, "../../apps/mobile/e2e/close-job.yaml");
const APP_ID = "app.jovi.mobile.dev";
const owner = { email: "owner@example.com", password: newPassword(), name: "Test Owner" };
const tech = { email: "tech@example.com", password: newPassword(), name: "Test Tech" };

/** Never the Sync kind: the auth stand-in lives in this process and must answer the phone. */
async function run(command, args, options = {}) {
  const [status] = await once(spawn(command, args, { stdio: "inherit", ...options }), "exit");
  if (status !== 0) throw new Error(`${command} ${args[0]} failed`);
}

/** A business, its tech, and a job the tech has arrived at. All through the API, as the apps do. */
async function makeArrivedJob(sql) {
  await makeAccount(sql, owner);
  const techId = await makeAccount(sql, tech);
  const { business, jobTypes } = await makeBusiness(owner, { name: "Phone Test Shop" });
  const businessId = business.id;
  const { techPercent } = expected.money;

  const ownerToken = await logIn(owner);
  const invite = await callApi("/v1/invites", {
    token: ownerToken,
    body: { businessId, phone: "(202) 555-0144", name: tech.name, techPercent },
  });
  await callApi("/v1/invites/join", { token: await logIn(tech), body: { token: invite.token } });

  const jobId = randomUUID();
  await callApi("/v1/jobs", {
    token: ownerToken,
    body: {
      id: jobId,
      businessId,
      phone: "(202) 555-0143",
      customerName: "Test Customer",
      address: "1 Test Street, New York",
      jobTypeId: jobTypes[0].id,
    },
  });
  await callApi(`/v1/jobs/${jobId}/assign`, { token: ownerToken, body: { businessId, techId } });
  const techToken = await logIn(tech);
  for (const status of ["on_the_way", "arrived"]) {
    await callApi(`/v1/jobs/${jobId}/status`, {
      token: techToken,
      body: { businessId, status, techId },
    });
  }
  return { businessId, jobId, techId, ownerToken };
}

async function closeOnPhone(words) {
  // The phone's own 127.0.0.1 becomes this machine's.
  for (const port of [API_PORT, AUTH_PORT]) {
    await run("adb", ["reverse", `tcp:${port}`, `tcp:${port}`]);
  }
  await run("adb", ["install", "-r", apk]);
  await run("adb", ["logcat", "-c"]);
  const values = { ...words, APP_ID, EMAIL: tech.email, PASSWORD: tech.password, PRICE: price };
  await run(
    "maestro",
    [
      "test",
      `--debug-output=${join(outDir, "maestro")}`,
      "--flatten-debug-output",
      ...Object.entries(values).flatMap(([name, value]) => ["-e", `${name}=${value}`]),
      flow,
    ],
    {
      env: {
        ...process.env,
        MAESTRO_CLI_NO_ANALYTICS: "1",
        MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: "true",
        // A new emulator is slow at first.
        MAESTRO_DRIVER_STARTUP_TIMEOUT: "120000",
      },
    },
  );
}

/** What the phone shows now, and its log. A failure here must not hide the test's own error. */
async function keepPhone() {
  const save = (name, args) => {
    const file = openSync(join(outDir, name), "w");
    return run("adb", args, { stdio: ["ignore", file, "inherit"] }).catch((error) =>
      say(error.message),
    );
  };
  await save("failed.png", ["exec-out", "screencap", "-p"]);
  await save("phone.log", ["logcat", "-d"]);
}

async function moneyProblems({ businessId, jobId, techId, ownerToken: token }) {
  const [{ job }, { balances }] = [
    await callApi(`/v1/jobs/${jobId}?businessId=${businessId}`, { token }),
    await callApi(`/v1/balances?businessId=${businessId}`, { token }),
  ];
  // Only a done job has money to ask for.
  const { money } =
    job.status === "done"
      ? await callApi(`/v1/jobs/${jobId}/money?businessId=${businessId}`, { token })
      : {};
  const balance = balances.find((row) => row.techId === techId);
  return closeProblems({ status: job.status, money, balanceCents: balance?.balanceCents });
}

async function phoneTest({ sql, auth }) {
  const words = await phoneWords();
  const made = await makeArrivedJob(sql);
  say("ok a tech has a job they arrived at");
  try {
    await closeOnPhone(words);
    say("ok the tech closed it on the phone");
    const problems = await moneyProblems(made);
    if (problems.length > 0) throw new Error(`the API says ${problems.join(", ")}`);
    say("ok the API says the same money");
  } catch (error) {
    await keepPhone();
    for (const line of auth.unknownCalls) say(line);
    throw error;
  }
}

withLocalStack({}, phoneTest).catch((error) => {
  console.error(`fail phone test: ${error.message}`);
  process.exit(1);
});
