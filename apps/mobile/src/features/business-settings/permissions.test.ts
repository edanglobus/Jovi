// Spec: agent-os/specs/2026-12-24-0400-phone-business-settings (B476), acceptance.md "Permissions".
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, router } from "../../../testing/fake-react";
import { A, asked, B, NOW, OWNER, REFUSED_WORDS, reset, TECH, world } from "./fake-business";
import { useBusiness } from "./hooks/use-business";
import { useBusinessEdit } from "./hooks/use-edit";

vi.mock("react", async () => (await import("../../../testing/fake-react")).react);
vi.mock("@tanstack/react-query", async (real) =>
  (await import("../../../testing/fake-react")).reactQuery(await real()),
);
vi.mock("expo-router", async () => (await import("../../../testing/fake-react")).expoRouter);
vi.mock("expo-crypto", async () => (await import("./fake-business")).crypto);
vi.mock("../auth", async () => (await import("./fake-business")).auth);
vi.mock("../shell", async () => (await import("./fake-business")).shell);
// Team's read comes through the team door, which also exports screens: only its plain parts here.
vi.mock("../team", async () => ({
  ...(await vi.importActual<object>("../team/team")),
  ...(await vi.importActual<object>("../team/hooks/use-team")),
}));

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  router.back.mockClear();
  reset();
});
afterEach(() => {
  vi.useRealTimers();
});

const PARTS = ["contact", "address", "reviews", "share", "tax", "time-zone"] as const;
/** Every call but the names, which Me has read already. */
const calls = () => world.sent.filter((one) => one.id !== "listMyBusinesses");

async function page(businessId = A) {
  const screen = await mount(() => useBusiness(businessId));
  await screen.settle(5000);
  const { view } = screen.current;
  return {
    view,
    labels: view.kind === "ready" ? view.parts.flatMap((p) => p.rows.map((r) => r.label)) : [],
    titles: view.kind === "ready" ? view.parts.map((p) => p.title) : [],
  };
}

/** Opens one edit page and presses Save. */
async function edit(part: (typeof PARTS)[number], businessId = A) {
  const screen = await mount(() => useBusinessEdit(businessId, part));
  await screen.settle(5000);
  void screen.current.save();
  await screen.settle();
  return screen.current.view;
}

describe("Permissions", () => {
  it("Given `team.manage` but not `business.manage`, then only Job types and prices, Team and Invite a tech show, and neither `getBusinessDetails` nor `getBusinessSplit` is asked", async () => {
    reset({ [A]: ["team.manage"] });

    const shown = await page();

    expect(shown.labels).toEqual(["Job types and prices", "Team", "Invite a tech"]);
    expect(shown.titles).toEqual(["Work and pay", "People"]);
    expect(asked("getBusinessDetails")).toEqual([]);
    expect(asked("getBusinessSplit")).toEqual([]);
    expect(asked("listMembers")).not.toEqual([]);
  });

  it("Given `business.manage` but not `team.manage`, then Job types, Tech share, Team and Invite are not shown, and none of their reads is asked", async () => {
    reset({ [A]: ["business.manage"] });

    const shown = await page();

    expect(shown.labels).toEqual([
      "Name and phone",
      "Address",
      "Google reviews",
      "Settle-up day",
      "Who keeps the tax",
      "Time zone",
    ]);
    expect(shown.titles).toEqual(["What customers see", "Work and pay", "Region"]);
    expect([...new Set(calls().map((one) => one.id))]).toEqual(["getBusinessDetails"]);
  });

  it("Given a link to a business the person can't manage (a tech, or business B of another owner), then nothing is asked and every page says the owner manages this business", async () => {
    for (const businesses of [{ [B]: TECH }, { [A]: OWNER }] as Record<string, string[]>[]) {
      reset(businesses);

      const views: { kind: string }[] = [(await page(B)).view];
      for (const part of PARTS) views.push(await edit(part, B));

      for (const view of views) {
        expect(view).toMatchObject({
          kind: "refused",
          text: expect.stringContaining(REFUSED_WORDS),
        });
      }
      expect(calls()).toEqual([]);
    }
  });

  it("Given a link to an edit page without its permission, then nothing is asked and there is no Save", async () => {
    const cases = [
      { permission: "team.manage", parts: PARTS },
      { permission: "business.manage", parts: ["share"] as const },
    ];

    for (const { permission, parts } of cases) {
      for (const part of parts) {
        reset({ [A]: [permission] });

        const view = await edit(part);

        expect(view.kind).toBe("refused");
        expect(view).not.toHaveProperty("values");
        expect(calls()).toEqual([]);
      }
    }
    expect(router.back).not.toHaveBeenCalled();
  });

  it("Given two businesses, then every read and save names the one opened, never the other", async () => {
    reset({ [A]: OWNER, [B]: OWNER });
    const changes = {
      contact: { name: "Third Name" },
      address: { street: "1 New St" },
      reviews: { googlePlace: null },
      share: { percent: "50" },
      tax: { techSharesTax: true },
      "time-zone": { timeZone: "America/Denver" },
    };

    await page(B);
    for (const part of PARTS) {
      const screen = await mount(() => useBusinessEdit(B, part));
      screen.current.set(changes[part] as never);
      await screen.settle();
      void screen.current.save();
      await screen.settle();
    }

    expect(asked("updateBusinessDetails")).toHaveLength(5);
    expect(asked("setBusinessSplit")).toHaveLength(1);
    expect(calls().length).toBeGreaterThan(8);
    for (const one of calls()) expect(JSON.stringify(one.input)).toContain(B);
    expect(JSON.stringify(calls())).not.toContain(A);
  });
});
