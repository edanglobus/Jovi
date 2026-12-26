// Spec: agent-os/specs/2026-12-26-1130-refusal-forgets-customer (B700): New job after the phone lookup is
// refused, on the real shell and the page's own query client. Markup assumed: see test/new-job.fake.ts.
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  asked,
  bodyOf,
  client,
  draftKey,
  failed,
  keepDraft,
  MIKE,
  maria,
  OWNER,
  ok,
  onAppClient,
  open,
  openNewJob,
  panel,
  pick,
  press,
  pressButton,
  pressMain,
  reload,
  render,
  settle,
  setUp,
  shownIn,
  tearDown,
  type,
} from "../../../test/new-job.fake";
import { useOpenNewJob } from "../ui";
import { loadNewJob } from "./index";

vi.mock("../../api", async () => (await import("../../../test/new-job-api.fake")).apiModule);
vi.mock("../auth", async () => (await import("../../../test/new-job-api.fake")).authModule);

const REFUSALS = ["not_found", "permission_denied", "no_business"] as const;
const NO_CUSTOMERS = OWNER.filter((one) => one !== "customer.view");
const PHONE = "718-555-0142";
const CABIN = "9 Lake Rd, Austin, TX 78701";
const EMPTY = { phone: PHONE, customerName: "", address: "" };
const FILLED = { phone: PHONE, customerName: maria.name, address: maria.lastAddress };

const onForm = () => ({
  phone: shownIn("phone"),
  customerName: shownIn("customerName"),
  address: shownIn("address"),
});
const inTab = () => sessionStorage.getItem(draftKey()) ?? "";
const saved = () => JSON.parse(inTab() || "null") as Record<string, unknown> | null;
const known = (parts: Partial<typeof maria> = {}) => {
  api.answers.lookupCustomer = () => ok({ customer: { ...maria, ...parts } });
};
/** Every read on screen is asked again. */
async function askAgain() {
  await act(async () => void client.invalidateQueries());
  await settle();
}
async function refuseLookup(code: string) {
  api.answers.lookupCustomer = () => failed(code);
  await askAgain();
}

/** Mike's, Saturday Dec 19 at 6:00 PM in Chicago. */
const mikesSlot = { businessId: A, scheduledAt: "2026-12-20T00:00:00.000Z", techId: MIKE };
function Opener() {
  const openNew = useOpenNewJob();
  const forMaria = { businessId: A, phone: maria.phone, name: maria.name, address: CABIN };
  return (
    <>
      <button type="button" data-for-customer onClick={() => openNew?.(forMaria)} />
      <button type="button" data-from-slot onClick={() => openNew?.(undefined, mikesSlot)} />
    </>
  );
}
const pressOpener = (name: string) => press(document.querySelector<HTMLElement>(`[data-${name}]`));

beforeAll(loadNewJob);
beforeEach(() => {
  setUp();
  onAppClient();
  known();
});
afterEach(tearDown);

describe("New job after the lookup is refused", () => {
  it.each(REFUSALS)(
    "Given the lookup filled the name and address, when it is refused (%s), then both are empty, on the form and in the saved draft, and the typed phone stays",
    async (code) => {
      await open();
      await type("phone", PHONE);
      const held = onForm();

      await refuseLookup(code);

      expect(held).toEqual(FILLED);
      expect(onForm()).toEqual(EMPTY);
      expect(saved()).toMatchObject(EMPTY);
      expect(inTab()).not.toContain("Maria");
      expect(inTab()).not.toContain("7th Ave");
    },
  );

  it.each(REFUSALS)(
    "Given the lookup filled the name and address and the person changed the name, when it is refused (%s), then their name stays and the address goes",
    async (code) => {
      await open();
      await type("phone", PHONE);
      await type("customerName", "Anna Bell");

      await refuseLookup(code);

      expect(onForm()).toEqual({ ...EMPTY, customerName: "Anna Bell" });
      expect(saved()).toMatchObject({ customerName: "Anna Bell", address: "" });
    },
  );

  it.each(REFUSALS)(
    "Given an address picked from the customer's own list, when the lookup is refused (%s), then it goes",
    async (code) => {
      known({ properties: [{ label: "Cabin", address: CABIN }] as never });
      await open();
      await type("phone", PHONE);
      const cabin = [...(panel()?.querySelectorAll<HTMLElement>("li button") ?? [])].find((one) =>
        one.textContent?.includes(CABIN),
      );
      await press(cabin);
      const held = shownIn("address");

      await refuseLookup(code);

      expect(held).toBe(CABIN);
      expect(onForm()).toEqual(EMPTY);
      expect(inTab()).not.toContain(CABIN);
    },
  );

  it.each(REFUSALS)(
    "Given a filled draft and the page loaded again, when the lookup is refused (%s), then the name and address go from the form and the saved draft",
    async (code) => {
      await open();
      await type("phone", PHONE);
      const held = saved();
      api.answers.lookupCustomer = () => failed(code);

      await reload();
      await openNewJob();

      expect(held).toMatchObject(FILLED);
      expect(onForm()).toEqual(EMPTY);
      expect(saved()).toMatchObject(EMPTY);
    },
  );

  it.each(REFUSALS)(
    "Given New job opened for a customer, when the lookup is refused (%s), then their phone, name and address go",
    async (code) => {
      await render(undefined, <Opener />);
      await pressOpener("for-customer");
      const held = onForm();

      await refuseLookup(code);

      expect(held).toMatchObject({ customerName: maria.name, address: CABIN });
      expect(held.phone).toContain("555");
      expect(onForm()).toEqual({ phone: "", customerName: "", address: "" });
      expect(inTab()).not.toContain("Maria");
    },
  );

  it.each(REFUSALS)(
    "Given a saved draft with a filled name and New job opened from a slot, when the lookup is refused (%s), then the name goes from the saved draft, which stays without the slot",
    async (code) => {
      await render(undefined, <Opener />);
      await openNewJob();
      await type("phone", PHONE);
      await pressButton("Cancel");
      const held = saved();
      await pressOpener("from-slot");
      const when = shownIn("day");

      await refuseLookup(code);

      expect(held).toMatchObject(FILLED);
      expect(when).toBe("2026-12-19");
      expect(onForm()).toEqual(EMPTY);
      expect(saved()).toMatchObject({ ...EMPTY, when: "now", scheduledAt: null });
    },
  );

  it.each(REFUSALS.flatMap((code) => [["getBoard", code] as const, ["createJob", code] as const]))(
    "Given a filled name, when the techs' read or the send is refused (%s, %s), then the lookup is asked again, and its refusal empties the name",
    async (route, code) => {
      await open();
      await type("phone", PHONE);
      await pick("jobTypeId", "Drain cleaning");
      const before = asked("lookupCustomer").length;
      for (const one of [route, "lookupCustomer"]) api.answers[one] = () => failed(code);

      if (route === "createJob") await pressMain();
      // The techs are asked every minute while the form is open.
      else await settle(12_000);

      expect(asked("lookupCustomer").length).toBeGreaterThan(before);
      expect(onForm()).toEqual(EMPTY);
    },
  );

  it("Given a filled name and one tech picked, when only the team read is refused, then the lookup is asked again, and its refusal empties the name", async () => {
    api.answers.listMembers = () => failed("permission_denied");
    await open({ [A]: [...OWNER, "team.manage"] });
    await type("phone", PHONE);
    await pick("who", "One tech");
    const held = onForm();
    const before = asked("lookupCustomer").length;
    api.answers.lookupCustomer = () => failed("permission_denied");

    await pick("who", "Mike Tan");

    expect(held).toEqual(FILLED);
    expect(asked("listMembers").length).toBeGreaterThan(0);
    expect(asked("lookupCustomer").length).toBeGreaterThan(before);
    expect(onForm()).toEqual(EMPTY);
  });

  it("Given a filled name, when only the tax rate read is refused, then the lookup is asked again, and its refusal empties the name", async () => {
    api.answers.getBusinessTaxRate = () => ok({ taxBasisPoints: 825 });
    await open({ [A]: [...OWNER, "job.close"] });
    await type("phone", PHONE);
    const held = onForm();
    const before = asked("lookupCustomer").length;
    for (const route of ["getBusinessTaxRate", "lookupCustomer"]) {
      api.answers[route] = () => failed("permission_denied");
    }

    await act(async () => void client.invalidateQueries({ queryKey: ["tax-rate", A] }));
    await settle();

    expect(held).toEqual(FILLED);
    expect(asked("lookupCustomer").length).toBeGreaterThan(before);
    expect(onForm()).toEqual(EMPTY);
  });

  it("Given one read of the form is refused, when another one is refused later, then the lookup is asked again, and its refusal empties the name", async () => {
    api.answers.getBusinessTaxRate = () => ok({ taxBasisPoints: 825 });
    await open({ [A]: [...OWNER, "job.close"] });
    await type("phone", PHONE);
    const refuseRead = async (route: string, queryKey: string[]) => {
      api.answers[route] = () => failed("permission_denied");
      await act(async () => void client.invalidateQueries({ queryKey }));
      await settle();
    };
    await refuseRead("getBusinessTaxRate", ["tax-rate", A]);
    const held = onForm();
    const before = asked("lookupCustomer").length;
    api.answers.lookupCustomer = () => failed("permission_denied");

    await refuseRead("listJobTypes", ["newJob", "jobTypes", A]);

    expect(held).toEqual(FILLED);
    expect(asked("lookupCustomer").length).toBeGreaterThan(before);
    expect(onForm()).toEqual(EMPTY);
  });

  it("Given a filled name and address, when the person may no longer look up customers, then both go from the form and the saved draft, and the typed phone stays", async () => {
    await open();
    await type("phone", PHONE);
    const held = onForm();

    await render({ [A]: NO_CUSTOMERS });

    expect(held).toEqual(FILLED);
    expect(onForm()).toEqual(EMPTY);
    expect(saved()).toMatchObject(EMPTY);
  });

  it("Given New job opened for a customer, when the person may no longer look up customers, then their phone, name and address go", async () => {
    await render(undefined, <Opener />);
    await pressOpener("for-customer");
    const held = onForm();

    await render({ [A]: NO_CUSTOMERS }, <Opener />);

    expect(held).toMatchObject({ customerName: maria.name, address: CABIN });
    expect(onForm()).toEqual({ phone: "", customerName: "", address: "" });
    expect(inTab()).not.toContain("Maria");
  });

  // A guard: it holds today.
  it("Given a filled name, when the lookup gets a 500, then the name stays", async () => {
    await open();
    await type("phone", PHONE);

    await refuseLookup("internal_error");
    await settle(2_000);

    expect(onForm()).toEqual(FILLED);
  });

  it("Given the lookup was refused, when it is answered again, then the empty name and address are filled again", async () => {
    await open();
    await type("phone", PHONE);
    await refuseLookup("permission_denied");
    const refused = onForm();
    known();

    await askAgain();

    expect(refused).toEqual(EMPTY);
    expect(onForm()).toEqual(FILLED);
  });

  it("Given a draft saved before this change, then it opens with what it had", async () => {
    keepDraft({ customerName: "Anna Bell", notes: "Ring twice" });
    api.answers.lookupCustomer = () => failed("permission_denied");

    await open();

    expect(onForm()).toEqual({ phone: PHONE, customerName: "Anna Bell", address: "412 7th Ave" });
  });

  // A guard: it holds today.
  it("Given a filled draft, when the job is sent, then the body has no `filled`", async () => {
    await open();
    await type("phone", PHONE);
    await pick("jobTypeId", "Drain cleaning");

    await pressMain();

    expect(bodyOf("createJob")).toMatchObject({ customerName: maria.name });
    expect(bodyOf("createJob")).not.toHaveProperty("filled");
  });
});
