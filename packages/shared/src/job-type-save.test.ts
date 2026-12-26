// Specs: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552);
// agent-os/specs/2026-12-26-1635-phone-job-types-edit (B582), "Shared rules". What a save answers in words is
// a short code; the web's words for them are tested on the pages of setup and Settings.
import { describe, expect, it } from "vitest";
import {
  type ApiClient,
  addJobType,
  editJobType,
  type JobType,
  NOTHING_UNSURE,
  type SavedJobType,
  saveJobType,
  stopOffering,
  typedOf,
} from "./index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const REKEY: JobType = {
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  key: "rekey",
  name: "Rekey",
  icon: "key",
  durationMinutes: 30,
  priceMinCents: null,
  priceMaxCents: null,
  fields: [],
};

/** Saves a typed name and answers the body the API got. */
async function sentBody(name: string, saved: SavedJobType) {
  const bodies: unknown[] = [];
  const call = async (_route: unknown, input: { body: unknown }) => {
    bodies.push(input.body);
    return { ok: true, value: { jobType: REKEY } };
  };
  await saveJobType({
    api: { call } as unknown as Pick<ApiClient, "call">,
    businessId: BUSINESS,
    addKey: "key-1",
    saved,
    unsure: NOTHING_UNSURE,
    typed: { name, min: "", max: "", isOwnShare: false, percent: "" },
    readAgain: async () => null,
  });
  return bodies[0];
}

describe("saving a job type", () => {
  it("Given a job type name with a tab or half an emoji inside, when the app builds the body, then it is one clean line the contract accepts", async () => {
    const typed = "Safe\topening \ud83d";

    const added = await sentBody(typed, { jobType: null, percent: undefined });
    const edited = await sentBody(typed, { jobType: REKEY, percent: null });

    expect(added).toMatchObject({ name: "Safe opening" });
    expect(edited).toMatchObject({ name: "Safe opening" });
    expect(addJobType.body.safeParse(added).success).toBe(true);
    expect(editJobType.body.safeParse(edited).success).toBe(true);
  });
});

it("Given an old saved name with a tab, when only the share is changed, then the name is not sent", async () => {
  const sent: string[] = [];
  const call = async ({ id }: { id: string }) => {
    sent.push(id);
    return { ok: true, value: {} };
  };
  const saved = { jobType: { ...REKEY, name: "Safe\topening" }, percent: null };

  await saveJobType({
    api: { call } as unknown as Pick<ApiClient, "call">,
    businessId: BUSINESS,
    addKey: "key-1",
    saved,
    unsure: NOTHING_UNSURE,
    typed: { ...typedOf(saved), isOwnShare: true, percent: "40%" },
    readAgain: async () => null,
  });

  expect(sent).toEqual(["setJobTypePercent"]);
});

type Answer = { ok: false; status?: number; isUnsent?: true; error: { code: string } };
const refused = (code: string, more: Partial<Answer> = {}): Answer => ({
  ok: false,
  error: { code },
  ...more,
});
/** The client never sent it: no session, or its own check failed. */
const UNSENT = refused("service_unavailable", { isUnsent: true });
const OWN_CHECK = refused("validation_failed");
const LOST = [
  ["no answer", refused("service_unavailable")],
  ["a 2xx that can't be read", refused("internal_error", { status: 200 })],
] as const;

/** Rekey is saved with no price and no own share; the API answers by route. */
async function save(
  typed: { name?: string; isOwnShare?: boolean; percent?: string },
  answers: { edit?: Answer; share?: Answer },
  unsure = NOTHING_UNSURE,
) {
  const sent: string[] = [];
  const call = async ({ id }: { id: string }) => {
    sent.push(id);
    const refusal = id === "editJobType" ? answers.edit : answers.share;
    const jobType = { ...REKEY, name: typed.name ?? REKEY.name };
    return refusal ?? { ok: true, value: { jobType, percent: {} } };
  };
  const result = await saveJobType({
    api: { call } as unknown as Pick<ApiClient, "call">,
    businessId: BUSINESS,
    addKey: "key-1",
    saved: { jobType: REKEY, percent: null },
    unsure,
    typed: { name: "Rekey", min: "", max: "", isOwnShare: false, percent: "", ...typed },
    readAgain: async () => [REKEY],
  });
  return { ...result, sent };
}
const NAME = { name: "Rekeying" };
const SHARE = { isOwnShare: true, percent: "40%" };

describe("a save that didn't work, and what may be saved all the same (B582)", () => {
  it("Given an edit the client never sent (`isUnsent`), then it says it didn't save, not to check the connection, and nothing is unsure", async () => {
    const { end, unsure, wrote } = await save(NAME, { edit: UNSENT });
    const next = await save({}, {}, unsure);

    expect(end).toEqual({ kind: "failed", line: "saveFailed" });
    expect(unsure).toEqual(NOTHING_UNSURE);
    expect(wrote).toBe(false);
    // Back to the saved name: there is nothing to send again.
    expect(next.sent).toEqual([]);
  });

  it("Given a share the client never sent (`isUnsent`), then it says the share didn't save, never that it may have been saved", async () => {
    const alone = await save(SHARE, { share: UNSENT });
    const afterEdit = await save({ ...NAME, ...SHARE }, { share: UNSENT });

    expect(alone.end).toEqual({ kind: "failed", line: "saveFailed" });
    expect(afterEdit.end).toEqual({ kind: "failed", line: "editSavedShareNot" });
    expect([alone.unsure, afterEdit.unsure]).toEqual([NOTHING_UNSURE, NOTHING_UNSURE]);
  });

  it("Given the client's own `validation_failed`, then nothing is unsure", async () => {
    const edit = await save(NAME, { edit: OWN_CHECK });
    const share = await save(SHARE, { share: OWN_CHECK });

    expect([edit.unsure, share.unsure]).toEqual([NOTHING_UNSURE, NOTHING_UNSURE]);
    expect([edit.end, share.end]).toEqual([
      { kind: "failed", line: "saveFailed" },
      { kind: "failed", line: "saveFailed" },
    ]);
  });

  it("Given someone else signed in while the name was saved, then the share is not sent and the end says so", async () => {
    const sent: string[] = [];
    let isSamePerson = true;
    const call = async ({ id }: { id: string }) => {
      sent.push(id);
      isSamePerson = false;
      return { ok: true, value: { jobType: { ...REKEY, ...NAME } } };
    };

    const { end, unsure, wrote } = await saveJobType({
      api: { call } as unknown as Pick<ApiClient, "call">,
      businessId: BUSINESS,
      addKey: "key-1",
      saved: { jobType: REKEY, percent: null },
      unsure: NOTHING_UNSURE,
      typed: { min: "", max: "", ...NAME, ...SHARE },
      readAgain: async () => [REKEY],
      isSamePerson: () => isSamePerson,
    });

    expect(sent).toEqual(["editJobType"]);
    expect(end).toEqual({ kind: "failed", line: "editSavedShareNot" });
    expect([unsure, wrote]).toEqual([NOTHING_UNSURE, true]);
  });

  it("Given someone else signed in while the list was read again, then the edit is not sent a second time", async () => {
    const sent: string[] = [];
    let isSamePerson = true;
    const call = async ({ id }: { id: string }) => {
      sent.push(id);
      return refused("not_found", { status: 404 });
    };
    const tried = { name: "Rekeying", priceMinCents: null, priceMaxCents: null };

    const { end } = await saveJobType({
      api: { call } as unknown as Pick<ApiClient, "call">,
      businessId: BUSINESS,
      addKey: "key-1",
      saved: { jobType: REKEY, percent: null },
      unsure: { edits: [tried], share: false },
      typed: { name: "Rekey locks", min: "", max: "", isOwnShare: false, percent: "" },
      readAgain: async () => {
        isSamePerson = false;
        // Their own lost try is live.
        return [{ ...REKEY, ...tried }];
      },
      isSamePerson: () => isSamePerson,
    });

    expect(sent).toEqual(["editJobType"]);
    expect(end).toEqual({ kind: "failed", line: "changed", isOver: true });
  });

  it.each(LOST)(
    "Given no answer or a 2xx that can't be read, then it is unsure and says to check the connection (%s)",
    async (_how, answer) => {
      const edit = await save(NAME, { edit: answer });
      const share = await save(SHARE, { share: answer });

      expect(edit.end).toEqual({ kind: "failed", line: "network" });
      expect(edit.unsure).toEqual({
        edits: [{ name: "Rekeying", priceMinCents: null, priceMaxCents: null }],
        share: false,
      });
      expect(share.end).toEqual({ kind: "failed", line: "shareUnsure" });
      expect(share.unsure).toEqual({ edits: [], share: true });
    },
  );

  it("Given a 5xx, then it is unsure and says it didn't save; given a 4xx, then nothing is unsure", async () => {
    const down = refused("database_busy", { status: 503 });
    const forbidden = refused("permission_denied", { status: 403 });

    const edits = [await save(NAME, { edit: down }), await save(NAME, { edit: forbidden })];
    const shares = [await save(SHARE, { share: down }), await save(SHARE, { share: forbidden })];

    expect([...edits, ...shares].map(({ end }) => end)).toEqual(
      Array(4).fill({ kind: "failed", line: "saveFailed" }),
    );
    expect(edits.map(({ unsure }) => unsure.edits.length)).toEqual([1, 0]);
    expect(shares.map(({ unsure }) => unsure.share)).toEqual([true, false]);
  });

  it.each([
    ["never sent", UNSENT, "saveFailed"],
    ["the client's own check", OWN_CHECK, "saveFailed"],
    ["no answer", LOST[0][1], "network"],
    ["a 503", refused("database_busy", { status: 503 }), "saveFailed"],
  ])(
    "Given Stop offering fails, then it answers the same code (%s)",
    async (_how, answer, code) => {
      const api = { call: async () => answer } as unknown as Pick<ApiClient, "call">;

      const end = await stopOffering(api, BUSINESS, REKEY, async () => [REKEY]);

      expect(end).toBe(code);
    },
  );
});
