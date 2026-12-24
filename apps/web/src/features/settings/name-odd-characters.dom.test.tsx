// Spec: agent-os/specs/2026-12-24-0430-clean-text-left (B571), the business name Settings sends.
// The whole page in happy-dom; the API is a fake (test/settings-page.fake.tsx).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  callsOf,
  edit,
  field,
  open,
  save,
  setUp,
  tearDown,
  type,
} from "../../../test/settings-page.fake";
import * as pages from ".";
import { checkName } from "./business-details";

vi.mock("../../api", async () => (await import("../../../test/settings-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/settings-page.fake")).fakeAuth);
vi.mock("../../config", async () => (await import("../../../test/settings-page.fake")).fakeConfig);

beforeEach(setUp);
afterEach(tearDown);

describe("business name in Settings (B571)", () => {
  it("Given a business, invite or sign up name with a tab or half an emoji inside, when the app builds the body, then it is one clean line the contract accepts", async () => {
    await open(pages);
    await edit("Name");
    await type(field("Name"), "Bright\tLocks \ud83d");

    await save("Name");

    expect(callsOf("updateBusinessDetails")).toEqual([
      { params: { businessId: A }, body: { name: "Bright Locks" } },
    ]);
  });

  it("Given such a name of control characters only, when the form is checked, then it says the name is missing", () => {
    const errors = checkName("\u0007\u0001");

    expect(errors).toEqual({ name: "settings.name.wrong" });
  });
});
