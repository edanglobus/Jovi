// Spec: agent-os/specs/2026-12-26-1930-job-page-actions (B789), "Web" and "Permissions". The whole page with
// its hooks in happy-dom; the API and the signed in person are fakes (test/jobs-page.fake.tsx).
import type { JobDetail } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  CARLOS,
  DANI,
  detailsOf,
  dialog,
  failed,
  inDialog,
  kevin,
  later,
  MIKE,
  named,
  OWNER,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  section,
  sentTo,
  settle,
  setUp,
  sharePreview,
  shown,
  tearDown,
  tech,
  techsAnswer,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

type Status = "accepted" | "on_the_way" | "arrived";
const check = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
const inCheck = (name: string) => named(check() ?? document.createElement("p"), name);
const moves = () => sentTo("takeBackJob").map(({ input }) => input.body);
const MOVE = { businessId: A, techId: CARLOS, allowOverlap: false };

/** Kevin's job, which Dani holds. */
async function openHeld(status: Status = "accepted", parts: Partial<JobDetail> = {}) {
  const row = kevin({ status, techId: DANI, techName: "Dani" });
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row], parts);
  api.answers.getFreeTechs = techsAnswer(
    tech(CARLOS, "Carlos"),
    tech(DANI, "Dani", { current: true }),
  );
  await openFresh(<JobsPage />);
  await press(openButton(rowOf("Kevin Brooks")));
  return row;
}

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: OWNER };
  api.answers.previewJobPercent = sharePreview;
  api.answers.takeBackJob = () => ok({ job: {}, techNotified: true });
  await open(<p />);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await tearDown();
});

describe("change the tech", () => {
  it("Given a job a tech holds, then the panel names the tech with Change tech, which lists the others with Move, and Take back", async () => {
    await openHeld();
    const before = words(section("Tech"));
    const asked = sentTo("getFreeTechs").length;

    await press(inDialog("Change tech"));

    expect(before).toContain("Dani");
    expect(asked).toBe(0);
    const list = section("Change the tech");
    expect([...(list?.querySelectorAll("li") ?? [])].map(words)).toEqual([
      expect.stringMatching(/Carlos.*Move$/),
    ]);
    expect(inDialog("Take back, no tech yet")).toBeDefined();
  });

  it("Given Move on an accepted job, then `takeBackJob` is sent once", async () => {
    await openHeld();
    await press(inDialog("Change tech"));

    await press(inDialog("Move to Carlos"));

    expect(moves()).toEqual([MOVE]);
    expect(check()).toBeNull();
    expect(inDialog("Move to Carlos")).toBeUndefined();
  });

  it.each([
    ["on_the_way", "Dani is on the way"],
    ["arrived", "Dani is already there"],
  ] as const)(
    "Given a job that is %s, when Move is pressed, then it asks first; Keep sends nothing",
    async (status, title) => {
      await openHeld(status);
      await press(inDialog("Change tech"));

      await press(inDialog("Move to Carlos"));
      const question = words(check());
      await press(inCheck("Keep Dani"));
      const kept = moves().length;
      await press(inDialog("Move to Carlos"));
      await press(inCheck("Move to Carlos"));

      expect(question).toContain(title);
      expect(kept).toBe(0);
      expect(moves()).toEqual([MOVE]);
    },
  );

  it("Given the tech left after the panel was read, when Move is pressed, then it asks first", async () => {
    const row = await openHeld();
    await press(inDialog("Change tech"));
    api.answers.getJobDetail = detailsOf([{ ...row, status: "on_the_way" }]);

    await press(inDialog("Move to Carlos"));

    expect(words(check())).toContain("Dani is on the way");
    expect(moves()).toEqual([]);
  });

  it("Given Take back, then it asks first and sends no tech", async () => {
    await openHeld();
    await press(inDialog("Change tech"));

    await press(inDialog("Take back, no tech yet"));
    const before = moves().length;
    await press(inCheck("Take back"));

    expect(before).toBe(0);
    expect(moves()).toEqual([{ businessId: A, allowOverlap: false }]);
  });

  it("Given the new tech is busy, then the overlap question shows and Assign anyway sends the move with `allowOverlap`; given it fails, then the panel says so", async () => {
    api.answers.takeBackJob = ({ body }) =>
      failed(body?.allowOverlap ? "validation_failed" : "tech_busy");
    await openHeld();
    await press(inDialog("Change tech"));

    await press(inDialog("Move to Carlos"));
    await press(inCheck("Assign anyway"));

    expect(moves()).toEqual([MOVE, { ...MOVE, allowOverlap: true }]);
    expect(words(dialog())).toContain("Couldn't change the tech");
  });

  it.each([
    ["Move", "on_the_way", "Move to Carlos", "Move to Carlos", "arrived"],
    ["Take back", "accepted", "Take back, no tech yet", "Take back", "on_the_way"],
  ] as const)(
    "Given the question of %s is open and the tech goes on meanwhile, when the person says yes, then it asks again and sends nothing",
    async (_name, status, ask, yes, next) => {
      const row = await openHeld(status);
      await press(inDialog("Change tech"));
      await press(inDialog(ask));
      api.answers.getJobDetail = detailsOf([{ ...row, status: next }]);

      await press(inCheck(yes));
      const before = moves().length;
      const isAskedAgain = check() !== null;
      await press(inCheck(yes));

      expect(before).toBe(0);
      expect(isAskedAgain).toBe(true);
      expect(moves()).toHaveLength(1);
    },
  );

  it("Given the job went to another tech while the question was open, when the person says yes, then nothing is sent and the panel says so", async () => {
    const row = await openHeld("on_the_way");
    await press(inDialog("Change tech"));
    await press(inDialog("Move to Carlos"));
    api.answers.getJobDetail = detailsOf([{ ...row, techId: MIKE, techName: "Mike" }]);

    await press(inCheck("Move to Carlos"));

    expect(moves()).toEqual([]);
    expect(words(dialog())).toContain("Couldn't change the tech");
  });

  it("Given the job lost its tech before Move, then nothing is sent, and the failure still names the move", async () => {
    const row = await openHeld();
    await press(inDialog("Change tech"));
    api.answers.getJobDetail = detailsOf([{ ...row, status: "new", techId: null, techName: null }]);

    await press(inDialog("Move to Carlos"));

    expect(moves()).toEqual([]);
    expect(words(dialog())).toContain("Couldn't change the tech");
  });

  it("Given two quick presses on Move, then one call is sent", async () => {
    await openHeld();
    await press(inDialog("Change tech"));
    const move = inDialog("Move to Carlos");

    act(() => {
      move?.click();
      move?.click();
    });
    await settle();

    expect(moves()).toEqual([MOVE]);
  });

  it("Given the panel is closed before the answer, when the move fails, then the page names the job", async () => {
    const answer = later();
    api.answers.takeBackJob = () => answer.promise;
    await openHeld();
    await press(inDialog("Change tech"));
    await press(inDialog("Move to Carlos"));
    await press(inDialog("Close"));

    answer.answer(failed("validation_failed"));
    await settle();

    expect(shown()).toMatch(/Couldn't change the tech.*Car key/);
  });

  it("Given the keyboard, then Change tech puts the focus on Keep, and Keep puts it back", async () => {
    await openHeld();
    inDialog("Change tech")?.focus();

    await press(inDialog("Change tech"));
    const opened = words(document.activeElement);
    await press(inDialog("Keep Dani"));

    expect(opened).toBe("Keep Dani");
    expect(words(document.activeElement)).toBe("Change tech");
  });

  it("Given someone without `job.assign`, then the tech shows with no Change", async () => {
    auth.businesses = { [A]: OWNER.filter((action) => action !== "job.assign") };

    await openHeld();

    expect(words(section("Tech"))).toContain("Dani");
    expect(inDialog("Change tech")).toBeUndefined();
  });
});

describe("Directions", () => {
  it("Given an address, when Map is pressed, then each map app is a link that opens in a new tab", async () => {
    await openHeld();

    await press(inDialog("Directions"));

    const links = [...document.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]')];
    expect(links.map(words)).toEqual(["Google Maps", "Apple Maps", "Waze"]);
    for (const link of links) {
      expect(link.href).toContain("88%20Elm%20St");
      expect(link.target).toBe("_blank");
      expect(link.rel).toBe("noopener noreferrer");
    }
  });
});

describe("copy", () => {
  const stubClipboard = (writeText: (text: string) => Promise<void>) => {
    const spy = vi.fn(writeText);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: spy }, onLine: true });
    return spy;
  };

  it("Given Details, then the phone, the address and all of it can be copied, and Copied is read out", async () => {
    const copied = stubClipboard(async () => undefined);
    await openHeld();

    const said = () => words(section("Details")?.querySelector('[role="status"]'));
    await press(inDialog("Copy the phone number"));
    const first = said();
    await press(inDialog("Copy the address"));
    const second = said();
    await press(inDialog("Copy all"));

    const [phone, address, all] = copied.mock.calls.map(([text]) => text);
    expect(phone).toMatch(/^\+1\d{10}$/);
    expect(address).toContain("88 Elm St");
    expect(all?.split("\n")).toEqual([
      expect.stringMatching(/^Car key #\d+$/),
      expect.stringContaining("Dec 22, 3:00 PM"),
      "Kevin Brooks",
      phone,
      address,
    ]);
    expect([first, second, said()]).toEqual(["Phone copied", "Address copied", "Copied"]);
  });

  it("Given the browser refuses, then it says so", async () => {
    stubClipboard(async () => Promise.reject(new Error("no")));
    await openHeld();

    await press(inDialog("Copy all"));

    expect(words(section("Details"))).toContain("Your browser didn't let us copy");
  });

  it("Given someone without `customer.view`, then nothing can be copied", async () => {
    await openHeld("accepted", { customer: null });

    const buttons = ["Copy all", "Copy the address", "Copy the phone number"].map(inDialog);
    expect(buttons).toEqual([undefined, undefined, undefined]);
  });
});
