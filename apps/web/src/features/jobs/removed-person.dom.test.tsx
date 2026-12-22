// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Web job rows): Dani was erased
// in Key Pro; her jobs keep her tech id and the API answers her name as null.
// B345: in happy-dom, as the v4 table reads the window's width.
import type { CorrectionPreview } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  api,
  cell,
  DANI,
  dialog,
  doneJob,
  lines,
  open,
  job as openJob,
  page,
  press,
  rowOf,
  setUp,
  tearDown,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";
import { moneyCard } from "./correction";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const CHICAGO = "America/Chicago";

const danisJob = () =>
  doneJob({
    customerName: "John Reed",
    techId: DANI,
    techName: null,
    start: "2026-12-12T16:00:00.000Z",
    closedAt: "2026-12-12T18:30:00.000Z",
    amountCents: 42_000,
  });

/** Opens the page and the job's drawer: the Tech cell, and the words after the drawer's label. */
async function techWords(job: ReturnType<typeof doneJob>) {
  api.table = () => page([job]);
  await open(<JobsPage />);
  const inRow = cell(rowOf("John Reed"), "tech").at(-1);
  await press(rowOf("John Reed"));
  const drawer = lines(dialog());
  return { inRow, inDrawer: drawer[drawer.indexOf("Technician") + 1] };
}

beforeEach(setUp);
afterEach(tearDown);

const preview: CorrectionPreview = {
  techPercent: 35,
  partsCents: 6000,
  paidTo: "tech",
  now: {
    amountCents: 42000,
    techShareCents: 12600,
    businessShareCents: 29400,
    businessKeepsCents: 23400,
  },
  after: null,
};

describe("Removed person on web job rows", () => {
  it('Given Dani\'s job with a null name, when Olivia reads the jobs table and the job drawer, then Tech shows "Removed person"', async () => {
    const tech = await techWords(danisJob());

    expect(tech).toEqual({ inRow: "Removed person", inDrawer: "Removed person" });
  });

  it('Given a job with no tech id, when Olivia reads the jobs table and the job drawer, then the table shows "No tech yet" (B345) and the drawer still "No technician assigned"', async () => {
    const job = openJob({
      status: "new",
      customerName: "John Reed",
      techId: null,
      techName: null,
    });

    const tech = await techWords(job);

    expect(tech).toEqual({ inRow: "No tech yet", inDrawer: "No technician assigned" });
  });

  it('Given Dani\'s done job, when Olivia opens its Money card, then it reads "Removed person gets" and "Closed {time} by Removed person · {method}"', () => {
    const job = danisJob();

    const card = moneyCard(job, preview, CHICAGO);

    expect(card.closed).toBe("Closed Dec 12, 12:30 PM by Removed person · Cash");
    expect(card.lines.find((line) => line.kind === "techGets")).toEqual({
      kind: "techGets",
      label: "Removed person gets",
      value: "$126.00",
    });
  });
});
