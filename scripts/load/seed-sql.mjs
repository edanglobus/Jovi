// Writes a seed plan as one SQL transaction that only adds rows (spec B180). Piped to psql.
// Businesses go through identity.create_business and money through ledger.record_job_close, the
// same SQL the API runs. Jobs are inserted as they are, because create_job refuses past times.
import { activeStatuses } from "./seed-plan.mjs";

/** A SQL text value: quotes doubled, null stays null. */
export function quote(value) {
  if (value === null || value === undefined) return "null";
  return `'${String(value).replaceAll("'", "''")}'`;
}

const uuid = (value) =>
  value === null || value === undefined ? "null::uuid" : `${quote(value)}::uuid`;
const time = (value) => (value === null ? "null::timestamptz" : `${quote(value)}::timestamptz`);
const int = (value) => {
  if (value === null || value === undefined) return "null";
  if (!Number.isInteger(value)) throw new Error(`Not a whole number: ${value}`);
  return String(value);
};

/** Runs `fn` as this person, so auth.uid() in functions and triggers is them (for this transaction). */
const actAs = (userId) =>
  `select set_config('request.jwt.claims', ${quote(JSON.stringify({ sub: userId, role: "authenticated" }))}, true);`;

/** Multi-row insert, in chunks so one statement stays small. */
function insertRows(head, rows, chunk = 500) {
  const parts = [];
  for (let i = 0; i < rows.length; i += chunk) {
    parts.push(`${head} values\n  ${rows.slice(i, i + chunk).join(",\n  ")};`);
  }
  return parts;
}

/**
 * Shares of a done job (no parts), the same split as splitJob in apps/api ledger split.ts: the
 * tech's part rounds toward zero, so a leftover cent goes to the business. TS, so copied here.
 */
export function closeMoney(job, techPercent) {
  const size = job.amountCents;
  const techShare =
    Math.floor(size / 100) * techPercent + Math.floor(((size % 100) * techPercent) / 100);
  const businessShare = job.amountCents - techShare;
  // Cash in the tech's hand: the tech owes the business its share. Otherwise the business owes.
  const paidTo = job.paymentMethod === "cash" ? "tech" : "business";
  return {
    paidTo,
    techShare,
    businessShare,
    balanceChange: paidTo === "tech" ? -businessShare : techShare,
  };
}

/** @param {ReturnType<import("./seed-plan.mjs").makeSeedPlan>} plan */
export function planToSql(plan) {
  const out = ["begin;", "set local statement_timeout = 0;"];
  // A create_business answer other than created stops the seed with the answer in the error.
  out.push("create temp table seed_outcomes (outcome text not null check (outcome = 'created'));");

  out.push(
    ...insertRows(
      "insert into auth.users (id, phone, phone_confirmed_at)",
      // Supabase keeps auth phones without the plus.
      plan.users.map((u) => `(${uuid(u.id)}, ${quote(u.phone.replace(/^\+/, ""))}, now())`),
    ),
    ...insertRows(
      "insert into identity.users (id, phone, name)",
      plan.users.map((u) => `(${uuid(u.id)}, ${quote(u.phone)}, ${quote(u.name)})`),
    ),
  );

  const jobCount = new Map();
  for (const job of plan.jobs)
    jobCount.set(job.customerId, (jobCount.get(job.customerId) ?? 0) + 1);

  for (const business of plan.businesses) {
    const members = plan.memberships.filter((m) => m.businessId === business.id);
    const owner = members.find((m) => m.role === "owner");
    const techs = members.filter((m) => m.role === "tech");
    const jobs = plan.jobs.filter((j) => j.businessId === business.id);

    out.push(
      actAs(owner.userId),
      `insert into pg_temp.seed_outcomes select identity.create_business(${uuid(business.id)}, ${quote(business.name)}, ${quote(business.timeZone)}, ${int(business.techPercent)}::smallint) ->> 'outcome';`,
      `insert into identity.memberships (id, business_id, user_id, role_id)
  select v.id, v.business_id, v.user_id, r.id
    from (values ${techs.map((t) => `(${uuid(t.id)}, ${uuid(business.id)}, ${uuid(t.userId)})`).join(", ")}) v(id, business_id, user_id)
    join identity.roles r on r.business_id = v.business_id and r.key = 'technician';`,
      ...insertRows(
        "insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes, sort, trade_pack)",
        plan.jobTypes
          .filter((t) => t.businessId === business.id)
          .map(
            (t) =>
              `(${uuid(t.id)}, ${uuid(business.id)}, ${quote(t.key)}, ${quote(t.name)}, ${quote(t.icon)}, ${int(t.durationMinutes)}, ${int(t.sort)}, 'locksmith')`,
          ),
      ),
      ...insertRows(
        "insert into customers.customers (id, business_id, phone, name, last_address, job_count)",
        plan.customers
          .filter((c) => c.businessId === business.id)
          .map(
            (c) =>
              `(${uuid(c.id)}, ${uuid(business.id)}, ${quote(c.phone)}, ${quote(c.name)}, ${quote(c.address)}, ${int(jobCount.get(c.id) ?? 0)})`,
          ),
      ),
      ...insertRows(
        `insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, address,
  scheduled_at, urgent, quoted_price_cents, created_by, created_at, status_changed_at, tech_id,
  accepted_at, amount_cents, payment_method, paid_to, tech_percent, tech_share_cents,
  business_share_cents, closed_at, closed_by, cancel_reason)`,
        jobs.map((job) => jobRow(job, business)),
      ),
    );

    const offered = jobs.filter((j) => j.status === "offered");
    if (offered.length > 0) {
      out.push(
        ...insertRows(
          "insert into dispatch.job_offers (business_id, job_id, tech_id, sent_by, sent_at)",
          offered.map(
            (j) =>
              `(${uuid(business.id)}, ${uuid(j.id)}, ${uuid(j.techId)}, ${uuid(owner.userId)}, ${time(j.createdAt)})`,
          ),
        ),
      );
    }

    // Each tech closes their own done jobs: the ledger row is made by the close path's function.
    for (const tech of techs) {
      const done = jobs.filter((j) => j.status === "done" && j.techId === tech.userId);
      if (done.length === 0) continue;
      const moves = done.map(
        (j) =>
          `(${uuid(business.id)}, ${uuid(tech.userId)}, ${uuid(j.id)}, ${closeMoney(j, business.techPercent).balanceChange}::bigint)`,
      );
      out.push(
        actAs(tech.userId),
        `select count(ledger.record_job_close(v.business_id, v.tech_id, v.job_id, v.cents) is null)
  from (values ${moves.join(", ")}) v(business_id, tech_id, job_id, cents);`,
      );
    }
  }
  out.push("commit;");
  return `${out.join("\n")}\n`;
}

/** The close columns: money for a done job, nulls otherwise. */
function moneyColumns(job, business) {
  if (job.status !== "done") {
    return ["null::bigint", "null", "null", "null::smallint", "null::bigint", "null::bigint"];
  }
  const money = closeMoney(job, business.techPercent);
  return [
    `${int(job.amountCents)}::bigint`,
    quote(job.paymentMethod),
    quote(money.paidTo),
    `${int(business.techPercent)}::smallint`,
    `${int(money.techShare)}::bigint`,
    `${int(money.businessShare)}::bigint`,
  ];
}

const closers = { done: (job) => job.techId, canceled: (job) => job.createdBy };

function jobRow(job, business) {
  const taken = activeStatuses.includes(job.status) || job.acceptedAt !== null;
  const closedBy = closers[job.status]?.(job) ?? null;
  return `(${[
    uuid(job.id),
    uuid(job.businessId),
    uuid(job.customerId),
    uuid(job.jobTypeId),
    quote(job.status),
    quote(job.address),
    time(job.scheduledAt),
    String(job.urgent === true),
    int(job.amountCents),
    uuid(job.createdBy),
    time(job.createdAt),
    time(job.closedAt ?? job.acceptedAt ?? job.createdAt),
    uuid(taken ? job.techId : null),
    time(taken ? job.acceptedAt : null),
    ...moneyColumns(job, business),
    time(job.closedAt),
    uuid(closedBy),
    quote(job.status === "canceled" ? "Customer canceled" : null),
  ].join(", ")})`;
}
