// Spec: agent-os/specs/2026-12-24-0400-phone-business-settings (B476), acceptance.md "Me" and "The page".
// Screens and routes don't load in node, so their wiring is read from disk.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, router } from "../../../testing/fake-react";
import { en } from "../../i18n/en";
import { businessLook, businessRows } from "./business";
import {
  A,
  asked,
  B,
  details,
  failure,
  member,
  NAME,
  NOW,
  OFFLINE,
  OWNER,
  ownerMember,
  REFUSED_WORDS,
  reset,
  SERVER_ERROR,
  TECH,
  world,
} from "./fake-business";
import { useBusiness } from "./hooks/use-business";
import { useSettleUpSave } from "./hooks/use-settle-up-day";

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

interface Entry {
  name: string;
  isDirectory(): boolean;
}
// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL, options: { withFileTypes: true }): Entry[];
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const src = new URL("../../", import.meta.url);
/** The file's code without comments; a file that is not there yet is empty. */
const read = (path: string) => {
  const url = new URL(path, src);
  if (!fs.existsSync(url)) return "";
  return fs.readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
};

const LINE = "Prices, tech pay, receipts";
const row = (businessId: string, name: string) => ({
  businessId,
  name,
  line: LINE,
  href: `/business/${businessId}`,
});

const open = async (businessId = A) => {
  const screen = await mount(() => useBusiness(businessId));
  return {
    ...screen,
    /** The last render, not the one at open. */
    get current() {
      return screen.current;
    },
    get view() {
      return screen.current.view;
    },
    get parts() {
      const { view } = screen.current;
      return view.kind === "ready" ? view.parts : [];
    },
    get rows(): { label: string; value: string | null; href: string | null }[] {
      return this.parts.flatMap((part) => part.rows);
    },
    row(label: string) {
      return this.rows.find((one) => one.label === label);
    },
    value(label: string) {
      return this.row(label)?.value;
    },
  };
};
const READS = [
  "getBusinessDetails",
  "getBusinessSplit",
  "listJobTypes",
  "listJobTypePercents",
  "listMembers",
  "listInvites",
];
const readCounts = () => Object.fromEntries(READS.map((id) => [id, asked(id).length]));

describe("Me", () => {
  it('Given an owner of two businesses, then Me shows two rows, each with its initials, name and "Prices, tech pay, receipts", and each opens its own `/business/<id>`', () => {
    const rows = businessRows({ [A]: OWNER, [B]: OWNER }, [
      { id: B, name: "Second Shop" },
      { id: A, name: NAME },
    ]);

    // The API's order.
    expect(rows).toEqual([row(B, "Second Shop"), row(A, NAME)]);
    // The initials are the Avatar's, made from the name.
    const card = read("features/business-settings/components/BusinessRows.tsx");
    expect(card).toMatch(/avatar=\{[\w.]*name\}/);
    expect(card).toMatch(/router\.push\([\w.]*href\)/);
    expect(read("app/(tabs)/me.tsx")).toMatch(/<BusinessRows\b/);
    expect(read("app/business/[businessId]/index.tsx")).toMatch(/<BusinessScreen\b/);
  });

  it("Given a tech, then no business row shows", () => {
    const rows = businessRows({ [A]: TECH }, [{ id: A, name: NAME }]);

    expect(rows).toEqual([]);
  });

  it("Given a person who manages one business and is a tech in another, then only the first has a row", () => {
    const rows = businessRows({ [A]: OWNER, [B]: TECH }, [
      { id: B, name: "Second Shop" },
      { id: A, name: NAME },
    ]);

    expect(rows).toEqual([row(A, NAME)]);
  });

  it("Given only `team.manage` in a business, then its row shows", () => {
    const rows = businessRows({ [A]: ["team.manage"] }, [{ id: A, name: NAME }]);

    expect(rows).toEqual([row(A, NAME)]);
  });

  it('Given the names can\'t be read, then the rows say "Business 1" and "Business 2" and still open', () => {
    const rows = businessRows({ [B]: OWNER, [A]: OWNER }, undefined);

    expect(rows).toEqual([row(A, "Business 1"), row(B, "Business 2")]);
  });

  it("Given Me, then the loose Job types, Settle-up day and Team rows are gone, and the notification, account and help rows are still there", () => {
    const me = read("app/(tabs)/me.tsx");

    expect(me).not.toMatch(/JobTypesLink|SettleUpDayLink|TeamLink/);
    expect(me).toMatch(/<BusinessRows[\s\S]*<CustomersLink[\s\S]*<MeLinks/);
    // The notification rows are in the "Your account" card now (B354).
    expect(me).not.toMatch(/NotificationsLinks/);
    expect(read("features/me/me-links.ts")).toMatch(/"\/notifications"[\s\S]*help/i);
    for (const gone of [
      "features/business-settings/components/JobTypesLink.tsx",
      "features/business-settings/components/SettleUpDayLink.tsx",
      "features/team/components/TeamLink.tsx",
    ]) {
      expect(read(gone)).toBe("");
    }
  });
});

describe("The page", () => {
  it('Given an owner with everything set, then "What customers see" has Name and phone, Address and Google reviews; "Work and pay" Job types and prices, Tech share and Settle-up day; "People" Team and Invite a tech; "Region" Time zone; and the title is the business\'s name', async () => {
    const page = await open();

    expect(page.view).toMatchObject({ kind: "ready", title: NAME, offline: null, retry: null });
    expect(page.parts.map((part) => [part.title, part.rows.map((one) => one.label)])).toEqual([
      ["What customers see", ["Name and phone", "Address", "Google reviews"]],
      [
        "Work and pay",
        ["Job types and prices", "Tech share", "Settle-up day", "Who keeps the tax"],
      ],
      ["People", ["Team", "Invite a tech"]],
      ["Region", ["Time zone"]],
    ]);
  });

  it('Given 5 job types, a default of 35%, Friday, 3 active techs and America/Chicago, then the values are "5", "35%", "Friday", "3 techs" and "Central"', async () => {
    const page = await open();

    const values = ["Job types and prices", "Tech share", "Settle-up day", "Team", "Time zone"].map(
      (label) => page.value(label),
    );

    expect(values).toEqual(["5", "35%", "Friday", "3 techs", "Central"]);
  });

  it('Given no address and no Google place, then both say "Not set"; given a place, then "On"', async () => {
    world.data.details[A] = details(A, { address: null, googlePlace: null });
    const bare = await open();
    const without = [bare.value("Address"), bare.value("Google reviews")];
    reset();

    const full = await open();

    expect(without).toEqual(["Not set", "Not set"]);
    expect(full.value("Google reviews")).toBe("On");
    expect(full.value("Address")).toBeNull();
    expect(full.value("Name and phone")).toBeNull();
  });

  it('Given a turned off tech and an owner who takes jobs, then Team does not count them; given no techs, then "No techs yet"', async () => {
    world.data.members = [ownerMember(), member("Dani"), member("Old Tom", { active: false })];
    const one = await open();
    const counted = one.value("Team");
    reset();
    world.data.members = [ownerMember()];

    const none = await open();

    expect(counted).toBe("1 tech");
    expect(none.value("Team")).toBe("No techs yet");
  });

  it("Given a saved time zone outside the US list, then the row says its city", async () => {
    world.data.details[A] = details(A, { timeZone: "America/Argentina/Buenos_Aires" });

    const page = await open();

    expect(page.value("Time zone")).toBe("Buenos Aires");
  });

  it("Given each row, when pressed, then its own page opens for this business: Job types, Team and Invite a tech open the screens of today, Settle-up day its sheet", async () => {
    const page = await open(A);

    const hrefs = Object.fromEntries(page.rows.map((one) => [one.label, one.href]));

    expect(hrefs).toEqual({
      "Name and phone": `/business/${A}/contact`,
      Address: `/business/${A}/address`,
      "Google reviews": `/business/${A}/reviews`,
      "Job types and prices": `/job-types/${A}`,
      "Tech share": `/business/${A}/share`,
      "Settle-up day": null,
      "Who keeps the tax": `/business/${A}/tax`,
      Team: `/team/${A}`,
      "Invite a tech": `/team/invite/${A}`,
      "Time zone": `/business/${A}/time-zone`,
    });
    const screen = read("features/business-settings/screens/BusinessScreen.tsx");
    expect(screen).toMatch(/router\.push\(/);
    expect(screen).toMatch(/<SettleUpDaySheet\b/);
    expect(read("app/business/[businessId]/[part].tsx")).toMatch(/<BusinessEditScreen\b/);
    const layout = read("app/_layout.tsx");
    const signedIn = layout.slice(layout.indexOf('guard={screen === "tabs"}'));
    expect(signedIn).toContain('name="business/[businessId]/index"');
    expect(signedIn).toContain('name="business/[businessId]/[part]"');
  });

  it('Given one read fails, then only its rows say "Couldn\'t load", the others work, and Try again asks only what failed', async () => {
    world.answers.getBusinessSplit = SERVER_ERROR;
    const page = await open();
    const before = readCounts();
    const shown = Object.fromEntries(page.rows.map((one) => [one.label, one.value]));
    const retry = page.view.kind === "ready" ? page.view.retry : null;

    delete world.answers.getBusinessSplit;
    page.current.retry();
    await page.settle(5000);

    expect(shown).toMatchObject({
      "Tech share": "Couldn't load",
      "Job types and prices": "5",
      "Settle-up day": "Friday",
      Team: "3 techs",
      "Time zone": "Central",
    });
    expect(Object.values(shown).filter((value) => value === "Couldn't load")).toHaveLength(1);
    expect(page.row("Team")?.href).toBe(`/team/${A}`);
    expect(retry).toBe("Try again");
    expect(readCounts()).toEqual({
      ...before,
      getBusinessSplit: (before.getBusinessSplit ?? 0) + 1,
    });
    expect(page.value("Tech share")).toBe("35%");
    expect(page.view).toMatchObject({ retry: null });
  });

  it("Given the phone is offline after a read, then the last values stay with a line that says so", async () => {
    const page = await open();

    for (const id of [...READS, "listMyBusinesses"]) world.answers[id] = OFFLINE;
    page.current.pull();
    await page.settle(5000);

    expect(page.value("Tech share")).toBe("35%");
    expect(page.value("Team")).toBe("3 techs");
    expect(page.value("Time zone")).toBe("Central");
    expect(page.view).toMatchObject({ kind: "ready", offline: expect.stringMatching(/offline/i) });
  });

  it("Given a read is refused after it worked, then the page says the owner manages this business and nothing read before shows, also when the next read is offline", async () => {
    // One read at a time: the others still answer, and still show nothing.
    for (const one of READS) {
      reset();
      const page = await open();
      expect(page.value("Tech share")).toBe("35%");

      world.answers[one] = failure(403, "permission_denied");
      page.current.pull();
      await page.settle(5000);
      const refused = JSON.stringify(page.view);
      for (const id of READS) world.answers[id] = OFFLINE;
      page.current.pull();
      await page.settle(5000);

      for (const shown of [refused, JSON.stringify(page.view)]) {
        expect(shown, one).toContain('"kind":"refused"');
        expect(shown, one).toContain(REFUSED_WORDS);
        expect(shown, one).not.toMatch(/35%|3 techs|Central|Friday|Greenville/);
      }
    }
  });

  it("Given the Settle-up day save is refused while the page is open, then the page says the owner manages this business and nothing read before shows; given the page was closed, then nothing is written", async () => {
    const refusedDay = async (leave: boolean) => {
      reset();
      world.answers.updateBusinessDetails = failure(403, "permission_denied");
      const screen = await mount(() => ({ page: useBusiness(A), day: useSettleUpSave(A, 5) }));
      screen.current.day.pick(1);
      await screen.settle();
      const done = await screen.current.day.save();
      if (leave) screen.unmount();
      if (done?.kind === "gone") screen.current.page.refuse(done.refused);
      return screen;
    };
    const kept = (screen: Awaited<ReturnType<typeof refusedDay>>) =>
      screen.client.getQueryData(["businessDetails", A]);

    const left = await refusedDay(true);
    const afterLeaving = kept(left);
    const open = await refusedDay(false);
    await open.settle();

    expect(afterLeaving).toEqual(details(A));
    expect(kept(open)).toEqual({ refused: "permission_denied" });
    expect(open.current.page.view).toEqual({
      kind: "refused",
      text: expect.stringContaining(REFUSED_WORDS),
    });
    // The sheet hands its outcome to the page here.
    expect(read("features/business-settings/screens/BusinessScreen.tsx")).toMatch(
      /done\?\.kind === "gone"\) refuse\(done\.refused\)/,
    );
  });

  it('Given Team is opened from the page, then Back reads "Business" and goes back to it', async () => {
    const page = await open();
    const team = read("features/team/screens/TeamScreen.tsx");

    const key = team.match(/parent=\{\{\s*label: t\("([^"]+)"\)/)?.[1] as keyof typeof en;

    expect(page.row("Team")?.href).toBe(`/team/${A}`);
    expect(en[key]).toBe("Business");
    // The press itself: features/shell/way-back.test.ts.
    expect(team).toContain("href: `/business/${businessId}`");
  });
});

// These rows were on Me (B299, B195, B38/B480); their old tests moved here, as shape.md lists.
describe("The rows that moved from Me to Business settings", () => {
  it('Given an owner of two businesses, then each has its own "Job types and prices", "Settle-up day" and "Team" rows', async () => {
    reset({ [A]: OWNER, [B]: OWNER });
    world.data.details[B] = details(B, { settleUp: { weekday: 1, nextOn: "2026-12-28" } });

    const page = await open(B);

    expect(page.row("Job types and prices")?.href).toBe(`/job-types/${B}`);
    expect(page.row("Team")?.href).toBe(`/team/${B}`);
    expect(page.value("Settle-up day")).toBe("Monday");
  });

  it("Given a tech or a dispatcher, then there are none of these rows", async () => {
    reset({ [A]: ["job.create", "job.assign", "job.view_all"] });

    const page = await open();

    expect(page.view.kind).toBe("refused");
    expect(page.rows).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Me and settings on the phone", B935).
describe("the new look", () => {
  it("Given the page, then what customers see says what is saved under its name, and the zone stands with techs and money", async () => {
    const screen = await open();
    const parts = businessLook(screen.parts, screen.current.reads);

    expect(parts.map(({ title }) => title)).toEqual([
      "On receipts and invoices",
      "Techs and money",
      "People",
    ]);
    expect(parts[0]?.rows.map(({ line }) => line)).toEqual([
      "512-555-0142",
      "1910 Greenville Ave",
      "We ask happy customers",
    ]);
    expect(parts[1]?.rows.at(-1)).toMatchObject({ label: "Time zone", value: "Central" });
    expect(parts.flatMap(({ rows }) => rows)).toHaveLength(screen.rows.length);
  });
});
