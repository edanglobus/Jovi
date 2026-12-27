// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Phone money): settle-ups of a
// person erased in Key Pro keep the tech id; the API answers the name (and closedByName) as null.
import {
  PRODUCT_NAME,
  type SettlementExport,
  type SettleUp,
  type SettleUpDetail,
  XLSX_MIME_TYPE,
} from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import {
  runSettleUpExport,
  settleUpChips,
  settleUpGroups,
  settleUpHeader,
  settleUpRow,
  settleUpTotalRows,
} from "./settle-ups";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const OLIVIA = "0193b6a0-7c00-7000-8000-0000000000a0";
const ZONE = "America/New_York";
const NOW = new Date("2026-12-18T12:00:00Z");

const danisSettleUp = (parts: Partial<SettleUp> = {}): SettleUp => ({
  id: "0193b6a0-7c00-7000-8000-000000000d01",
  businessId: BUSINESS,
  techId: DANI,
  techName: null,
  amountCents: -41650,
  entryCount: 9,
  jobs: 9,
  firstMoveAt: "2026-12-07T15:00:00.000Z",
  closedAt: "2026-12-13T01:00:00.000Z",
  closedBy: OLIVIA,
  ...parts,
});

const detail = (parts: Partial<SettleUpDetail> = {}): SettleUpDetail => ({
  timeZone: ZONE,
  settleUp: danisSettleUp(),
  closedByName: "Olivia",
  totals: {
    jobsClosed: 9,
    collectedCents: 180000,
    partsPaidBackCents: 24000,
    techShareCents: 67900,
  },
  jobs: [],
  ...parts,
});

describe("Removed person on phone settle-ups", () => {
  it('Given a settle-up of Dani with a null name, when Olivia reads the settle-ups list, its filter chips, the one settle-up screen and its export, then each names "Removed person" and the row initial stays "?"', async () => {
    const writeFile = vi.fn(async () => "file:///cache/settle-up.xlsx");
    const share = vi.fn(async () => undefined);
    const answer: SettlementExport = {
      fileBase64: "UEsDBA==",
      mimeType: XLSX_MIME_TYPE,
      settlement: { ...danisSettleUp(), closedBy: OLIVIA },
      jobs: 9,
    };
    const fetchExport = async () => answer;

    const row = settleUpRow(danisSettleUp(), ZONE, NOW);
    const grouped = settleUpGroups([danisSettleUp()], ZONE, NOW)[0]?.rows[0];
    const chips = settleUpChips([{ techId: DANI, name: null }], null);
    const header = settleUpHeader(detail(), NOW);
    const totals = settleUpTotalRows(detail());
    await runSettleUpExport(fetchExport, detail(), BUSINESS, { writeFile, share });

    expect(row.name).toBe("Removed person");
    expect(row.direction).toBe("Removed person paid you");
    expect(row.initial).toBe("?");
    expect(row.amount).toBe("$416.50");
    expect(grouped?.name).toBe("Removed person");
    expect(chips[1]).toEqual({ techId: DANI, label: "Removed person", selected: false });
    expect(header.title).toBe("Removed person · Dec 7–12");
    expect(header.subtitle).toBe("Removed person paid you $416.50");
    expect(totals.map((one) => one.label)).toContain("Removed person's share");
    expect(totals.map((one) => one.label)).toContain("Removed person paid you");
    expect(writeFile).toHaveBeenCalledWith(
      `${PRODUCT_NAME} · Settle-up · Removed person · Dec 12, 2026.xlsx`,
      "UEsDBA==",
    );
  });

  it('Given a settle-up closed by a person whose name is now null (closedBy set), when Olivia opens it, then the closed line reads "Closed {day} by Removed person"', () => {
    const closedByRemoved = detail({
      settleUp: danisSettleUp({ closedBy: OLIVIA }),
      closedByName: null,
    });

    const header = settleUpHeader(closedByRemoved, NOW);

    expect(header.closedLine).toBe("Closed Sat, Dec 12 by Removed person");
  });

  it('Given a settle-up with no closedBy, when Olivia opens it, then the closed line still reads "Closed {day}"', () => {
    const noCloser = detail({ settleUp: danisSettleUp({ closedBy: null }), closedByName: null });

    const header = settleUpHeader(noCloser, NOW);

    expect(header.closedLine).toBe("Closed Sat, Dec 12");
  });
});
