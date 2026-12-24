// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552)
import { type ApiClient, addJobType, editJobType, type JobType } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { NOTHING_UNSURE, type SavedJobType, saveJobType } from "./job-type-save";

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
