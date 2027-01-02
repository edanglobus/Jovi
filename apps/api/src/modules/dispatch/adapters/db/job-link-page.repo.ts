// Postgres side of JobLinkPageRepo: job_link_page and the presses of the page, all in dispatch
// (migrations 20261227120000, 20261227160000, 20261228150000 and 20261230140000). All run with no
// caller.
import {
  activeJobStatuses,
  type Cents,
  customFieldListSchema,
  jobContactSchema,
  moneyParties,
  paymentMethods,
  saidLength,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import { closeMoneyJson, closeViewAnswer } from "../../../jobs";
import {
  type ClosedMoney,
  type HeldJob,
  type JobLinkPageRepo,
  type LinkPageView,
  linkPageStates,
} from "../../application/ports";
import { factsFields, factsOf } from "./job-links.repo";

const heldJob = z
  .object({
    status: z.enum(activeJobStatuses),
    customer: jobContactSchema,
    address: z.string(),
    notes: z.string().nullable(),
    fields: customFieldListSchema,
    quoted_price_cents: z.int().nullable(),
    tax_basis_points: z.int().nullable(),
    start_tax_basis_points: z.int().nullable(),
    share_changed: z.boolean(),
  })
  .transform(
    ({
      quoted_price_cents: price,
      tax_basis_points: tax,
      start_tax_basis_points: startTax,
      share_changed: changed,
      ...job
    }): HeldJob => ({
      ...job,
      quotedPriceCents: price as Cents | null,
      taxBasisPoints: tax,
      startTaxBasisPoints: startTax,
      shareChanged: changed,
    }),
  );

const closedMoney = z
  .object({
    closed_at: utcTime,
    amount_cents: z.int(),
    tax_basis_points: z.int().nullable(),
    tax_cents: z.int(),
    payment_method: z.enum(paymentMethods),
    paid_to: z.enum(moneyParties),
    tech_parts_cents: z.int(),
    tech_percent: z.int(),
    tech_share_cents: z.int(),
    balance_change_cents: z.int(),
    name: z.string().nullable(),
    time_zone: z.string(),
  })
  .transform(
    (m): ClosedMoney => ({
      closedAt: m.closed_at,
      amountCents: m.amount_cents as Cents,
      taxBasisPoints: m.tax_basis_points,
      taxCents: m.tax_cents as Cents,
      paymentMethod: m.payment_method,
      paidTo: m.paid_to,
      techPartsCents: m.tech_parts_cents as Cents,
      techPercent: m.tech_percent,
      techShareCents: m.tech_share_cents as Cents,
      balanceChangeCents: m.balance_change_cents as Cents,
      name: m.name,
      timeZone: m.time_zone,
    }),
  );

const pageAnswer = z
  .object({
    state: z.enum(linkPageStates),
    business_id: z.uuid().nullable(),
    business: z.object({ name: z.string(), phone: z.string().nullable() }).nullable(),
    logo_id: z.uuid().nullable(),
    facts: factsFields
      .extend({
        duration_minutes: z.int(),
        // Left out by a database from before B1024.
        usual_minutes: z.int().optional(),
        tech_percent: z.int(),
        name: z.string().nullable(),
      })
      .transform((f) => ({
        ...factsOf(f),
        saidMinutes: saidLength(f.duration_minutes, f.usual_minutes),
        techPercent: f.tech_percent,
        name: f.name,
      }))
      .nullable(),
    job: heldJob.nullable(),
    money: closedMoney.nullable(),
    // Left out by a database from before B661.
    in_business: z.string().nullish(),
    was_taken: z.boolean(),
    tries_left: z.int().nullable(),
  })
  .transform(
    (a): LinkPageView => ({
      state: a.state,
      business:
        a.business && a.business_id
          ? { id: a.business_id, ...a.business, logoId: a.logo_id }
          : null,
      facts: a.facts,
      job: a.job,
      money: a.money,
      inBusiness: a.in_business ?? null,
      wasTaken: a.was_taken,
      triesLeft: a.tries_left,
    }),
  );

/** What dispatch.close_view_job_link adds to the view; null when the state speaks for itself. */
const closeAnswer = z.object({ close: closeViewAnswer.nullable() });

export function createJobLinkPageRepo(db: Db): JobLinkPageRepo {
  const viewOf = (sql: string, params: (string | null)[]) =>
    db.asSystem(async (query) => {
      const [row] = await query<{ answer: unknown }>(`select ${sql} as answer`, params);
      return pageAnswer.parse(row?.answer);
    });
  return {
    show: (tokenHash, cookieHash) =>
      viewOf("dispatch.job_link_page(decode($1, 'hex'), decode($2, 'hex'))", [
        tokenHash,
        cookieHash,
      ]),
    accept: (tokenHash, cookieHash, digits) =>
      viewOf("dispatch.accept_job_link(decode($1, 'hex'), decode($2, 'hex'), $3)", [
        tokenHash,
        cookieHash,
        digits,
      ]),
    decline: (tokenHash) => viewOf("dispatch.decline_job_link(decode($1, 'hex'))", [tokenHash]),
    ask: (tokenHash, cookieHash, { name, phone }) =>
      viewOf("dispatch.ask_for_job(decode($1, 'hex'), decode($2, 'hex'), $3, $4)", [
        tokenHash,
        cookieHash,
        name,
        phone,
      ]),
    withdraw: (tokenHash, cookieHash) =>
      viewOf("dispatch.withdraw_ask(decode($1, 'hex'), decode($2, 'hex'))", [
        tokenHash,
        cookieHash,
      ]),
    move: (tokenHash, cookieHash, status) =>
      viewOf("dispatch.move_job_link(decode($1, 'hex'), decode($2, 'hex'), $3)", [
        tokenHash,
        cookieHash,
        status,
      ]),
    giveBack: (tokenHash, cookieHash, reason) =>
      viewOf("dispatch.give_back_job_link(decode($1, 'hex'), decode($2, 'hex'), $3)", [
        tokenHash,
        cookieHash,
        reason,
      ]),
    close: (tokenHash, cookieHash, decide) =>
      db.asSystem(async (query) => {
        const [read] = await query<{ answer: unknown }>(
          "select dispatch.close_view_job_link(decode($1, 'hex'), decode($2, 'hex')) as answer",
          [tokenHash, cookieHash],
        );
        const view = pageAnswer.parse(read?.answer);
        const { close } = closeAnswer.parse(read?.answer);
        if (!view.job || close?.outcome !== "ready") return view;
        const money = decide(view.job, close.view);
        if (!money) return view;
        const [saved] = await query<{ answer: unknown }>(
          "select dispatch.close_job_link(decode($1, 'hex'), decode($2, 'hex'), $3::text::jsonb) as answer",
          [tokenHash, cookieHash, closeMoneyJson(money)],
        );
        return pageAnswer.parse(saved?.answer);
      }),
  };
}
