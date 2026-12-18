// k6 script for the load test (spec B180). Each request is tagged with its call name and step.
// Env: LOAD_MODE smoke|full, LOAD_BASE_URL (API), LOAD_PEOPLE_FILE (absolute path, from seed.mjs),
// LOAD_SUMMARY_FILE (where the k6 summary JSON goes). Tokens stay in memory: never logged.
import { SharedArray } from "k6/data";
import http from "k6/http";
import { Counter } from "k6/metrics";
import { buildRequest, callMix, pickCall } from "./call-mix.mjs";

const mode = __ENV.LOAD_MODE === "full" ? "full" : "smoke";
const baseUrl = (__ENV.LOAD_BASE_URL || "http://127.0.0.1:8080").replace(/\/$/, "");
const people = new SharedArray("people", () => JSON.parse(open(__ENV.LOAD_PEOPLE_FILE)));

/** Answers that mean the seed, tokens or mix is broken, not that the API is slow. */
const badAnswers = new Counter("bad_answers");
const brokenStatuses = [401, 403, 404];

export const fullSteps = [25, 50, 75, 100, 150, 200];
export const STEP_SECONDS = 60;
const WARM_UP_SECONDS = 10;

function arrivalScenario(rate, seconds, startSeconds, step) {
  return {
    executor: "constant-arrival-rate",
    rate,
    timeUnit: "1s",
    duration: `${seconds}s`,
    startTime: `${startSeconds}s`,
    preAllocatedVUs: Math.max(10, rate),
    maxVUs: rate * 4,
    gracefulStop: "5s",
    tags: { step },
  };
}

function scenarios() {
  if (mode === "smoke") return { smoke: arrivalScenario(5, 20, 0, "5") };
  const list = { warmup: arrivalScenario(fullSteps[0], WARM_UP_SECONDS, 0, "warmup") };
  fullSteps.forEach((rate, i) => {
    list[`step_${rate}`] = arrivalScenario(
      rate,
      STEP_SECONDS,
      WARM_UP_SECONDS + i * (STEP_SECONDS + 5),
      String(rate),
    );
  });
  return list;
}

// k6 keeps a tagged submetric in the summary only when a threshold names it; these always hold.
function thresholds() {
  const rates = mode === "smoke" ? [5] : fullSteps;
  const list = {};
  for (const rate of rates) {
    list[`http_req_duration{step:${rate}}`] = ["p(95)>=0"];
    list[`http_req_failed{step:${rate}}`] = ["rate>=0"];
    list[`http_reqs{step:${rate}}`] = ["count>=0"];
  }
  const names = new Set([...callMix.tech, ...callMix.owner].map((call) => call.name));
  for (const name of names) list[`http_req_duration{call:${name}}`] = ["p(95)>=0"];
  // The smoke run fails on any broken answer; the full run reports them as errors instead.
  if (mode === "smoke") list.bad_answers = ["count==0"];
  return list;
}

export const options = {
  scenarios: scenarios(),
  thresholds: thresholds(),
  summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "max", "count"],
  discardResponseBodies: false,
};

function queryText(query) {
  const parts = Object.entries(query).map(
    ([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
  );
  return parts.length > 0 ? `?${parts.join("&")}` : "";
}

export default function () {
  const person = people[Math.floor(Math.random() * people.length)];
  const call = pickCall(person.role, Math.random);
  const request = buildRequest(
    call,
    { userId: person.userId, businessId: person.businessId, plan: person.plan },
    Math.random,
  );
  const response = http.request(
    request.method,
    `${baseUrl}${request.path}${queryText(request.query)}`,
    request.body === null ? null : JSON.stringify(request.body),
    {
      headers: { authorization: `Bearer ${person.token}`, "content-type": "application/json" },
      // One name per route, so job ids don't make a new URL series each.
      tags: { call: request.name, name: call.path },
    },
  );
  if (response.status >= 500 || response.status === 0 || brokenStatuses.includes(response.status)) {
    badAnswers.add(1, { call: request.name });
    // The error code only: never the token or the whole request.
    let code = "";
    try {
      code = response.json("error.code") ?? "";
    } catch {
      code = "";
    }
    console.warn(`${request.name} answered ${response.status} ${code}`);
  }
}

export function handleSummary(data) {
  return {
    [__ENV.LOAD_SUMMARY_FILE]: JSON.stringify(data),
    stdout: `k6 ${mode} run done, summary in ${__ENV.LOAD_SUMMARY_FILE}\n`,
  };
}
