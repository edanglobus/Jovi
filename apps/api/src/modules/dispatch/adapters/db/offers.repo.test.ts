import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createOffersRepo } from "./offers.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000f1";
// Postgres writes timestamptz in jsonb with an offset and microseconds.
const SENT = "2026-12-14T00:20:00.123456+00:00";

const savedJob = {
  id: JOB,
  number: 1042,
  business_id: BUSINESS,
  customer_id: CARLA,
  job_type_id: TYPE,
  status: "accepted",
  tech_id: ANN,
  address: "1 Main St",
  scheduled_at: null,
  urgent: false,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: null,
  custom_fields: {},
  created_at: SENT,
  stuck: false,
  duration_minutes: 60,
};

const repoAnswering = (answer: unknown) => {
  const db = createFakeDb(() => [{ answer }]);
  return { repo: createOffersRepo(db), db };
};

describe("offers repo", () => {
  it("given a send that answers sent, when it runs, then OffersSent is written with add_event as the caller, after send_offers; a refused send writes nothing (B76)", async () => {
    const sent = repoAnswering({
      outcome: "sent",
      job: { ...savedJob, status: "offered", tech_id: null },
      offers: [],
      asked_tech_ids: [],
      skipped: [],
    });
    const refused = repoAnswering({ outcome: "not_open" });

    await sent.repo.send(OLIVE, BUSINESS, JOB, null, null, null);
    await refused.repo.send(OLIVE, BUSINESS, JOB, null, null, null);

    expect(sent.db.calls.map((call) => call.userId)).toEqual([OLIVE, OLIVE]);
    expect(sent.db.calls[1]?.text).toContain("add_event");
    expect(sent.db.calls[1]?.params.slice(0, 2)).toEqual([BUSINESS, "OffersSent"]);
    expect(String(JSON.stringify(sent.db.calls[1]?.params[3]))).toContain(JOB);
    expect(refused.db.calls.some((call) => call.text.includes("add_event"))).toBe(false);
  });

  it("given a send to all, when it runs, then send_offers gets a null list as the caller and offers map to ISO times", async () => {
    const { repo, db } = repoAnswering({
      outcome: "sent",
      job: { ...savedJob, status: "offered", tech_id: null },
      offers: [{ tech_id: ANN, sent_at: SENT, state: "declined" }],
      asked_tech_ids: [],
      skipped: [],
    });
    const answer = await repo.send(OLIVE, BUSINESS, JOB, null, null, null);
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, JOB, null, null] });
    expect(db.calls[0]?.text).toContain("dispatch.send_offers($1, $2, $3::uuid[], $4)");
    expect(answer).toMatchObject({
      outcome: "sent",
      job: { status: "offered", techId: null, createdAt: "2026-12-14T00:20:00.123Z" },
      offers: [{ techId: ANN, sentAt: "2026-12-14T00:20:00.123Z", state: "declined" }],
    });
  });

  it("given a send with only, when it runs, then only is passed on and the asked and skipped techs come back (B501)", async () => {
    const { repo, db } = repoAnswering({
      outcome: "sent",
      job: { ...savedJob, status: "offered", tech_id: null },
      offers: [],
      asked_tech_ids: [ANN],
      skipped: [{ tech_id: OLIVE, reason: "busy" }],
    });
    const answer = await repo.send(OLIVE, BUSINESS, JOB, [ANN, OLIVE], "free", null);
    expect(db.calls[0]?.params).toEqual([BUSINESS, JOB, [ANN, OLIVE], "free"]);
    expect(answer).toMatchObject({
      askedTechIds: [ANN],
      skipped: [{ techId: OLIVE, reason: "busy" }],
    });
  });

  it("given bad techs, when a send runs, then their ids come back", async () => {
    const { repo } = repoAnswering({ outcome: "bad_techs", tech_ids: [ANN] });
    expect(await repo.send(OLIVE, BUSINESS, JOB, [ANN], null, null)).toEqual({
      outcome: "bad_techs",
      techIds: [ANN],
    });
  });

  it("given an offer, when the tech reads it, then only the safe fields are mapped", async () => {
    const { repo, db } = repoAnswering({
      outcome: "found",
      offer: {
        job_id: JOB,
        business_id: BUSINESS,
        job_type: { name: "Car lockout", icon: "car" },
        urgent: true,
        scheduled_at: SENT,
        sent_at: SENT,
        state: "open",
        area: "Brooklyn",
      },
    });
    expect(await repo.view(ANN, BUSINESS, JOB)).toEqual({
      outcome: "found",
      offer: {
        jobId: JOB,
        businessId: BUSINESS,
        jobType: { name: "Car lockout", icon: "car" },
        urgent: true,
        scheduledAt: "2026-12-14T00:20:00.123Z",
        sentAt: "2026-12-14T00:20:00.123Z",
        state: "open",
        area: "Brooklyn",
        money: null,
      },
    });
    expect(db.calls[0]?.text).toContain("dispatch.offer_view($1, $2)");
  });

  it("given an offer of a job the owner canceled (B66), when the tech reads it, then its state is canceled", async () => {
    const { repo } = repoAnswering({
      outcome: "found",
      offer: {
        job_id: JOB,
        business_id: BUSINESS,
        job_type: { name: "Car lockout", icon: "car" },
        urgent: false,
        scheduled_at: null,
        sent_at: SENT,
        state: "canceled",
        area: null,
      },
    });
    expect(await repo.view(ANN, BUSINESS, JOB)).toMatchObject({
      outcome: "found",
      offer: { state: "canceled" },
    });
  });

  it("given open offers, when the tech lists them, then the caller's list is mapped", async () => {
    const { repo, db } = repoAnswering([
      {
        job_id: JOB,
        business_id: BUSINESS,
        job_type: { name: "Car lockout", icon: "car" },
        urgent: false,
        scheduled_at: null,
        sent_at: SENT,
        state: "open",
        area: null,
      },
    ]);
    expect(await repo.listOpen(ANN)).toEqual([
      {
        jobId: JOB,
        businessId: BUSINESS,
        jobType: { name: "Car lockout", icon: "car" },
        urgent: false,
        scheduledAt: null,
        sentAt: "2026-12-14T00:20:00.123Z",
        state: "open",
        area: null,
        money: null,
      },
    ]);
    expect(db.calls[0]?.text).toContain("dispatch.my_open_offers()");
    expect(db.calls[0]?.params).toEqual([]);
  });

  it("given an accept, assign and decline, when they run, then each calls its function and maps the answer", async () => {
    const accepted = repoAnswering({
      outcome: "accepted",
      job: savedJob,
      customer: { name: null, phone: "+15551112222" },
    });
    expect(await accepted.repo.accept(ANN, BUSINESS, JOB)).toMatchObject({
      outcome: "accepted",
      job: { techId: ANN },
      customer: { name: null, phone: "+15551112222" },
    });
    expect(accepted.db.calls[0]?.text).toContain("dispatch.accept_offer($1, $2)");

    const assigned = repoAnswering({ outcome: "assigned", job: savedJob, tech_notified: true });
    expect(await assigned.repo.assign(OLIVE, BUSINESS, JOB, ANN, false)).toMatchObject({
      outcome: "assigned",
    });
    expect(assigned.db.calls[0]?.text).toContain("dispatch.assign_job($1, $2, $3, $4)");
    expect(assigned.db.calls[0]?.params).toEqual([BUSINESS, JOB, ANN, false]);

    const busy = repoAnswering({ outcome: "tech_busy", busy_job_ids: [JOB] });
    expect(await busy.repo.assign(OLIVE, BUSINESS, JOB, ANN, false)).toEqual({
      outcome: "tech_busy",
      busyJobIds: [JOB],
    });

    const declined = repoAnswering({ outcome: "answered" });
    expect(await declined.repo.decline(ANN, BUSINESS, JOB)).toEqual({ outcome: "answered" });
  });

  it("given an answer outside the shape, when it is parsed, then it throws", async () => {
    const { repo } = repoAnswering({ outcome: "sent" });
    await expect(repo.send(OLIVE, BUSINESS, JOB, null, null, null)).rejects.toThrow();
  });
});
