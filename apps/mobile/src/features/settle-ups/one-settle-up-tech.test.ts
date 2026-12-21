// B317 acceptance, One settle-up opened by the tech: the same screen as B194 with the words from
// the tech's side. The owner's words stay.
// Spec: agent-os/specs/2026-12-21-1030-tech-my-settle-ups
import {
  exportSettlement,
  type SettlementExport,
  type SettleUp,
  type SettleUpDetail,
  XLSX_MIME_TYPE,
} from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { openSettleUpAs, pastRowRoute } from "./my-settle-ups";
import { runSettleUpExport, settleUpHeader, settleUpTotalRows } from "./settle-ups";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OWNED_BUSINESS = "0193b6a0-7c00-7000-8000-000000000001";
const TECH = ["balance.view_own"] as const;
const OWNER = ["balance.view_own", "balance.view_all", "business.manage"] as const;
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const AVI = "0193b6a0-7c00-7000-8000-0000000000a0";
const ZONE = "America/New_York";
const NOW = new Date("2026-12-21T15:00:00Z");
const TECH_SIDE = { side: "tech", businessName: "Bright Home" } as const;

const settleUp = (parts: Partial<SettleUp> = {}): SettleUp => ({
  id: "0193b6a0-7c00-7000-8000-000000000d01",
  businessId: BUSINESS,
  techId: DANI,
  techName: "Dani",
  amountCents: -41650,
  entryCount: 9,
  jobs: 9,
  firstMoveAt: "2026-12-07T15:00:00.000Z",
  closedAt: "2026-12-12T22:00:00.000Z",
  closedBy: AVI,
  ...parts,
});

const detail = (amountCents: number): SettleUpDetail => ({
  timeZone: ZONE,
  settleUp: settleUp({ amountCents }),
  closedByName: "Avi",
  totals: {
    jobsClosed: 9,
    collectedCents: 180000,
    partsPaidBackCents: 24000,
    techShareCents: 67900,
  },
  jobs: [],
});

// The view is a third argument for the tech's side; the owner's calls stay as they are.
const techHeader = settleUpHeader as unknown as (
  detail: SettleUpDetail,
  now: Date,
  view: typeof TECH_SIDE,
) => ReturnType<typeof settleUpHeader>;
const techTotals = settleUpTotalRows as unknown as (
  detail: SettleUpDetail,
  view: typeof TECH_SIDE,
) => ReturnType<typeof settleUpTotalRows>;

describe("One settle-up, opened by the tech", () => {
  it('Given Dani opens their settle-up with `amountCents` -41650, when it shows, then the subtitle and the last totals row read "You paid Bright Home $416.50" / "You paid Bright Home"', () => {
    const one = detail(-41650);

    const header = techHeader(one, NOW, TECH_SIDE);
    const rows = techTotals(one, TECH_SIDE);

    expect(header.subtitle).toBe("You paid Bright Home $416.50");
    expect(rows.at(-1)).toEqual({ key: "paid", label: "You paid Bright Home", value: "$416.50" });
  });

  it('Given Dani opens their settle-up with `amountCents` 6300, when it shows, then they read "Bright Home paid you $63.00" / "Bright Home paid you"', () => {
    const one = detail(6300);

    const header = techHeader(one, NOW, TECH_SIDE);
    const rows = techTotals(one, TECH_SIDE);

    expect(header.subtitle).toBe("Bright Home paid you $63.00");
    expect(rows.at(-1)).toEqual({ key: "paid", label: "Bright Home paid you", value: "$63.00" });
  });

  it('Given Dani opens their settle-up, when it shows, then the share row reads "Your share" and Export works as for the owner', async () => {
    const one = detail(-41650);
    const fetchExport = vi.fn(
      async (): Promise<SettlementExport> => ({
        fileBase64: "UEsDBA==",
        mimeType: XLSX_MIME_TYPE,
        settlement: one.settleUp,
        jobs: 9,
      }),
    );
    const device = { writeFile: vi.fn(async () => "file:///dani.xlsx"), share: vi.fn() };

    const rows = techTotals(one, TECH_SIDE);
    await runSettleUpExport(fetchExport, one, BUSINESS, device);

    expect(rows.find((row) => row.key === "share")).toEqual({
      key: "share",
      label: "Your share",
      value: "$679.00",
    });
    expect(fetchExport).toHaveBeenCalledWith(exportSettlement, {
      params: { settlementId: one.settleUp.id },
      query: { businessId: BUSINESS },
    });
    expect(device.share).toHaveBeenCalledWith("file:///dani.xlsx", XLSX_MIME_TYPE);
  });

  it('Given the owner opens the same settle-up, when it shows, then the words stay as B194 ("Dani paid you", "Dani\'s share")', () => {
    const one = detail(-41650);

    const header = settleUpHeader(one, NOW);
    const rows = settleUpTotalRows(one);

    expect(header.subtitle).toBe("Dani paid you $416.50");
    expect(rows.find((row) => row.key === "share")?.label).toBe("Dani's share");
    expect(rows.at(-1)?.label).toBe("Dani paid you");
  });

  it("Given a person who is a tech in business A and the owner of business B, when they open a past row from My settle-ups, then One settle-up asks business A with the words from the tech's side", () => {
    // B sorts first, so the owner's rule alone would pick it.
    const both = { [OWNED_BUSINESS]: OWNER, [BUSINESS]: TECH };
    const route = pastRowRoute("0193b6a0-7c00-7000-8000-000000000d01", BUSINESS);

    const opened = openSettleUpAs(both, DANI, route.params);

    expect(route.pathname).toBe("/settle-ups/[settlementId]");
    expect(opened).toEqual({ businessId: BUSINESS, techUserId: DANI });
  });

  it("Given the same person opens a settle-up from the owner's list, when it shows, then it asks business B with the owner's words", () => {
    const both = { [OWNED_BUSINESS]: OWNER, [BUSINESS]: TECH };

    const opened = openSettleUpAs(both, DANI, {
      settlementId: "0193b6a0-7c00-7000-8000-000000000d01",
    });

    expect(opened).toEqual({ businessId: OWNED_BUSINESS, techUserId: null });
  });

  it("Given a link that says `side=mine` for a business where the person sees all, when it opens, then the owner's words show (the link can't make a tech side)", () => {
    const opened = openSettleUpAs({ [OWNED_BUSINESS]: OWNER }, DANI, {
      settlementId: "0193b6a0-7c00-7000-8000-000000000d01",
      businessId: OWNED_BUSINESS,
      side: "mine",
    });

    expect(opened).toEqual({ businessId: OWNED_BUSINESS, techUserId: null });
  });
});
