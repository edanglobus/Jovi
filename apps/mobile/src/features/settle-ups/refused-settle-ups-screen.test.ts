// Spec: agent-os/specs/2026-12-26-1510-phone-money-refused (B731): the settle-ups list, one settle-up and My
// settle-ups drop what the API refuses. The real routes, screens and hooks run on a fake API.
// Also agent-os/specs/2026-12-26-1915-phone-refusal-leftovers (B743): an opened settle-up, the settle-up day,
// and a list left early.
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import {
  getSettleUp,
  listBalances,
  listHistoryMonths,
  listSettleUps,
  type SettleUp,
} from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  open,
  type Page,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import HistoryRoute from "../../app/history";
import SettleUpsRoute from "../../app/settle-ups";
import SettleUpRoute from "../../app/settle-ups/[settlementId]";
import MySettleUpsRoute from "../../app/settle-ups/mine";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  ...(await vi.importActual<object>("../shell/hooks/use-business-name")),
  shareDeviceNow: () => ({}),
}));

const NOW = "2026-12-22T20:10:00.000Z";
const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a3";
const AVI = "0193b6a0-7c00-7000-8000-0000000000a0";
const SETTLE_UP = "0193b6a0-7c00-7000-8000-000000000d01";
const ZONE = "America/Chicago";
const REFUSED = "You can't see settle-ups here any more.";

/** Every way the API says the person may no longer see it. */
const REFUSALS = [
  ["not_found", 404],
  ["permission_denied", 403],
  ["no_business", 403],
] as const;
const refuse = () => bad("permission_denied", 403);
const offline = () => bad("service_unavailable");
const failed = () => bad("internal_error", 500);
const NO_ANSWERS = [
  { way: "has no network", isOffline: true, answer: offline },
  { way: "gets a 500", isOffline: false, answer: failed },
];

const settleUp = (n: number, parts: Partial<SettleUp> = {}): SettleUp => ({
  id: `0193b6a0-7c00-7000-8000-000000000d0${n}`,
  businessId: A,
  techId: DANI,
  techName: "Dani",
  amountCents: -41_650,
  entryCount: 9,
  jobs: 9,
  firstMoveAt: "2026-12-07T15:00:00.000Z",
  closedAt: "2026-12-12T22:00:00.000Z",
  closedBy: AVI,
  ...parts,
});
/** Throws when the API could not send it, as each answer below. */
const listPage = (items: SettleUp[], nextCursor: string | null = null) =>
  good(
    listSettleUps.response.schema.parse({
      items,
      nextCursor,
      timeZone: ZONE,
      techs: [
        { techId: DANI, name: "Dani" },
        { techId: CARLOS, name: "Carlos" },
      ],
    }),
  );
const oneSettleUp = () =>
  good(
    getSettleUp.response.schema.parse({
      timeZone: ZONE,
      settleUp: settleUp(1),
      closedByName: "Avi",
      totals: {
        jobsClosed: 1,
        collectedCents: 180_000,
        partsPaidBackCents: 24_000,
        techShareCents: 67_900,
      },
      jobs: [
        {
          jobId: "0193b6a0-7c00-7000-8000-000000000c01",
          number: 1043,
          jobType: "Rekey",
          closedAt: "2026-12-12T15:00:00.000Z",
          paymentMethod: "cash",
          amountCents: 42_000,
        },
      ],
    }),
  );
const myBalance = () =>
  good(
    listBalances.response.schema.parse({
      balances: [
        { techId: seen.userId, techName: "Me", balanceCents: 6_300, jobs: 2, settledAt: null },
      ],
    }),
  );
const months = () =>
  good(
    listHistoryMonths.response.schema.parse({
      timeZone: ZONE,
      scope: "own",
      years: [],
      months: [],
      settleUp: { weekday: 5, nextOn: "2026-12-25" },
    }),
  );

let api: ReturnType<typeof fakeRoutes>;

beforeEach(async () => {
  await start(NOW);
  signInAs(seen.userId);
  seen.businesses = { [A]: ["balance.view_own", "balance.view_all"] };
  api = fakeRoutes({
    listSettleUps: () => listPage([settleUp(1)]),
    getSettleUp: oneSettleUp,
    listBalances: myBalance,
    listHistoryMonths: months,
    listMyBusinesses: () => good({ businesses: [] }),
  });
});
afterEach(async () => {
  await leave();
  signInAs(null);
  (seen.client as QueryClient).clear();
  vi.useRealTimers();
});

const openList = () => open(SettleUpsRoute);
const openOne = () => open(SettleUpRoute, { settlementId: SETTLE_UP });
const openMine = () => {
  seen.businesses = { [A]: ["balance.view_own"] };
  api.routes.listSettleUps = () =>
    listPage([settleUp(1, { techId: seen.userId, techName: "Me", amountCents: 41_650 })]);
  return open(MySettleUpsRoute);
};
// "Carlos" is only a chip.
const LIST = ["All techs", "Carlos", "Dani", "$416.50"];
const ONE = ["Dani", "Avi", "$416.50", "$1,800.00", "$679.00", "#1043", "Export this settle-up"];
/** The same one, as its tech reads it. */
const OWN_ONE = ["Avi", "$416.50", "$1,800.00", "$679.00", "#1043", "Export this settle-up"];
const MINE = ["The business owes you", "$63.00", "The business paid you", "$416.50"];

async function readAgain() {
  void (seen.client as QueryClient).invalidateQueries();
  await settle();
}
/** This read gives this answer from now on, and the screen reads again. */
async function answerWith(id: string, answer: (typeof api.routes)[string]) {
  api.routes[id] = answer;
  await readAgain();
}

/** An answer is not asked again for 30 seconds, as in the app. */
const keepFresh = () =>
  (seen.client as QueryClient).setDefaultOptions({
    queries: { retry: false, staleTime: 30_000 },
  });

/** Every read fails the same way from now on, and the screen reads again. */
async function loseAll({ isOffline, answer }: { isOffline: boolean; answer: () => unknown }) {
  seen.offline = isOffline;
  for (const id of Object.keys(api.routes)) api.routes[id] = answer;
  await readAgain();
}
const noNetwork = () => loseAll({ isOffline: true, answer: offline });

/** What the page says, with the techs to pick from. */
const textOf = (page: Page) => [page.text(), ...page.chips()].join(" | ");

/** Which of these texts are on the page: all of them before, none after a refusal. */
const shown = (page: Page, texts: readonly string[]) =>
  texts.filter((text) => textOf(page).includes(text));

/** Refuses one read, then takes the network away: what each step shows. */
async function refuseThenLose(page: Page, id: string, code: string, status: number) {
  await answerWith(id, () => bad(code, status));
  const refused = textOf(page);
  const canRetry = page.canPress("Try again");
  await noNetwork();
  return { refused, canRetry, later: textOf(page) };
}
const heldIn = (text: string, texts: readonly string[]) =>
  texts.filter((one) => text.includes(one));

describe("the settle-ups list", () => {
  it.each(REFUSALS)(
    "Given the settle-ups list, when it is refused (%s), then rows and tech chips are gone, also after a next read with no network",
    async (code, status) => {
      const page = await openList();
      const before = shown(page, LIST);

      const { refused, canRetry, later } = await refuseThenLose(
        page,
        "listSettleUps",
        code,
        status,
      );

      expect(before).toEqual(LIST);
      expect(heldIn(refused, LIST)).toEqual([]);
      expect(refused).toContain(REFUSED);
      expect(canRetry).toBe(true);
      expect(heldIn(later, LIST)).toEqual([]);
    },
  );

  it("Given a loaded list, when its next page is refused, then the rows and chips are gone", async () => {
    api.routes.listSettleUps = ({ query }) =>
      query?.cursor === undefined ? listPage([settleUp(1)], "second") : refuse();
    const page = await openList();
    const before = shown(page, LIST);

    page.scrollToEnd();
    await settle();

    expect(before).toEqual(LIST);
    expect(api.asked("listSettleUps").at(-1)?.query?.cursor).toBe("second");
    expect(shown(page, LIST)).toEqual([]);
  });

  it("Given every tech's settle-ups read before, when one tech's are refused, then opening the list again with no network shows no name or amount", async () => {
    keepFresh();
    const page = await openList();
    const before = shown(page, LIST);
    api.routes.listSettleUps = refuse;
    await page.pick("Dani");
    const refused = shown(page, LIST);
    await leave();

    seen.offline = true;
    api.routes.listSettleUps = offline;
    const again = await openList();

    expect(before).toEqual(LIST);
    expect(refused).toEqual([]);
    expect(shown(again, LIST)).toEqual([]);
  });

  it("Given a refused list, when access is back and the list is opened again right away, then the rows show", async () => {
    keepFresh();
    const page = await openList();
    await answerWith("listSettleUps", refuse);
    const refused = shown(page, LIST);
    await leave();

    api.routes.listSettleUps = () => listPage([settleUp(1)]);
    const again = await openList();

    expect(refused).toEqual([]);
    expect(shown(again, LIST)).toEqual(LIST);
  });
});

describe("one settle-up", () => {
  it.each(REFUSALS)(
    "Given one settle-up, when it is refused (%s), then its name, amounts, jobs and Export are gone, also after a next read with no network",
    async (code, status) => {
      const page = await openOne();
      const before = shown(page, ONE);

      const { refused, canRetry, later } = await refuseThenLose(page, "getSettleUp", code, status);

      expect(before).toEqual(ONE);
      expect(heldIn(refused, ONE)).toEqual([]);
      expect(refused).toContain(REFUSED);
      expect(canRetry).toBe(true);
      expect(heldIn(later, ONE)).toEqual([]);
    },
  );
});

describe("My settle-ups", () => {
  it.each(
    [
      { read: "balance", id: "listBalances" },
      { read: "list", id: "listSettleUps" },
    ].flatMap((one) => REFUSALS.map(([code, status]) => ({ ...one, code, status }))),
  )(
    "Given My settle-ups, when the $read is refused ($code), then the balance and the list are gone, also after a next read with no network",
    async ({ id, code, status }) => {
      const page = await openMine();
      const before = shown(page, MINE);

      const { refused, canRetry, later } = await refuseThenLose(page, id, code, status);

      expect(before).toEqual(MINE);
      expect(heldIn(refused, MINE)).toEqual([]);
      expect(refused).toContain(REFUSED);
      expect(canRetry).toBe(true);
      expect(heldIn(later, MINE)).toEqual([]);
    },
  );
});

describe("a list left before its refusal lands", () => {
  it("Given two techs' settle-ups read before, when one is asked again, the screen is left and the refusal then lands, then the other shows no name or amount with no network", async () => {
    api.routes.listSettleUps = ({ query }) =>
      listPage([
        query?.techId === CARLOS
          ? settleUp(2, { techId: CARLOS, techName: "Carlos", amountCents: -9_900 })
          : settleUp(1),
      ]);
    const other = await openList();
    await other.pick("Dani");
    const before = shown(other, LIST);
    const first = await openList();
    await first.pick("Carlos");
    const read = shown(first, ["$99.00"]);
    // Past the 30 seconds a list is not asked again.
    await settle(31_000);
    const late = held();
    api.routes.listSettleUps = late.route;
    const asked = api.asked("listSettleUps").length;
    await first.pick("All techs");
    await first.pick("Carlos");
    const askedAgain = api.asked("listSettleUps").slice(asked);
    await first.close();

    late.answer(refuse());
    await settle();
    await noNetwork();

    expect(before).toEqual(LIST);
    expect(read).toEqual(["$99.00"]);
    expect(askedAgain.at(-1)?.query?.techId).toBe(CARLOS);
    expect(shown(other, LIST)).toEqual([]);
  });
});

describe("one opened settle-up", () => {
  async function openWithNoNetwork() {
    seen.offline = true;
    for (const id of Object.keys(api.routes)) api.routes[id] = offline;
    return openOne();
  }

  it.each(REFUSALS)(
    "Given a settle-up opened before, when the settle-ups list is refused (%s), then opening it with no network shows no name, amount, job or Export",
    async (code, status) => {
      const before = shown(await openOne(), ONE);
      await leave();
      await openList();
      await answerWith("listSettleUps", () => bad(code, status));
      await leave();

      const again = await openWithNoNetwork();

      expect(before).toEqual(ONE);
      expect(shown(again, ONE)).toEqual([]);
    },
  );

  it.each([
    { read: "balance", id: "listBalances" },
    { read: "list", id: "listSettleUps" },
  ])(
    "Given a settle-up opened before, when My settle-ups' $read is refused, then opening it with no network shows no name, amount, job or Export",
    async ({ id }) => {
      seen.businesses = { [A]: ["balance.view_own"] };
      const before = shown(await openOne(), OWN_ONE);
      await leave();
      await openMine();
      await answerWith(id, refuse);
      await leave();

      const again = await openWithNoNetwork();

      expect(before).toEqual(OWN_ONE);
      expect(shown(again, OWN_ONE)).toEqual([]);
    },
  );

  it("Given a settle-up gone because the list was refused, when access is back and it is opened again right away, then it shows", async () => {
    keepFresh();
    await openOne();
    await leave();
    await openList();
    await answerWith("listSettleUps", refuse);
    await leave();

    const onItsWay = held();
    api.routes.getSettleUp = onItsWay.route;
    const again = await openOne();
    const waiting = shown(again, ONE);
    onItsWay.answer(oneSettleUp());
    await settle();

    expect(waiting).toEqual([]);
    expect(shown(again, ONE)).toEqual(ONE);
  });

  it("Pin: given the settle-ups list and one settle-up, when only that one is refused, then the list stays", async () => {
    const list = await openList();
    const one = await openOne();

    await answerWith("getSettleUp", refuse);

    expect(shown(one, ONE.slice(1))).toEqual([]);
    expect(one.text()).toContain(REFUSED);
    expect(shown(list, LIST)).toEqual(LIST);
  });
});

describe("the settle-up day", () => {
  const DAY = "Settle on Fri, Dec 25";

  it("Given My settle-ups with a settle-up day, when `historyMonths` is refused and the next read has no network, then the day is gone and the balance stays", async () => {
    const page = await openMine();
    const before = shown(page, [DAY, ...MINE]);

    await answerWith("listHistoryMonths", refuse);
    const refused = shown(page, [DAY, ...MINE]);
    await noNetwork();

    expect(before).toEqual([DAY, ...MINE]);
    expect(refused).toEqual(MINE);
    expect(shown(page, [DAY, ...MINE])).toEqual(MINE);
  });

  it("Given a refused months list in History, when My settle-ups opens with no network, then it opens with no settle-up day and does not crash", async () => {
    const before = shown(await openMine(), [DAY, ...MINE]);
    await leave();
    const history = await open(HistoryRoute);
    await answerWith("listHistoryMonths", refuse);
    const refused = history.text();
    await leave();

    seen.offline = true;
    for (const id of Object.keys(api.routes)) api.routes[id] = offline;
    const again = await open(MySettleUpsRoute);

    expect(before).toEqual([DAY, ...MINE]);
    expect(refused).toContain("You no longer have access to this business.");
    expect(shown(again, [DAY, ...MINE])).toEqual(MINE);
  });
});

describe("permissions", () => {
  it("Given two businesses read before, when A's settle-ups list is refused, then B's settle-ups and opened settle-up stay", async () => {
    const as = (businessId: string) => {
      seen.businesses = { [businessId]: ["balance.view_own", "balance.view_all"] };
    };
    as(B);
    await openList();
    await openOne();
    await leave();
    as(A);
    await openOne();
    const list = await openList();
    await answerWith("listSettleUps", refuse);
    const refused = list.text();
    await leave();

    seen.offline = true;
    for (const id of Object.keys(api.routes)) api.routes[id] = offline;
    as(B);
    const bList = await openList();
    const bOne = await openOne();

    expect(refused).toContain(REFUSED);
    expect(shown(bList, LIST)).toEqual(LIST);
    expect(shown(bOne, ONE)).toEqual(ONE);
  });
});

describe("unchanged", () => {
  it.each(
    [
      { screen: "the settle-ups list", openIt: openList, holds: LIST },
      { screen: "one settle-up", openIt: openOne, holds: ONE },
      { screen: "My settle-ups", openIt: openMine, holds: MINE },
    ].flatMap((one) => NO_ANSWERS.map((way) => ({ ...one, ...way }))),
  )(
    "Pin: given $screen with data, when a read $way, then the data stays as today",
    async ({ openIt, holds, ...way }) => {
      const page = await openIt();
      const before = shown(page, holds);

      await loseAll(way);

      expect(before).toEqual(holds);
      expect(shown(page, holds)).toEqual(holds);
    },
  );
});

// Spec: agent-os/specs/2026-12-27-2200-money-pages
describe("one settle-up", () => {
  it("Given it is read, then it opens with who paid whom and the amount, then its jobs, how it adds up, and Export", async () => {
    const page = await openOne();

    expect(page.parts("AmountCard")).toEqual([
      expect.objectContaining({ label: "Dani paid you", amount: "$416.50" }),
    ]);
    expect(page.words()).toEqual(expect.arrayContaining(["Rekey · #1043", "How it adds up"]));
    expect(page.canPress("Export this settle-up")).toBe(true);
  });
});
