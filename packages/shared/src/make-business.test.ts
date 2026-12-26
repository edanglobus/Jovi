// Spec: agent-os/specs/2026-12-26-1900-phone-setup-first-steps (B473): what both apps' setup sends.
import { describe, expect, it } from "vitest";
import { makeBusiness, type NewBusiness } from "./make-business";
import { tradePacks } from "./trade-packs";

const NEW: NewBusiness = {
  id: "0193b6a0-7c00-7000-8000-00000000000a",
  name: "Key Pro",
  phone: "512-555-0163",
  trade: "plumbing",
  timeZone: "America/Chicago",
};
const jobTypes = tradePacks.plumbing.jobTypes;
const refused = (code: string) => ({ ok: false, error: { code, message: "" } });

function fakeApi(answers: { create?: unknown; update?: unknown } = {}) {
  const sent: { id: string; body: unknown }[] = [];
  const api = {
    call: (async ({ id }: { id: string }, { body }: { body: { name?: string } }) => {
      sent.push({ id, body });
      if (id === "updateBusinessDetails") return answers.update ?? { ok: true, value: {} };
      return answers.create ?? { ok: true, value: { business: { name: body.name }, jobTypes } };
    }) as never,
  };
  return { api, sent };
}
const yes = async (): Promise<boolean> => true;

describe("makeBusiness", () => {
  it("Given a checked form, then the business is made with its trade, the session refreshed, and only then its phone saved", async () => {
    const { api, sent } = fakeApi();
    let sentAtRefresh = 0;

    const made = await makeBusiness(
      api,
      async () => {
        sentAtRefresh = sent.length;
        return true;
      },
      NEW,
    );

    expect(made).toEqual({ kind: "done", savedPack: null });
    expect(sentAtRefresh).toBe(1);
    expect(sent).toEqual([
      {
        id: "createBusiness",
        body: {
          id: NEW.id,
          name: "Key Pro",
          timeZone: "America/Chicago",
          tradePack: "plumbing",
          defaultTechPercent: 35,
        },
      },
      { id: "updateBusinessDetails", body: { phone: "+15125550163" } },
    ]);
  });

  it("Given an earlier try saved another name and trade, then the new name goes too and the saved trade is told", async () => {
    const { api, sent } = fakeApi({
      create: { ok: true, value: { business: { name: "Old" }, jobTypes } },
    });

    const made = await makeBusiness(api, yes, { ...NEW, trade: "electrical" });

    expect(sent[1]?.body).toEqual({ name: "Key Pro", phone: "+15125550163" });
    expect(made).toEqual({ kind: "done", savedPack: "plumbing" });
  });

  it.each([
    [
      "no answer to the first call",
      { create: refused("service_unavailable") },
      yes,
      "service_unavailable",
      false,
    ],
    ["a refused phone", { update: refused("forbidden") }, yes, "forbidden", true],
    ["a session that didn't refresh", {}, async (): Promise<boolean> => false, null, true],
  ])(
    "Given %s, then it says if the business is there",
    async (_what, answers, refresh, code, isMade) => {
      const { api } = fakeApi(answers);

      const made = await makeBusiness(api, refresh, NEW);

      expect(made).toEqual({ kind: "failed", code, isMade });
    },
  );

  it("Given an id someone else has, then it asks for a new one", async () => {
    const { api } = fakeApi({ create: refused("business_id_taken") });

    const made = await makeBusiness(api, yes, NEW);

    expect(made).toEqual({ kind: "id_taken" });
  });

  it("Given a device with no time zone, then nothing is sent", async () => {
    const { api, sent } = fakeApi();

    const made = await makeBusiness(api, yes, { ...NEW, timeZone: null });

    expect(made).toEqual({ kind: "failed", code: null, isMade: false });
    expect(sent).toEqual([]);
  });
});
