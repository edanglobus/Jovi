// Spec: agent-os/specs/2026-12-24-0643-phone-estimates, "Shared rules": the estimate's calls, and the two
// writes that read again first (B485). Assumed, from shape.md:
// - `estimateCalls(api, businessId)` has the web's names: `readEstimate(jobId)`, `createDraft(jobId, body, key)`,
//   `editDraft(seen, body)`, `sendDraft(seen, key)`, `resendEmail(id, key)`, `newVersion(id, key)`,
//   `decideByHand(id, decision, key)`; a failure throws `ApiFailure`
// - `saveDraftOver({ read, edit, from, body })` answers `{ kind: "saved", held }` or `{ kind: "changed" }`
// - `sendSeenDraft({ read, send, seen, keys })` answers `{ kind: "sent", held }` or `{ kind: "changed" }`
// - both answer `{ kind: "gone" }` when `read` gives null (refused, or the page was left)
import { beforeEach, describe, expect, it } from "vitest";
import { estimateOf } from "./estimate.fake";
import {
  type ApiClient,
  type ApiResult,
  actionKeys,
  type CallInput,
  checkEstimateForm,
  type Estimate,
  type EstimateForm,
  type EstimateFormBody,
  type editEstimate,
  estimateCalls,
  type RouteContract,
  saveDraftOver,
  sendSeenDraft,
} from "./index";

type Call = { id: string; input: Record<string, unknown> };
type Answer = ApiResult<{ estimate: Estimate }>;

const NEXT = "2026-12-22T19:00:00.000Z";
/** The body as the form gives it. */
function bodyOf(form: EstimateForm): EstimateFormBody {
  const checked = checkEstimateForm(form);
  if (!checked.ok) throw new Error("the form has a problem");
  return checked.body;
}
const body = bodyOf({
  lines: [{ text: "Rekey cylinder", quantity: "2", price: "$50.00" }],
  taxPercent: "8.25%",
  validDays: "30",
  note: "New note",
});

let saved: Estimate;
let calls: Call[];
/** A route whose answer gets lost (`lost`), or that answers another person's save first (`beaten`). */
let trouble: { id: string; how: "lost" | "beaten" } | null;

const ok = (estimate: Estimate): Answer => ({ ok: true, value: { estimate } });
const LOST: Answer = { ok: false, error: { code: "service_unavailable", message: "" } };
const CHANGED: Answer = {
  ok: false,
  status: 409,
  error: { code: "estimate_changed", message: "" },
};

const edited = (next: EstimateFormBody): Estimate => ({
  ...saved,
  ...next,
  lines: next.lines.map((line) => ({ ...line, totalCents: line.quantity * line.unitCents })),
  updatedAt: NEXT,
});
const savedByAnother = () => {
  saved = { ...edited({ ...body, note: "Their note" }), updatedAt: "2026-12-22T18:30:00.000Z" };
};

function answer(id: string, input: Record<string, unknown>): Answer {
  if (trouble?.id === id && trouble.how === "beaten") savedByAnother();
  if (id === "getJobEstimate") return ok(saved);
  const seenAt = (input.body as { updatedAt?: string }).updatedAt;
  if (seenAt !== saved.updatedAt) return CHANGED;
  if (id === "editEstimate") {
    const { note, ...rest } = input.body as CallInput<typeof editEstimate>["body"];
    saved = edited({ ...body, ...(rest as Partial<EstimateFormBody>), note: note ?? "" });
  }
  if (id === "sendEstimate") saved = { ...saved, status: "sent", sentAt: NEXT, updatedAt: NEXT };
  return ok(saved);
}

const api = {
  call: async (route: RouteContract, input: Record<string, unknown>) => {
    calls.push({ id: route.id, input });
    const given = answer(route.id, input);
    return trouble?.id === route.id && trouble.how === "lost" ? LOST : given;
  },
} as unknown as Pick<ApiClient, "call">;

function setUp() {
  const routes = estimateCalls(api, saved.businessId);
  const read = () => routes.readEstimate(saved.jobId);
  let made = 0;
  const keys = actionKeys(() => {
    made += 1;
    return `key-${made}`;
  });
  return {
    routes,
    save: (from: Estimate) => saveDraftOver({ read, edit: routes.editDraft, from, body }),
    send: (seen: Estimate) => sendSeenDraft({ read, send: routes.sendDraft, seen, keys }),
  };
}
const idsOf = () => calls.map(({ id }) => id);
const sentTo = (id: string) => calls.filter((one) => one.id === id).map(({ input }) => input);

beforeEach(() => {
  saved = estimateOf();
  calls = [];
  trouble = null;
});

describe("saving a draft over the one the person saw (B485)", () => {
  it("Given a saved draft nobody changed, when `saveDraftOver` runs, then it reads again, sends one `editEstimate` with the seen `updatedAt` and gives the answer", async () => {
    const from = saved;

    const result = await setUp().save(from);

    expect(idsOf()).toEqual(["getJobEstimate", "editEstimate"]);
    expect(sentTo("editEstimate")).toEqual([
      {
        params: { estimateId: from.id },
        body: { businessId: from.businessId, ...body, updatedAt: from.updatedAt },
      },
    ]);
    expect(result).toEqual({ kind: "saved", held: { newest: saved, previous: null } });
    expect(saved.updatedAt).toBe(NEXT);
  });

  it('Given someone else saved meanwhile, when `saveDraftOver` runs, then it answers "changed" and writes nothing', async () => {
    const from = saved;
    savedByAnother();

    const result = await setUp().save(from);

    expect(result).toEqual({ kind: "changed" });
    expect(idsOf()).toEqual(["getJobEstimate"]);
  });

  it('Given a 409 `estimate_changed`, when `saveDraftOver` runs, then it answers "changed" and theirs stays', async () => {
    const from = saved;
    trouble = { id: "editEstimate", how: "beaten" };

    const result = await setUp().save(from);

    expect(result).toEqual({ kind: "changed" });
    expect(sentTo("editEstimate")).toHaveLength(1);
    expect(saved.note).toBe("Their note");
  });

  it("Given a save that landed but whose answer got lost, when it runs again with the same body, then it counts as saved and sends nothing more", async () => {
    const from = saved;
    const { save } = setUp();
    trouble = { id: "editEstimate", how: "lost" };
    await expect(save(from)).rejects.toMatchObject({ code: "service_unavailable" });
    trouble = null;

    const again = await save(from);

    expect(again).toEqual({ kind: "saved", held: { newest: saved, previous: null } });
    expect(sentTo("editEstimate")).toHaveLength(1);
  });
});

describe("sending the draft the person saw (B485)", () => {
  it("Given a draft nobody changed, when `sendSeenDraft` runs, then it reads again and sends it once, with the seen `updatedAt` and a key", async () => {
    const seen = saved;

    const result = await setUp().send(seen);

    expect(idsOf()).toEqual(["getJobEstimate", "sendEstimate"]);
    expect(sentTo("sendEstimate")).toEqual([
      {
        params: { estimateId: seen.id },
        body: { businessId: seen.businessId, updatedAt: seen.updatedAt },
        idempotencyKey: "key-1",
      },
    ]);
    expect(result).toEqual({ kind: "sent", held: { newest: saved, previous: null } });
  });

  it('Given a send that landed but whose answer got lost, when `sendSeenDraft` runs again, then it answers "sent" and sends no second one', async () => {
    const seen = saved;
    const { send } = setUp();
    trouble = { id: "sendEstimate", how: "lost" };
    await expect(send(seen)).rejects.toMatchObject({ code: "service_unavailable" });
    trouble = null;

    const again = await send(seen);

    expect(again).toMatchObject({ kind: "sent", held: { newest: { status: "sent" } } });
    expect(sentTo("sendEstimate")).toHaveLength(1);
  });

  it('Given someone else sent or changed it, when `sendSeenDraft` runs for the first time, then it answers "changed" and sends nothing', async () => {
    const seen = saved;
    for (const meanwhile of [{ ...seen, status: "sent" as const, updatedAt: NEXT }, null]) {
      calls = [];
      if (meanwhile) saved = meanwhile;
      else savedByAnother();

      const result = await setUp().send(seen);

      expect(result).toEqual({ kind: "changed" });
      expect(sentTo("sendEstimate")).toEqual([]);
    }
  });
});

describe("the estimate's calls (B485)", () => {
  it("Given a version 2 draft, when `readEstimate` runs, then it gives the draft and the version it fixes; given no estimate, then neither", async () => {
    const first = estimateOf({ status: "sent" });
    const second = estimateOf({ version: 2, previousVersionId: first.id });
    const asked: Call[] = [];
    const reads = (newest: Estimate | null) =>
      estimateCalls(
        {
          call: async (route: RouteContract, input: Record<string, unknown>) => {
            asked.push({ id: route.id, input });
            if (route.id === "getEstimate") return ok(first);
            return newest
              ? ok(newest)
              : { ok: false, status: 404, error: { code: "not_found", message: "" } };
          },
        } as unknown as Pick<ApiClient, "call">,
        first.businessId,
      );

    const held = await reads(second).readEstimate(first.jobId);
    const none = await reads(null).readEstimate(first.jobId);

    expect(held).toEqual({ newest: second, previous: first });
    expect(none).toEqual({ newest: null, previous: null });
    expect(asked[1]).toEqual({
      id: "getEstimate",
      input: { params: { estimateId: first.id }, query: { businessId: first.businessId } },
    });
  });
});
