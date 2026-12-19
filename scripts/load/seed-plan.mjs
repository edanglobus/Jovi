// What the load test seeds: businesses, people, memberships, customers, job types and jobs.
// Pure: the same users, run id and random seed always give the same plan (spec B180, shape.md).
import { between, hashText, pick, randomUuid, seededRandom } from "./random.mjs";

/** Same list as jobStatuses in @jovi/shared (TS, not importable from plain Node). */
export const jobStatuses = [
  "new",
  "offered",
  "accepted",
  "on_the_way",
  "arrived",
  "done",
  "canceled",
];
/** Statuses where the job is the tech's own open work (work view, my schedule). */
export const activeStatuses = ["accepted", "on_the_way", "arrived"];

/** Techs per business with their weights: mostly small like the pilot (2-3), some bigger. */
const techCounts = [
  [2, 3],
  [3, 3],
  [4, 2],
  [5, 1],
  [6, 1],
];
const CUSTOMERS_PER_BUSINESS = 30;
// Per tech, about 40 jobs. Last month is closed; this month has every status.
const lastMonthJobs = { done: 12, canceled: 2 };
const thisMonthJobs = {
  done: 14,
  canceled: 2,
  new: 2,
  offered: 2,
  accepted: 3,
  on_the_way: 1,
  arrived: 1,
};

// Job types from the locksmith pack with no custom fields, so a new job needs none.
const jobTypeList = [
  { key: "house_lockout", name: "House lockout", icon: "home", durationMinutes: 30 },
  { key: "business_lockout", name: "Business lockout", icon: "building", durationMinutes: 45 },
  { key: "safe_opening", name: "Safe opening", icon: "safe", durationMinutes: 90 },
  { key: "other", name: "Other", icon: "wrench", durationMinutes: 60 },
];
const timeZones = ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles"];
const firstNames = ["Ana", "Ben", "Carla", "Dan", "Eva", "Frank", "Gina", "Hugo", "Iris", "Jon"];
const lastNames = ["Smith", "Lopez", "Brown", "Nguyen", "Garcia", "Miller", "Davis", "Khan"];
const streets = ["Main St", "Oak Ave", "Pine Rd", "Maple Dr", "Cedar Ln", "Elm St", "Lake Blvd"];
const cities = ["Springfield", "Riverton", "Fairview", "Greenville", "Madison"];
export const paymentMethods = ["cash", "card", "check", "zelle", "venmo"];

const HOUR = 3_600_000;

// A run's user phones are +1555 <block> <number>: 1,000 blocks of 10,000 phones.
const MAX_USERS = 10_000;

/** Refuses a bad user count with the reason (a business needs an owner and 2 techs). */
function checkUsers(users) {
  if (typeof users !== "number" || !Number.isInteger(users) || users < 3 || users > MAX_USERS) {
    throw new Error(
      `users must be a whole number from 3 to ${MAX_USERS.toLocaleString("en-US")}, got ${String(users)}`,
    );
  }
}

/** Splits the users into business sizes of 3 to 7 (1 owner, 2 to 6 techs). */
function businessSizes(users, random) {
  const weighted = techCounts.flatMap(([techs, weight]) => Array(weight).fill(techs + 1));
  const sizes = [];
  let left = users;
  while (left > 0) {
    let size = pick(random, weighted);
    // Never leave 1 or 2 users over: they could not make a business.
    if (left - size < 3 && left - size !== 0) size = left <= 7 ? left : left - 3;
    sizes.push(size);
    left -= size;
  }
  return sizes;
}

const iso = (ms) => new Date(ms).toISOString();
const isClosed = (status) => status === "done" || status === "canceled";

/**
 * Ids, phones, names and times from one random source, each id and phone used once. User phones
 * come in order from the run's own block (from the run id), so two runs on one database rarely
 * share phones (1 in 1,000). Since B132 a phone is a contact phone only, with no unique index.
 */
function makeTools(random, now, runId) {
  const used = new Set();
  const phones = new Set();
  const userBlock = `+1555${String(hashText(`phones:${runId}`) % 1000).padStart(3, "0")}`;
  let userPhones = 0;
  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  return {
    random,
    nowMs: now.getTime(),
    monthStart,
    lastMonthStart: Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1),
    monthEnd: Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
    newId() {
      let id = randomUuid(random);
      while (used.has(id)) id = randomUuid(random);
      used.add(id);
      return id;
    },
    newPhone(prefix) {
      let phone;
      do phone = `${prefix}${String(between(random, 0, 9_999_999)).padStart(7, "0")}`;
      while (phones.has(phone));
      phones.add(phone);
      return phone;
    },
    newUserPhone: () => `${userBlock}${String(userPhones++).padStart(4, "0")}`,
    personName: () => `${pick(random, firstNames)} ${pick(random, lastNames)}`,
    /** A whole minute from `from` up to (not at) `to`. */
    timeIn: (from, to) =>
      Math.floor((from + random() * Math.max(0, to - from - 60_000)) / 60_000) * 60_000,
  };
}

function makeJob(tools, place, tech, status, scheduledMs) {
  const { random, newId, nowMs } = tools;
  const customer = pick(random, place.customers);
  // A job is never made in the future, even one scheduled for later today.
  const createdMs = Math.min(nowMs, scheduledMs - between(random, 1, 72) * HOUR);
  const taken = status !== "new" && status !== "offered";
  return {
    id: newId(),
    businessId: place.business.id,
    customerId: customer.id,
    jobTypeId: pick(random, place.jobTypes).id,
    techId: tech.id,
    createdBy: place.owner.id,
    status,
    address: customer.address,
    urgent: random() < 0.1,
    amountCents: between(random, 60, 450) * 100,
    paymentMethod: status === "done" ? pick(random, paymentMethods) : null,
    createdAt: iso(createdMs),
    scheduledAt: iso(scheduledMs),
    acceptedAt: taken ? iso(Math.min(nowMs, createdMs + between(random, 1, 30) * 60_000)) : null,
    closedAt: isClosed(status)
      ? iso(Math.min(nowMs, scheduledMs + between(random, 30, 120) * 60_000))
      : null,
  };
}

/** About 40 jobs per tech: last month closed, this month in every status. */
function techJobs(tools, place, tech) {
  const { timeIn, lastMonthStart, monthStart, monthEnd, nowMs } = tools;
  const jobs = [];
  for (const [status, count] of Object.entries(lastMonthJobs)) {
    for (let i = 0; i < count; i++) {
      jobs.push(makeJob(tools, place, tech, status, timeIn(lastMonthStart, monthStart)));
    }
  }
  for (const [status, count] of Object.entries(thisMonthJobs)) {
    // Closed jobs this month happened before now; open ones are still to come.
    const [from, to] = isClosed(status) ? [monthStart, nowMs] : [nowMs, monthEnd];
    for (let i = 0; i < count; i++) {
      jobs.push(makeJob(tools, place, tech, status, timeIn(from, Math.max(from, to))));
    }
  }
  return jobs;
}

function addBusiness(plan, tools, name, size) {
  const { random, newId, newPhone, newUserPhone, personName } = tools;
  const business = {
    id: newId(),
    name,
    timeZone: pick(random, timeZones),
    techPercent: between(random, 40, 60),
  };
  const people = Array.from({ length: size }, () => ({
    id: newId(),
    phone: newUserPhone(),
    name: personName(),
  }));
  const [owner, ...techs] = people;
  const customers = Array.from({ length: CUSTOMERS_PER_BUSINESS }, () => ({
    id: newId(),
    businessId: business.id,
    phone: newPhone("+1556"),
    name: personName(),
    address: `${between(random, 1, 9999)} ${pick(random, streets)}, ${pick(random, cities)}`,
  }));
  const jobTypes = jobTypeList.map((type, sort) => ({
    id: newId(),
    businessId: business.id,
    ...type,
    sort,
  }));
  const place = { business, owner, customers, jobTypes };

  plan.businesses.push(business);
  plan.users.push(...people);
  plan.memberships.push(
    ...people.map((person, i) => ({
      id: newId(),
      businessId: business.id,
      userId: person.id,
      role: i === 0 ? "owner" : "tech",
    })),
  );
  plan.customers.push(...customers);
  plan.jobTypes.push(...jobTypes);
  for (const tech of techs) plan.jobs.push(...techJobs(tools, place, tech));
}

/**
 * Makes the seed plan. `now` sets "this month" and "last month" (UTC).
 * @param {{ users: number, runId: string, randomSeed: number, now?: Date }} options
 */
export function makeSeedPlan({ users, runId, randomSeed, now = new Date() }) {
  checkUsers(users);
  // The run id is mixed in, so two runs on one database don't share ids.
  const random = seededRandom((hashText(String(runId)) ^ randomSeed) >>> 0);
  const tools = makeTools(random, now, runId);
  const plan = {
    runId,
    businesses: [],
    users: [],
    memberships: [],
    customers: [],
    jobTypes: [],
    jobs: [],
  };
  for (const [index, size] of businessSizes(users, random).entries()) {
    addBusiness(plan, tools, `Load test ${runId} #${index + 1}`, size);
  }
  return plan;
}
