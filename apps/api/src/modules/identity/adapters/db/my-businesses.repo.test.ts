// Spec: agent-os/specs/2026-12-25-2350-paid-features/b677.md, "Contract".
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createMyBusinessesRepo } from "./my-businesses.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const keyPro = {
  id: "0193b6a0-7c00-7000-8000-00000000000a",
  name: "Key Pro",
  owner: true,
  locationOn: true,
};
const listWith = (features: unknown) =>
  createMyBusinessesRepo(createFakeDb(() => [{ answer: [{ ...keyPro, features }] }])).list(OLIVE);

describe("my businesses repo", () => {
  it("Given a feature only the database knows, when the list is read, then that key is dropped and the rest stays", async () => {
    expect(await listWith(["address_search", "a_later_feature", "photos"])).toEqual([
      { ...keyPro, features: ["address_search", "photos"] },
    ]);
  });

  it("Given features that are no list, when the list is read, then it fails: a broken answer never reads as nothing is on", async () => {
    await expect(listWith({ address_search: true })).rejects.toThrow();
    await expect(listWith(undefined)).rejects.toThrow();
  });
});
