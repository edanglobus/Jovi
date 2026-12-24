// Spec: agent-os/specs/2026-12-24-0430-clean-text-left (B571), the business name set up sends.
import { type BusinessDetails, createBusiness } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { checkBusiness, saveBusinessChanges, saveNewBusiness } from "./business-steps";

const ID = "0193b6a0-7c00-7000-8000-00000000000a";
const PHONE = "(512) 555-0163";
const TYPED = "Key\tPro \ud83d";

function fakeApi() {
  const sent: { route: string; body: { name?: string } }[] = [];
  const api = {
    call: (async (route: { id: string }, input: { body: { name?: string } }) => {
      sent.push({ route: route.id, body: input.body });
      return { ok: true, value: { business: { name: input.body.name }, jobTypes: [] } };
    }) as never,
  };
  return { api, sent };
}

describe("business name at set up (B571)", () => {
  it("Given a business, invite or sign up name with a tab or half an emoji inside, when the app builds the body, then it is one clean line the contract accepts", async () => {
    const { api, sent } = fakeApi();
    const form = { name: TYPED, phone: PHONE };

    await saveNewBusiness(
      api,
      { refreshSession: async () => true },
      { form, id: ID, trade: "locksmith", timeZone: "America/Chicago" },
    );
    await saveBusinessChanges(api, { id: ID, name: "Old" } as BusinessDetails, form, false);

    const names = sent.map((one) => one.body.name).filter((name) => name !== undefined);
    expect(names).toEqual(["Key Pro", "Key Pro"]);
    expect(createBusiness.body.shape.name.safeParse(names[0]).success).toBe(true);
  });

  it("Given such a name of control characters only, when the form is checked, then it says the name is missing", () => {
    const lines = checkBusiness({ name: "\u0007\u0001", phone: PHONE });

    expect(lines).toEqual({ name: "setUp.nameMissing" });
  });
});
