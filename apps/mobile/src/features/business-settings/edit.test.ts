// Spec: agent-os/specs/2026-12-24-0400-phone-business-settings (B476), acceptance.md "Every edit page",
// "Name and phone" and "Address".
import { updateBusinessDetails } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, router } from "../../../testing/fake-react";
import {
  A,
  asked,
  bodies,
  details,
  failure,
  hold,
  member,
  NAME,
  NOW,
  OFFLINE,
  REFUSED_WORDS,
  reset,
  SERVER_ERROR,
  world,
} from "./fake-business";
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

type Part = Parameters<typeof useBusinessEdit>[1];

async function open(part: Part = "contact") {
  const screen = await mount(() => useBusinessEdit(A, part));
  const ready = () => {
    const { view } = screen.current;
    if (view.kind !== "ready") throw new Error(`the page is ${view.kind}`);
    return view;
  };
  return {
    ...screen,
    /** The last render, not the one at open. */
    get current() {
      return screen.current;
    },
    ready,
    values: () => ready().values as Record<string, string>,
    async type(values: Record<string, unknown>) {
      screen.current.set(values as never);
      await screen.settle();
    },
    async save() {
      void screen.current.save();
      await screen.settle();
    },
  };
}
const sends = () => bodies("updateBusinessDetails");

describe("Every edit page", () => {
  it("Given a changed value, when Save is pressed, then one call sends only that field, every read is asked again and the page goes back", async () => {
    const screen = await mount(() => ({
      page: useBusiness(A),
      edit: useBusinessEdit(A, "contact"),
    }));
    const reads = [
      "getBusinessDetails",
      "getBusinessSplit",
      "listJobTypes",
      "listMembers",
    ] as const;
    const before = reads.map((id) => asked(id).length);

    screen.current.edit.set({ name: "Bright Homes" } as never);
    await screen.settle();
    void screen.current.edit.save();
    await screen.settle();

    expect(sends()).toEqual([{ name: "Bright Homes" }]);
    expect(reads.map((id, i) => asked(id).length > (before[i] ?? 0))).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("Given nothing changed, when Save is pressed, then nothing is sent and the page goes back", async () => {
    const page = await open();

    await page.save();

    expect(sends()).toEqual([]);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("Given a save on its way, when Save is pressed again, then only one is sent, and the fields are read-only", async () => {
    const page = await open();
    await page.type({ name: "Bright Homes" });
    const release = hold("updateBusinessDetails");

    void page.current.save();
    void page.current.save();
    await page.settle();
    await page.save();
    const during = { sent: sends().length, locked: page.ready().locked };
    release();
    await page.settle();

    expect(during).toEqual({ sent: 1, locked: true });
    expect(sends()).toHaveLength(1);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("Given no connection or another failure, then the page stays with the typed value and says so", async () => {
    const seen: { name: string | undefined; problem: string | null }[] = [];

    for (const answer of [OFFLINE, SERVER_ERROR]) {
      reset();
      world.answers.updateBusinessDetails = answer;
      const page = await open();
      await page.type({ name: "Bright Homes" });
      await page.save();
      seen.push({ name: page.values().name, problem: page.ready().problem });
      expect(page.ready().locked).toBe(false);
    }

    expect(seen).toEqual([
      { name: "Bright Homes", problem: expect.stringMatching(/offline|connection/i) },
      { name: "Bright Homes", problem: expect.any(String) },
    ]);
    expect(router.back).not.toHaveBeenCalled();
  });

  it("Given a save with no clear answer, when the old value is put back and Save is pressed, then the old value is sent", async () => {
    for (const answer of [OFFLINE, SERVER_ERROR]) {
      reset();
      world.answers.updateBusinessDetails = answer;
      const page = await open();
      const old = page.values().name;
      await page.type({ name: "Bright Homes" });
      await page.save();
      delete world.answers.updateBusinessDetails;

      await page.type({ name: old });
      await page.save();

      expect(sends()).toEqual([{ name: "Bright Homes" }, { name: NAME }]);
    }
  });

  it("Given the API answers 400 for a field, then its line shows under that field", async () => {
    world.answers.updateBusinessDetails = failure(400, "validation_failed", "phone");
    const page = await open();
    await page.type({ phone: "512-555-0199" });

    await page.save();

    expect(page.ready().errors).toEqual({ phone: "Enter a valid phone number." });
    expect(page.values().phone).toBe("512-555-0199");
    expect(router.back).not.toHaveBeenCalled();
  });

  it("Given the API answers 403 or 404 to a save, then the page says the owner manages this business and the typed value is gone", async () => {
    for (const answer of [failure(403, "permission_denied"), failure(404, "not_found")]) {
      reset();
      world.answers.updateBusinessDetails = answer;
      const page = await open();
      await page.type({ name: "Typed Name" });

      await page.save();

      const shown = JSON.stringify(page.current.view);
      expect(page.current.view.kind).toBe("refused");
      expect(shown).toContain(REFUSED_WORDS);
      expect(shown).not.toContain("Typed Name");
    }
    expect(router.back).not.toHaveBeenCalled();
  });

  it("Given the API answers 403 or 404 to a save, then nothing this page and Team read before of this business stays in memory, also the team's names and phones", async () => {
    for (const part of ["contact", "share"] as const) {
      reset();
      world.data.members = [member("Carlos", { phone: "+15125550163" })];
      const refusal = failure(403, "permission_denied");
      Object.assign(world.answers, { updateBusinessDetails: refusal, setBusinessSplit: refusal });
      const screen = await mount(() => ({ page: useBusiness(A), edit: useBusinessEdit(A, part) }));
      const sheetKey = ["jobTypePercents", A, "sheet"];
      screen.client.setQueryData(sheetKey, { members: world.data.members });
      const held = () =>
        JSON.stringify(
          screen.client
            .getQueryCache()
            .getAll()
            .map((query) => query.state.data),
        );
      expect(held()).toContain("+15125550163");

      screen.current.edit.set({ name: "Typed Name", percent: "45" } as never);
      await screen.settle();
      void screen.current.edit.save();
      await screen.settle();

      expect(held(), part).not.toMatch(/Carlos|5550163|Greenville|Type 1|"defaultTechPercent"/);
      expect(screen.current.page.view.kind, part).toBe("refused");
    }
  });

  it("Given reads on their way when a save is refused, then their late answers don't bring anything back", async () => {
    world.data.members = [member("Carlos", { phone: "+15125550163" })];
    const screen = await mount(() => ({
      page: useBusiness(A),
      edit: useBusinessEdit(A, "contact"),
    }));
    world.answers.updateBusinessDetails = failure(403, "permission_denied");
    const late = ["getBusinessDetails", "getBusinessSplit", "listJobTypes", "listMembers"].map(
      hold,
    );
    screen.current.page.pull();
    await screen.settle();

    screen.current.edit.set({ name: "Typed Name" } as never);
    await screen.settle();
    void screen.current.edit.save();
    await screen.settle();
    const kindBefore = screen.current.page.view.kind;
    for (const release of late) release();
    await screen.settle();

    const held = JSON.stringify(
      screen.client
        .getQueryCache()
        .getAll()
        .map((query) => query.state.data),
    );
    expect(held).not.toMatch(/Carlos|5550163|Greenville|Type 1|"defaultTechPercent"/);
    expect([kindBefore, screen.current.page.view.kind]).toEqual(["refused", "refused"]);
  });

  it("Given a save, then only the reads it changes are asked again: the names, the share's pay, all for a time zone", async () => {
    const change = {
      contact: { name: "Bright Homes" },
      share: { percent: "45" },
      "time-zone": { timeZone: "America/Denver" },
    } as const;
    const others = {
      names: ["myBusinesses", "user-marcus"],
      pay: ["ownPay", "user-marcus", "month", A, null],
      job: ["ownerJob", A, "job-1", "share"],
      balances: ["balances", A],
    };
    const again: Record<string, string[]> = {};
    for (const part of ["contact", "share", "time-zone"] as const) {
      reset();
      const page = await open(part);
      for (const key of Object.values(others)) page.client.setQueryData(key, {});

      await page.type(change[part]);
      await page.save();

      again[part] = Object.entries(others)
        .filter(([, key]) => page.client.getQueryState(key)?.isInvalidated)
        .map(([name]) => name);
    }

    expect(again).toEqual({
      contact: ["names"],
      share: ["pay", "job"],
      "time-zone": ["names", "pay", "job", "balances"],
    });
  });

  it("Given a background read brings a new value, then the typed one does not change", async () => {
    const page = await open();
    await page.type({ name: "Typed Name" });
    const before = asked("getBusinessDetails").length;

    world.data.details[A] = details(A, { name: "Renamed Elsewhere" });
    void page.client.invalidateQueries();
    await page.settle();

    expect(asked("getBusinessDetails").length).toBeGreaterThan(before);
    expect(page.values().name).toBe("Typed Name");
  });
});

describe("Name and phone", () => {
  it("Given a new name, when saved, then only `{ name }` is sent; given both changed, then `{ name, phone }` in one call", async () => {
    const one = await open();
    await one.type({ name: "Bright Homes" });
    await one.save();
    const alone = sends();
    reset();
    const both = await open();
    await both.type({ name: "Bright Homes" });
    await both.type({ phone: "512-555-0199" });

    await both.save();

    expect(alone).toEqual([{ name: "Bright Homes" }]);
    expect(sends()).toHaveLength(1);
    expect(Object.keys(sends()[0] ?? {}).sort()).toEqual(["name", "phone"]);
    expect(String(sends()[0]?.phone).replace(/\D/g, "")).toMatch(/5125550199$/);
  });

  it("Given an empty name or a wrong phone, when Save is pressed, then the line shows under its field and nothing is sent", async () => {
    const page = await open();
    await page.type({ name: "  " });
    await page.type({ phone: "12" });

    await page.save();

    expect(page.ready().errors).toEqual({
      name: "Use 1 to 80 characters.",
      phone: "Enter a valid phone number.",
    });
    expect(sends()).toEqual([]);
    expect(router.back).not.toHaveBeenCalled();
  });

  it("Given a saved phone, when it is emptied and saved, then `{ phone: null }` is sent", async () => {
    const page = await open();
    await page.type({ phone: "" });

    await page.save();

    expect(sends()).toEqual([{ phone: null }]);
  });
});

describe("Address", () => {
  const whole = {
    street: "12 Oak St",
    unit: "",
    city: "Austin",
    region: "TX",
    postalCode: "78701",
  };

  it('Given all but the unit are filled, when Save is pressed, then the whole address is sent with country "US"', async () => {
    world.data.details[A] = details(A, { address: null });
    const page = await open("address");
    await page.type(whole);

    await page.save();

    expect(sends()).toEqual([{ address: { ...whole, unit: null, country: "US" } }]);
  });

  it("Given a saved address in another country, when the street is changed, then that country is sent", async () => {
    const saved = { ...whole, unit: null, country: "CA" };
    world.data.details[A] = details(A, { address: saved });
    const page = await open("address");
    await page.type({ street: "14 Oak St" });

    await page.save();

    expect(sends()).toEqual([{ address: { ...saved, street: "14 Oak St" } }]);
  });

  it("Given a blank street, city, state or ZIP, when Save is pressed, then each blank one has its line and nothing is sent", async () => {
    const page = await open("address");
    await page.type({ street: " ", city: "", region: "", postalCode: "" });

    await page.save();

    expect(page.ready().errors).toEqual({
      street: "Add the street.",
      city: "Add the city.",
      region: "Add the state.",
      postalCode: "Add the ZIP.",
    });
    expect(sends()).toEqual([]);
  });

  it("Given the page, then it says customer emails need an address", async () => {
    const page = await open("address");

    expect(page.ready()).toMatchObject({
      why: "Customer emails need it: without an address none are sent.",
    });
  });
});

// Spec: agent-os/specs/2026-12-24-0911-odd-characters-last (B602).
describe("Phone business name (B602)", () => {
  it("Given a business name with a tab or half an emoji inside, when Save is pressed on the phone, then the name sent is one clean line the contract accepts", async () => {
    const page = await open();
    await page.type({ name: "Bright\tHomes \ud83d" });

    await page.save();

    expect(sends()).toEqual([{ name: "Bright Homes" }]);
    expect(updateBusinessDetails.body.safeParse(sends()[0]).success).toBe(true);
  });

  it("Given a saved name with a tab and only the phone number changed, when Save is pressed, then the name is not sent", async () => {
    world.data.details[A] = details(A, { name: "Bright\tHomes" });
    const page = await open();
    await page.type({ phone: "(512) 555-0199" });

    await page.save();

    expect(sends()).toEqual([{ phone: "+15125550199" }]);
  });

  it("Given a name that is the saved one once clean, when Save is pressed, then nothing is sent", async () => {
    const page = await open();
    await page.type({ name: `${NAME}\t\ud83d` });

    await page.save();

    expect(sends()).toEqual([]);
  });
});
