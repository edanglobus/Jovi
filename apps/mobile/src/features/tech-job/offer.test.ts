// Spec: agent-os/specs/2026-12-14-1520-tech-job-screens (offer card, accept, pass, gone offers)
import {
  createApiClient,
  listNotifications,
  type Notification,
  type OfferView,
  valueOrThrow,
} from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import {
  acceptOutcome,
  acceptsJobs,
  afterAccept,
  afterDecline,
  declineOutcome,
  offerCard,
  offerMeta,
  offerMiles,
  offerRows,
  offlineText,
} from "./offer";
import type { PermissionStatus, PhoneLocation } from "./status-point";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const JOB_2 = "0193b6a0-7c00-7000-8000-0000000000c2";

const offer: OfferView = {
  jobId: JOB,
  businessId: BUSINESS,
  jobType: { name: "Car lockout", icon: "car" },
  urgent: true,
  scheduledAt: null,
  sentAt: "2026-12-14T15:00:00.000Z",
  state: "open",
  area: null,
};
const zone = { locale: "en-US", timeZone: "America/New_York" };

describe("offerCard", () => {
  it("Given an open offer for now, when the card shows, then it shows job type, urgency and Now, and has no address or phone", () => {
    const card = offerCard(offer, zone);
    expect(card).toEqual({
      kind: "open",
      jobType: "Car lockout",
      urgent: true,
      when: null,
      area: null,
      miles: null,
    });
    expect(JSON.stringify(card)).not.toMatch(/address|phone/i);
  });

  it("Given a scheduled offer, when the card shows, then the time shows in the given time zone", () => {
    const card = offerCard({ ...offer, scheduledAt: "2026-12-15T19:30:00.000Z" }, zone);
    expect(card).toMatchObject({
      kind: "open",
      when: expect.stringMatching(/^Dec 15, 2026, 2:30\sPM$/),
    });
  });

  it.each(["taken", "declined", "canceled"] as const)(
    "Given an offer that is %s, when it opens, then it is gone with no Accept",
    (state) => {
      expect(offerCard({ ...offer, state }, zone)).toEqual({ kind: "gone" });
    },
  );

  it("Given an offer the tech accepted, when it opens, then it goes to the job screen", () => {
    expect(offerCard({ ...offer, state: "accepted" }, zone)).toEqual({ kind: "accepted" });
  });

  // Spec: agent-os/specs/2026-12-23-0005-tech-job-details (B369)
  it("Given an offer that isn't accepted, when its card is built, then it has no price, notes or custom fields, even if an answer carried them", () => {
    const carried = {
      ...offer,
      quotedPriceCents: 18550,
      notes: "Gate code 4411",
      customFields: { make: "Honda" },
      customFieldList: [{ key: "make", label: "Car make", value: "Honda" }],
    };

    const cards = (["open", "taken", "declined", "canceled"] as const).map((state) =>
      offerCard({ ...carried, state }, zone),
    );

    expect(JSON.stringify(cards)).not.toMatch(/18550|185\.50|4411|Honda|price|notes|customField/i);
  });
});

describe("acceptOutcome", () => {
  it("Given the tech won, when the answer comes back, then the outcome is accepted", () => {
    expect(acceptOutcome({ ok: true, value: {} })).toEqual({ kind: "accepted" });
  });

  it("Given someone else accepted first (409 job_taken), when the answer comes back, then the outcome is taken", () => {
    const error = { code: "job_taken", message: "Taken" };
    expect(acceptOutcome({ ok: false, status: 409, error })).toEqual({ kind: "taken" });
  });

  it("Given the offer is gone (404), when the answer comes back, then the outcome is gone", () => {
    const error = { code: "not_found", message: "Not found" };
    expect(acceptOutcome({ ok: false, status: 404, error })).toEqual({ kind: "gone" });
  });

  // Spec: agent-os/specs/2026-12-14-2020-tech-offline (F15: accept never works offline)
  it("Given the network failed, when Accept answers, then the outcome says accepting needs a connection, nothing opens and nothing is kept", () => {
    const error = { code: "service_unavailable", message: "No connection" };
    expect(acceptOutcome({ ok: false, error })).toEqual({ kind: "accept_offline" });
    const step = afterAccept({ ok: false, error }, { name: "Lockout", icon: "key" });
    expect(step).toEqual({ outcome: { kind: "accept_offline" }, work: null, open: null });
  });

  it("Given an offline answer, when the offer screen shows it, then Accept gets the offers-paused text and Pass the plain offline text", () => {
    expect(offlineText({ kind: "accept_offline" })).toBe("techJob.acceptOffline");
    expect(offlineText({ kind: "offline" })).toBe("techJob.offline");
    expect(offlineText({ kind: "taken" })).toBeNull();
    expect(offlineText(null)).toBeNull();
  });

  it("Given another error, when the answer comes back, then it is kept for the message", () => {
    const error = { code: "internal_error", message: "Oops" };
    expect(acceptOutcome({ ok: false, status: 500, error })).toEqual({ kind: "failed", error });
  });
});

describe("declineOutcome", () => {
  it("Given Pass was sent, when it was declined or was already answered or gone, then the tech goes back", () => {
    expect(declineOutcome({ ok: true, value: undefined })).toEqual({ kind: "done" });
    const answered = { code: "offer_answered", message: "Answered" };
    expect(declineOutcome({ ok: false, status: 409, error: answered })).toEqual({ kind: "done" });
    const gone = { code: "not_found", message: "Not found" };
    expect(declineOutcome({ ok: false, status: 404, error: gone })).toEqual({ kind: "done" });
  });

  it("Given the network failed, when Pass was sent, then the outcome is offline and the tech stays", () => {
    const error = { code: "service_unavailable", message: "No connection" };
    expect(declineOutcome({ ok: false, error })).toEqual({ kind: "offline" });
  });
});

const note = (over: Partial<Notification>): Notification => ({
  id: "0193b6a0-7c00-7000-8000-0000000000d1",
  businessId: BUSINESS,
  category: "job_offer",
  jobId: JOB,
  createdAt: "2026-12-14T15:00:00.000Z",
  readAt: null,
  ...over,
});

describe("offerRows", () => {
  it("Given notifications, when the Today offers list is built, then it keeps one row per offered job, newest first, and drops other kinds", () => {
    const rows = offerRows([
      note({
        id: "0193b6a0-7c00-7000-8000-0000000000d3",
        jobId: JOB_2,
        createdAt: "2026-12-14T16:00:00.000Z",
      }),
      note({ id: "0193b6a0-7c00-7000-8000-0000000000d2", category: "job_changed" }),
      note({}),
      note({ id: "0193b6a0-7c00-7000-8000-0000000000d4" }),
      note({ id: "0193b6a0-7c00-7000-8000-0000000000d5", jobId: null }),
    ]);
    expect(rows).toEqual([
      { jobId: JOB_2, businessId: BUSINESS, sentAt: "2026-12-14T16:00:00.000Z" },
      { jobId: JOB, businessId: BUSINESS, sentAt: "2026-12-14T15:00:00.000Z" },
    ]);
  });

  // B511. Spec: agent-os/specs/2026-12-23-1150-unknown-notice
  it("Given a list with a job offer and an unknown kind, when Today lists the tech's offers, then the offer shows and the unknown kind makes no offer row", async () => {
    const row = { ...note({}), businessName: "Key Pro", jobTitle: "Lockout" };
    const listed = { ...row, jobNumber: null, amountCents: null, exportId: null, addedJob: null };
    const unknown = { ...listed, category: "brand_new", jobId: JOB_2 };
    const client = createApiClient({
      baseUrl: "https://api.test",
      fetch: async () =>
        new Response(JSON.stringify({ items: [unknown, listed], nextCursor: null })),
      getAccessToken: async () => "token-1",
      onUnauthorized: () => undefined,
      newId: () => JOB,
    });
    const { items } = valueOrThrow(await client.call(listNotifications, {}));

    const rows = offerRows(items);

    expect(rows).toEqual([{ jobId: JOB, businessId: BUSINESS, sentAt: row.createdAt }]);
  });

  it("Given no job offers, when the list is built, then it is empty", () => {
    expect(offerRows([])).toEqual([]);
  });
});

describe("afterAccept", () => {
  const job = {
    id: JOB,
    businessId: BUSINESS,
    customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
    jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
    status: "accepted" as const,
    techId: "0193b6a0-7c00-7000-8000-0000000000a1",
    address: "412 7th Ave, Brooklyn",
    scheduledAt: null,
    urgent: true,
    quotedPriceCents: null,
    leadSource: null,
    notes: null,
    customFields: {},
    createdAt: "2026-12-14T03:00:00.000Z",
    number: 1001,
    stuck: false,
    durationMinutes: 60,
  };

  it("Given the tech won, when Accept job answers, then the job screen opens with the address and the customer's name and phone", () => {
    const step = afterAccept(
      { ok: true, value: { job, customer: { name: "Maria", phone: "+15551112222" } } },
      offer.jobType,
    );
    expect(step.open).toBe("job");
    expect(step.work).toEqual({
      job,
      jobType: { name: "Car lockout", icon: "car" },
      // B367: the accept answer has no labels; empty until the work view is read.
      customFieldList: [],
      // B133: the accept answer has no email; null until the work view is read.
      customer: { name: "Maria", phone: "+15551112222", email: null },
    });
  });

  it("Given someone else was first (409 job_taken), when Accept job answers, then Job taken shows and no job screen opens", () => {
    const error = { code: "job_taken", message: "Taken" };
    expect(afterAccept({ ok: false, status: 409, error }, offer.jobType)).toEqual({
      outcome: { kind: "taken" },
      work: null,
      open: null,
    });
  });

  // Spec: agent-os/specs/2026-12-22-1130-offer-push-buttons (B361)
  it("Given an accept from the push (the offer was not read, so no job type), when it answers, then the job screen opens and loads its own data", () => {
    const customer = { name: "Maria", phone: "+15551112222" };

    const step = afterAccept({ ok: true, value: { job, customer } }, null);

    expect(step).toEqual({ outcome: { kind: "accepted" }, work: null, open: "job" });
  });
});

describe("afterDecline", () => {
  it("Given Pass was declined, when it answers, then the tech goes back", () => {
    expect(afterDecline({ ok: true, value: undefined }).goBack).toBe(true);
  });

  it("Given the network failed, when Pass answers, then the tech stays on the offer", () => {
    const error = { code: "service_unavailable", message: "No connection" };
    expect(afterDecline({ ok: false, error }).goBack).toBe(false);
  });
});

describe("acceptsJobs", () => {
  it("Given a person who accepts jobs in a business, when Today shows, then the offers list shows", () => {
    expect(acceptsJobs({ [BUSINESS]: ["job.accept", "job.update_status"] })).toBe(true);
  });

  it("Given an owner who doesn't accept jobs, when Today shows, then no offers list shows", () => {
    expect(acceptsJobs({ [BUSINESS]: ["job.create", "job.view_all"] })).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-15-1140-offer-area (Offer card)
const NEAR = { lat: 40.6935, lng: -73.9826 };

/** A phone whose location permission is `status`; records every ask and reading. */
function phoneWith(status: PermissionStatus, reading: () => Promise<typeof NEAR | null>) {
  const asked: string[] = [];
  const phone: PhoneLocation = {
    status: async () => status,
    ask: async () => {
      asked.push("ask");
      return status;
    },
    current: async () => {
      asked.push("current");
      return reading();
    },
  };
  return { phone, asked };
}

const openCard = (area: string | null, miles: number | null) =>
  offerCard({ ...offer, urgent: false, area }, zone, miles);

describe("offerMeta", () => {
  it('Given an open offer with area "Brooklyn", 2.5 mi and no time, when the card is built, then the meta line is "Brooklyn · 2.5 mi · Now"', () => {
    const card = openCard("Brooklyn", 2.5);

    const meta = card.kind === "open" ? offerMeta(card) : [];

    expect(meta.join(" · ")).toBe("Brooklyn · 2.5 mi · Now");
  });

  it("Given an open offer with no area and no distance, when the card is built, then the meta line is only the time", () => {
    const card = openCard(null, null);

    const meta = card.kind === "open" ? offerMeta(card) : [];

    expect(meta).toEqual(["Now"]);
  });
});

describe("offerMiles", () => {
  it.each(["denied", "undetermined", "unavailable"] as const)(
    "Given location not granted (%s), when the offer screen opens, then it does not ask for location and shows no distance",
    async (status) => {
      const { phone, asked } = phoneWith(status, async () => NEAR);
      const sent: unknown[] = [];
      const measure = async (from: unknown) => {
        sent.push(from);
        return { ok: true as const, value: { miles: 2.5 } };
      };

      const miles = await offerMiles(phone, measure);

      expect(miles).toBeNull();
      expect(asked).toEqual([]);
      expect(sent).toEqual([]);
      const card = openCard("Brooklyn", miles);
      expect(card.kind === "open" ? offerMeta(card) : []).toEqual(["Brooklyn", "Now"]);
    },
  );

  it("Given location granted, when the offer screen opens, then one reading is measured and the miles are shown", async () => {
    const { phone, asked } = phoneWith("granted", async () => NEAR);
    const sent: unknown[] = [];
    const measure = async (from: unknown) => {
      sent.push(from);
      return { ok: true as const, value: { miles: 2.5 } };
    };

    const miles = await offerMiles(phone, measure);

    expect(miles).toBe(2.5);
    expect(asked).toEqual(["current"]);
    expect(sent).toEqual([NEAR]);
  });

  it.each([
    [
      "the distance call fails",
      async () => ({ ok: false as const, status: 500, error: { code: "internal", message: "x" } }),
    ],
    [
      "the phone is offline",
      async () => ({
        ok: false as const,
        error: { code: "service_unavailable", message: "No connection" },
      }),
    ],
    [
      "the distance call throws",
      async () => {
        throw new Error("network");
      },
    ],
  ])(
    "Given %s, when the offer screen opens, then the card shows without distance and Accept still works",
    async (_name, measure) => {
      const { phone } = phoneWith("granted", async () => NEAR);

      const miles = await offerMiles(phone, measure);

      expect(miles).toBeNull();
      const card = openCard("Brooklyn", miles);
      expect(card.kind).toBe("open");
      expect(card.kind === "open" ? offerMeta(card) : []).toEqual(["Brooklyn", "Now"]);
      const accepted = afterAccept(
        {
          ok: true,
          value: { job: {} as never, customer: { name: "Carla", phone: "+15551112222" } },
        },
        offer.jobType,
      );
      expect(accepted.open).toBe("job");
    },
  );

  it.each([
    ["has no reading", async () => null],
    [
      "fails to read",
      async () => {
        throw new Error("no fix");
      },
    ],
  ])(
    "Given location granted but the phone %s, when the offer screen opens, then it shows no distance",
    async (_name, reading) => {
      const { phone } = phoneWith("granted", reading);
      const sent: unknown[] = [];
      const measure = async (from: unknown) => {
        sent.push(from);
        return { ok: true as const, value: { miles: 2.5 } };
      };

      const miles = await offerMiles(phone, measure);

      expect(miles).toBeNull();
      expect(sent).toEqual([]);
    },
  );

  it("Given the distance call throws, when the offer screen opens, then only the error's name is logged (never the point)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { phone } = phoneWith("granted", async () => NEAR);
    const measure = async () => {
      throw new TypeError(`network at ${NEAR.lat}`);
    };

    const miles = await offerMiles(phone, measure);

    expect(miles).toBeNull();
    expect(warn).toHaveBeenCalledWith("offer distance failed", "TypeError");
    expect(JSON.stringify(warn.mock.calls)).not.toContain(String(NEAR.lat));
    warn.mockRestore();
  });
});
