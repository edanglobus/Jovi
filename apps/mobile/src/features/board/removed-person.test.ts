// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Phone job rows): a board job
// keeps the tech id of a person erased in Key Pro; the API answers the name as null.
import type { BoardJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { inProgressDetail } from "./board";
import { jobActions } from "./cancel";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";

const boardJob = (techId: string | null, techName: string | null): BoardJob => ({
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  number: 1001,
  customerName: null,
  status: "on_the_way",
  urgent: false,
  scheduledAt: null,
  jobType: { name: "Car lockout", icon: "car" },
  techId,
  techName,
  since: "2026-12-19T15:00:00.000Z",
  offeredTo: 0,
  amountCents: null,
});

const owner = { [BUSINESS]: ["job.view_all", "job.cancel"] };

describe("Removed person on the phone board", () => {
  it('Given a board job with Dani\'s tech id and a null name, when Olivia reads its in-progress line and job actions, then they name "Removed person"', () => {
    const danisJob = boardJob(DANI, null);

    const line = inProgressDetail(danisJob, []);
    const actions = jobActions(danisJob, BUSINESS, owner);

    expect(line).toBe("Removed person · on the way");
    expect(actions.title).toBe("Car lockout · Removed person");
  });

  it("Given a board job with no tech id, when Olivia reads it, then it still shows its no-tech words", () => {
    const noTech = boardJob(null, null);

    const line = inProgressDetail(noTech, []);
    const actions = jobActions(noTech, BUSINESS, owner);

    expect(line).toBe(t("board.techStatus", { tech: t("board.someone"), status: "on the way" }));
    expect(line).not.toContain("Removed person");
    expect(actions.title).toBe("Car lockout");
  });
});
