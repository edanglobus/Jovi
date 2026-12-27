// B194 acceptance, phone side: the logic the Settle-ups and One settle-up screens call. The API
// decides the lists, the totals and the file; this builds the asks, the words and the states.
// Spec: agent-os/specs/2026-12-19-0130-phone-settle-ups
import {
  exportSettlement,
  getSettleUp,
  listSettleUps,
  type SettlementExport,
  type SettleUp,
  type SettleUpDetail,
  type SettleUpJob,
  XLSX_MIME_TYPE,
} from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import {
  askSettleUp,
  askSettleUps,
  canOpenSettleUps,
  jobsShown,
  nextSettleUpsCursor,
  runSettleUpExport,
  settleDirection,
  settleUpChips,
  settleUpExportState,
  settleUpGroups,
  settleUpHeader,
  settleUpJobRoute,
  settleUpJobRow,
  settleUpPeriod,
  settleUpRow,
  settleUpsEmpty,
  settleUpsLookBack,
  settleUpsRoute,
  settleUpsState,
  settleUpTotalRows,
} from "./settle-ups";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a3";
const ZONE = "America/New_York";
const NOW = new Date("2026-12-18T12:00:00Z");

let counter = 0;
const settleUp = (parts: Partial<SettleUp> = {}): SettleUp => {
  counter += 1;
  return {
    id: `0193b6a0-7c00-7000-8000-${String(0xd00 + counter).padStart(12, "0")}`,
    businessId: BUSINESS,
    techId: DANI,
    techName: "Dani",
    amountCents: -41650,
    entryCount: 9,
    jobs: 9,
    firstMoveAt: "2026-12-07T15:00:00.000Z",
    closedAt: "2026-12-13T01:00:00.000Z",
    closedBy: "0193b6a0-7c00-7000-8000-0000000000a0",
    ...parts,
  };
};

const jobRow = (n: number): SettleUpJob => ({
  jobId: `0193b6a0-7c00-7000-8000-${String(0xc00 + n).padStart(12, "0")}`,
  number: 1040 + n,
  jobType: n === 3 ? "Water heater repair" : "Rekey",
  closedAt: "2026-12-12T15:00:00.000Z",
  paymentMethod: "cash",
  amountCents: 42000,
});

const detail = (parts: Partial<SettleUpDetail> = {}): SettleUpDetail => ({
  timeZone: ZONE,
  settleUp: settleUp({ closedAt: "2026-12-13T01:00:00.000Z" }),
  closedByName: "Avi",
  totals: {
    jobsClosed: 9,
    collectedCents: 180000,
    partsPaidBackCents: 24000,
    techShareCents: 67900,
  },
  jobs: Array.from({ length: 9 }, (_, i) => jobRow(i + 1)),
  ...parts,
});

/** Stands in for api.call: keeps what was asked. */
function fakeCall() {
  const asked: { routeId: string; input: unknown }[] = [];
  const call = async (route: { id: string }, input: unknown) => {
    asked.push({ routeId: route.id, input });
    return { ok: true as const, value: {} };
  };
  return { asked, call };
}

describe("settle-ups asks", () => {
  it("Given the chips All techs and Dani, when the screen loads or the owner taps Dani, then listSettleUps is asked with the business and no `techId` or Dani's `techId`, and with the cursor of the next page", async () => {
    const { asked, call } = fakeCall();

    await askSettleUps(call, BUSINESS, null, undefined);
    await askSettleUps(call, BUSINESS, DANI, "next-page");

    expect(asked.map((a) => a.routeId)).toEqual([listSettleUps.id, listSettleUps.id]);
    expect(asked[0]?.input).toEqual({ query: { businessId: BUSINESS } });
    expect(asked[1]?.input).toEqual({
      query: { businessId: BUSINESS, techId: DANI, cursor: "next-page" },
    });
  });

  it("Given a settle-up, when its screen opens, then getSettleUp is asked with its id and the business", async () => {
    const { asked, call } = fakeCall();

    await askSettleUp(call, BUSINESS, "0193b6a0-7c00-7000-8000-0000000000d1");

    expect(asked).toEqual([
      {
        routeId: getSettleUp.id,
        input: {
          params: { settlementId: "0193b6a0-7c00-7000-8000-0000000000d1" },
          query: { businessId: BUSINESS },
        },
      },
    ]);
  });
});

describe("Settle-ups screen", () => {
  it('Given settle-ups closed in December and November, when the owner opens Settle-ups, then they show under "December · 3 settle-ups" and "November · 2 settle-ups", newest first', () => {
    const items = [
      settleUp({ closedAt: "2026-12-12T20:00:00.000Z" }),
      settleUp({ closedAt: "2026-12-08T20:00:00.000Z" }),
      settleUp({ closedAt: "2026-12-02T20:00:00.000Z" }),
      // 22:00 on Nov 30 in New York is already December in UTC: groups follow the business zone.
      settleUp({ closedAt: "2026-12-01T03:00:00.000Z" }),
      settleUp({ closedAt: "2026-11-20T20:00:00.000Z" }),
    ];

    const groups = settleUpGroups(items, ZONE, NOW);

    expect(groups.map((g) => g.title)).toEqual([
      "December · 3 settle-ups",
      "November · 2 settle-ups",
    ]);
    expect(groups.map((g) => g.rows.map((r) => r.id))).toEqual([
      items.slice(0, 3).map((i) => i.id),
      items.slice(3).map((i) => i.id),
    ]);
  });

  it("Given a month in another year, when shown, then the header reads December 2025", () => {
    const groups = settleUpGroups(
      [settleUp({ closedAt: "2025-12-12T20:00:00.000Z", firstMoveAt: "2025-12-07T20:00:00.000Z" })],
      ZONE,
      NOW,
    );

    expect(groups[0]?.title).toBe("December 2025 · 1 settle-up");
  });

  it('Given a settle-up with `firstMoveAt` Dec 7 and `closedAt` Dec 13 in the business time zone, when shown, then its period reads "Dec 7–13"; Nov 30 to Dec 6 reads "Nov 30–Dec 6"', () => {
    const sameMonth = settleUpPeriod(
      "2026-12-08T03:30:00.000Z",
      "2026-12-13T22:00:00.000Z",
      ZONE,
      NOW,
    );
    const acrossMonths = settleUpPeriod(
      "2026-11-30T15:00:00.000Z",
      "2026-12-07T04:30:00.000Z",
      ZONE,
      NOW,
    );
    const oneDay = settleUpPeriod(
      "2026-12-12T15:00:00.000Z",
      "2026-12-12T22:00:00.000Z",
      ZONE,
      NOW,
    );
    const acrossYears = settleUpPeriod(
      "2025-12-29T15:00:00.000Z",
      "2026-01-03T22:00:00.000Z",
      ZONE,
      NOW,
    );

    expect(sameMonth).toBe("Dec 7–13");
    expect(acrossMonths).toBe("Nov 30–Dec 6");
    expect(oneDay).toBe("Dec 12");
    expect(acrossYears).toBe("Dec 29, 2025–Jan 3");
  });

  it('Given a settle-up with `amountCents` -41650 for Dani, when shown, then the row reads "$416.50" and "Dani paid you"', () => {
    const row = settleUpRow(settleUp({ amountCents: -41650 }), ZONE, NOW);

    expect(row.amount).toBe("$416.50");
    expect(row.direction).toBe("Dani paid you");
    expect(row.name).toBe("Dani");
    expect(row.initial).toBe("D");
    expect(row.period).toBe("Dec 7–12 · 9 jobs");
  });

  it('Given a settle-up with `amountCents` 6300 for Carlos, when shown, then the row reads "$63.00" and "You paid Carlos"', () => {
    const row = settleUpRow(
      settleUp({ techId: CARLOS, techName: "Carlos", amountCents: 6300 }),
      ZONE,
      NOW,
    );

    expect(row.amount).toBe("$63.00");
    expect(row.direction).toBe("You paid Carlos");
    expect(settleDirection(6300, "Carlos")).toBe("You paid Carlos");
  });

  it('Given a settle-up with `amountCents` 0, when shown, then the row reads "All settled"', () => {
    const row = settleUpRow(settleUp({ amountCents: 0 }), ZONE, NOW);

    expect(row.direction).toBe("All settled");
    expect(settleDirection(0, "Dani")).toBe("All settled");
  });

  it('Given a settle-up of a deleted tech, when shown, then the name reads "Removed person"', () => {
    const row = settleUpRow(settleUp({ techName: null }), ZONE, NOW);

    expect(row.name).toBe("Removed person");
    expect(row.initial).toBe("?");
  });

  it("Given the chips \"All techs\", Dani, Mike, when the owner taps Dani, then only Dani's settle-ups show and Dani's chip is selected", async () => {
    const techs = [
      { techId: DANI, name: "Dani" },
      { techId: MIKE, name: "Mike" },
    ];
    const { asked, call } = fakeCall();

    const before = settleUpChips(techs, null);
    const after = settleUpChips(techs, DANI);
    await askSettleUps(call, BUSINESS, DANI, undefined);

    expect(before.map((c) => [c.label, c.selected])).toEqual([
      ["All techs", true],
      ["Dani", false],
      ["Mike", false],
    ]);
    expect(after.map((c) => [c.label, c.selected])).toEqual([
      ["All techs", false],
      ["Dani", true],
      ["Mike", false],
    ]);
    expect(after.map((c) => c.techId)).toEqual([null, DANI, MIKE]);
    expect(asked[0]?.input).toEqual({ query: { businessId: BUSINESS, techId: DANI } });
  });

  it("Given a chip of a deleted tech, when shown, then it reads Removed person", () => {
    const chips = settleUpChips([{ techId: DANI, name: null }], null);

    expect(chips[1]?.label).toBe("Removed person");
  });

  it('Given no settle-up, when the owner opens Settle-ups, then "No settle-ups yet" and "When you close a week with a tech on Balances, it shows here with its jobs." show, with no button', () => {
    const view = settleUpsState({ items: [], isPending: false, errorCode: null, offline: false });
    const empty = settleUpsEmpty();

    expect(view).toBe("empty");
    expect(empty.title).toBe("No settle-ups yet");
    expect(empty.body).toBe(
      "When you close a week with a tech on Balances, it shows here with its jobs.",
    );
    expect(empty).not.toHaveProperty("action");
  });

  it("Given more pages, when the owner scrolls to the end, then the next page loads under the same month groups", () => {
    const first = [settleUp({ closedAt: "2026-12-12T20:00:00.000Z" })];
    const second = [settleUp({ closedAt: "2026-12-05T20:00:00.000Z" })];

    const groups = settleUpGroups([...first, ...second], ZONE, NOW);

    expect(
      nextSettleUpsCursor({ items: first, nextCursor: "more", timeZone: ZONE, techs: [] }),
    ).toBe("more");
    expect(
      nextSettleUpsCursor({ items: second, nextCursor: null, timeZone: ZONE, techs: [] }),
    ).toBeUndefined();
    expect(groups).toHaveLength(1);
    expect(groups[0]?.title).toBe("December · 2 settle-ups");
    expect(groups[0]?.rows.map((r) => r.id)).toEqual([first[0]?.id, second[0]?.id]);
  });

  it.each([
    ["loading", { items: undefined, isPending: true, errorCode: null, offline: false }],
    ["failed", { items: undefined, isPending: false, errorCode: "internal_error", offline: false }],
    ["offline", { items: undefined, isPending: false, errorCode: null, offline: true }],
    ["ready", { items: [settleUp()], isPending: false, errorCode: null, offline: false }],
  ] as const)(
    "Given the list is %s, then the shared loading, error (with retry) and offline states show",
    (shown, run) => {
      expect(settleUpsState(run)).toBe(shown);
    },
  );

  it("Given an owner (holds `balance.view_all`), when they open the Money tab, then a Settle-ups link shows and opens Settle-ups; a tech does not see it", () => {
    const owner = { [BUSINESS]: ["balance.view_own", "balance.view_all", "settlement.manage"] };
    const tech = { [BUSINESS]: ["job.accept", "balance.view_own"] };

    expect(canOpenSettleUps(owner)).toBe(BUSINESS);
    expect(canOpenSettleUps(tech)).toBeNull();
    expect(canOpenSettleUps({})).toBeNull();
  });
});

describe("One settle-up screen", () => {
  const dani = detail({
    settleUp: settleUp({
      techName: "Dani",
      amountCents: -41650,
      firstMoveAt: "2026-12-07T15:00:00.000Z",
      closedAt: "2026-12-12T22:00:00.000Z",
    }),
  });

  it('Given Dani\'s settle-up closed Sat, Dec 12 by Avi, when opened, then the header reads "Closed Sat, Dec 12 by Avi", "Dani · Dec 7–12" and "Dani paid you $416.50"', () => {
    const header = settleUpHeader(
      detail({
        settleUp: settleUp({
          amountCents: -41650,
          firstMoveAt: "2026-12-08T03:30:00.000Z",
          closedAt: "2026-12-13T01:00:00.000Z",
        }),
      }),
      NOW,
    );

    expect(header.closedLine).toBe("Closed Sat, Dec 12 by Avi");
    expect(header.title).toBe("Dani · Dec 7–12");
    expect(header.subtitle).toBe("Dani paid you $416.50");
    // B283: no closedBy keeps "Closed {day}"; a set closedBy with a null name is a removed person.
    expect(
      settleUpHeader(
        detail({
          settleUp: settleUp({ closedAt: "2026-12-13T01:00:00.000Z", closedBy: null }),
          closedByName: null,
        }),
        NOW,
      ).closedLine,
    ).toBe("Closed Sat, Dec 12");
  });

  it('Given its totals, when opened, then the card shows Jobs closed, Collected, Parts paid back, "Dani\'s share" and "Dani paid you" with the answer\'s numbers', () => {
    const rows = settleUpTotalRows(dani);

    expect(rows).toEqual([
      { key: "jobsClosed", label: "Jobs closed", value: "9" },
      { key: "collected", label: "Collected", value: "$1,800.00" },
      { key: "parts", label: "Parts paid back", value: "$240.00" },
      { key: "share", label: "Dani's share", value: "$679.00" },
      { key: "paid", label: "Dani paid you", value: "$416.50" },
    ]);
  });

  it('Given 9 jobs, when opened, then "9 jobs", the first 2 job rows and "7 more jobs" show; tapping it shows all 9', () => {
    const collapsed = jobsShown(dani.jobs, false, ZONE);
    const expanded = jobsShown(dani.jobs, true, ZONE);

    expect(collapsed.title).toBe("9 jobs");
    expect(collapsed.rows).toHaveLength(2);
    expect(collapsed.moreLabel).toBe("7 more jobs");
    expect(expanded.rows).toHaveLength(9);
    expect(expanded.moreLabel).toBeNull();
    expect(jobsShown(dani.jobs.slice(0, 2), false, ZONE).moreLabel).toBeNull();
  });

  it('Given a job row "#1043 · Water heater repair", "Sat, Dec 12 · cash", "$420.00", when tapped, then the job\'s read-only screen opens', () => {
    const job = jobRow(3);

    const row = settleUpJobRow(job, ZONE);

    expect(row.title).toBe("#1043 · Water heater repair");
    expect(row.subtitle).toBe("Sat, Dec 12 · cash");
    expect(row.amount).toBe("$420.00");
    expect(settleUpJobRoute(job.jobId)).toEqual({
      pathname: "/job/[jobId]",
      params: { jobId: job.jobId },
    });
  });

  it('Given the owner taps "Export this settle-up", when the export answers, then the file is written and the share sheet opens with the Excel mime type', async () => {
    const answer: SettlementExport = {
      fileBase64: "UEsDBA==",
      mimeType: XLSX_MIME_TYPE,
      settlement: {
        id: dani.settleUp.id,
        businessId: BUSINESS,
        techId: DANI,
        amountCents: -41650,
        entryCount: 9,
        closedAt: dani.settleUp.closedAt,
        closedBy: null,
      },
      jobs: 9,
    };
    const asked: unknown[] = [];
    const writeFile = vi.fn(async () => "file:///cache/settle-up.xlsx");
    const share = vi.fn(async () => undefined);

    await runSettleUpExport(
      async (route, input) => {
        asked.push([route.id, input]);
        return answer;
      },
      dani,
      BUSINESS,
      { writeFile, share },
    );

    expect(asked).toEqual([
      [
        exportSettlement.id,
        { params: { settlementId: dani.settleUp.id }, query: { businessId: BUSINESS } },
      ],
    ]);
    expect(writeFile).toHaveBeenCalledWith(expect.stringMatching(/\.xlsx$/), "UEsDBA==");
    expect(share).toHaveBeenCalledWith("file:///cache/settle-up.xlsx", XLSX_MIME_TYPE);
  });

  it.each([
    ["fails", "failed", new Error("export_failed"), { errorCode: "export_failed", offline: false }],
    [
      "the phone is offline",
      "offline",
      new TypeError("Network request failed"),
      { errorCode: null, offline: true },
    ],
  ] as const)(
    "Given the export %s, when tapped, then the existing export error words show and the button can be tapped again",
    async (_name, shown, error, run) => {
      const writeFile = vi.fn(async () => "file:///x");
      const share = vi.fn(async () => undefined);

      await expect(
        runSettleUpExport(() => Promise.reject(error), dani, BUSINESS, { writeFile, share }),
      ).rejects.toBe(error);

      expect(writeFile).not.toHaveBeenCalled();
      expect(share).not.toHaveBeenCalled();
      expect(settleUpExportState({ isPending: false, ...run })).toBe(shown);
      expect(settleUpExportState({ isPending: true, errorCode: null, offline: false })).toBe(
        "exporting",
      );
      // Failed and offline leave the button enabled: only "exporting" is busy.
      expect(["failed", "offline", "idle"]).toContain(shown);
    },
  );

  it("Given the screen, then nothing on it can change the settle-up (read-only)", () => {
    const { asked, call } = fakeCall();

    void askSettleUps(call, BUSINESS, null, undefined);
    void askSettleUp(call, BUSINESS, dani.settleUp.id);

    return Promise.resolve().then(() => {
      // Only the two read routes are ever asked; the export is a read too.
      expect(asked.map((a) => a.routeId).sort()).toEqual([getSettleUp.id, listSettleUps.id].sort());
      expect([listSettleUps, getSettleUp, exportSettlement].every((r) => r.method === "get")).toBe(
        true,
      );
    });
  });
});

// Spec: agent-os/specs/2026-12-23-1433-phone-money-v4 (B381)
describe("Settle-ups in Look back (B381)", () => {
  it("Given an owner, then Settle-ups opens the screen it opened before; a tech has no such row", () => {
    const row = settleUpsLookBack({ [BUSINESS]: ["balance.view_own", "balance.view_all"] });

    expect(row).toMatchObject({ title: "Settle-ups", href: settleUpsRoute() });
    expect(settleUpsLookBack({ [BUSINESS]: ["balance.view_own"] })).toBeNull();
    expect(settleUpsLookBack({})).toBeNull();
  });
});
