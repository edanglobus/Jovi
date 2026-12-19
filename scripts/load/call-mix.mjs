// The calls each role makes and how often (first guess from the app's screens and refresh
// timers; tune with real logs later). Pure, no Node imports: k6 loads it too (spec B180).
import { between, pick, randomUuid, seededRandom } from "./random.mjs";

export { seededRandom };

const ACTIVE = ["accepted", "on_the_way", "arrived"];

/** Weights per role add up to 100. `name` tags each request in k6 and the report. */
export const callMix = {
  tech: [
    { name: "my-schedule", method: "GET", path: "/v1/my-schedule", weight: 40 },
    { name: "notifications", method: "GET", path: "/v1/notifications", weight: 20 },
    { name: "job-work", method: "GET", path: "/v1/jobs/{jobId}/work", weight: 15 },
    { name: "balances", method: "GET", path: "/v1/balances", weight: 10 },
    { name: "availability", method: "GET", path: "/v1/availability", weight: 5 },
    { name: "job-search", method: "POST", path: "/v1/jobs/search", weight: 5 },
    { name: "set-availability", method: "PUT", path: "/v1/availability", weight: 5 },
  ],
  owner: [
    { name: "board", method: "GET", path: "/v1/board", weight: 30 },
    { name: "calendar", method: "GET", path: "/v1/calendar", weight: 20 },
    { name: "insights-month", method: "GET", path: "/v1/insights/month", weight: 10 },
    { name: "balances", method: "GET", path: "/v1/balances", weight: 10 },
    { name: "notifications", method: "GET", path: "/v1/notifications", weight: 10 },
    { name: "customer-search", method: "POST", path: "/v1/customers/search", weight: 5 },
    { name: "job-search", method: "POST", path: "/v1/jobs/search", weight: 5 },
    { name: "new-job", method: "POST", path: "/v1/jobs", weight: 5 },
    { name: "members", method: "GET", path: "/v1/members", weight: 5 },
  ],
};

/** One call for the role, by weight. */
export function pickCall(role, random) {
  const calls = callMix[role];
  const total = calls.reduce((sum, call) => sum + call.weight, 0);
  let left = random() * total;
  for (const call of calls) {
    left -= call.weight;
    if (left < 0) return call;
  }
  return calls[calls.length - 1];
}

/**
 * The request for one call by one seeded person. Ids come only from their own business in the
 * plan (a full plan, or the slim one per person that `personPlan` makes for k6).
 * @param {{ name: string, method: string, path: string }} call
 * @param {{ userId: string, businessId: string, plan: { jobs: any[], customers: any[], jobTypes: any[] }, now?: Date }} who
 * @param {() => number} random
 * @returns {{ name: string, method: string, path: string, query: Record<string, string>, body: unknown }}
 */
export function buildRequest(call, who, random) {
  const { businessId, plan } = who;
  const request = { name: call.name, method: call.method, path: call.path, query: {}, body: null };
  switch (call.name) {
    case "my-schedule":
    case "notifications":
      return request;
    case "job-work": {
      const own = plan.jobs.filter(
        (j) => j.businessId === businessId && j.techId === who.userId && ACTIVE.includes(j.status),
      );
      const job = pick(random, own);
      return { ...request, path: call.path.replace("{jobId}", job.id), query: { businessId } };
    }
    case "calendar": {
      const today = (who.now ?? new Date()).toISOString().slice(0, 10);
      return { ...request, query: { businessId, from: today, days: "1" } };
    }
    case "job-search":
    case "customer-search":
      return { ...request, body: { businessId, limit: 25 } };
    case "set-availability":
      // Stays on: a tech who turned offers off would change what later calls see.
      return { ...request, body: { businessId, available: true } };
    case "new-job": {
      const customer = pick(
        random,
        plan.customers.filter((c) => c.businessId === businessId),
      );
      const jobType = pick(
        random,
        plan.jobTypes.filter((t) => t.businessId === businessId),
      );
      return {
        ...request,
        body: {
          id: randomUuid(random),
          businessId,
          phone: customer.phone,
          customerName: customer.name,
          address: customer.address,
          jobTypeId: jobType.id,
          quotedPriceCents: between(random, 60, 450) * 100,
          // The owner already saw the open job warning (F1).
          allowOpenJob: true,
        },
      };
    }
    default:
      return { ...request, query: { businessId } };
  }
}

/** Just what one person's calls need, so k6 does not hold the whole plan per person. */
export function personPlan(plan, userId, businessId) {
  return {
    jobs: plan.jobs
      .filter(
        (j) => j.businessId === businessId && j.techId === userId && ACTIVE.includes(j.status),
      )
      .map(({ id, businessId: b, techId, status }) => ({ id, businessId: b, techId, status })),
    customers: plan.customers
      .filter((c) => c.businessId === businessId)
      .map(({ businessId: b, phone, name, address }) => ({ businessId: b, phone, name, address })),
    jobTypes: plan.jobTypes
      .filter((t) => t.businessId === businessId)
      .map(({ id, businessId: b }) => ({ id, businessId: b })),
  };
}
