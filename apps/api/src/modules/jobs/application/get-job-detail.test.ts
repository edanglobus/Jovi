// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B902), "The job page": the phone is there to call the tech.
import type { JobDetail } from "@jovi/shared";
import { expect, it } from "vitest";
import { getJobDetail } from "./get-job-detail";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const PHONE = "+12025550144";

it("Given a job's page, then it has the phone of the tech who has the job, and never the caller's own", async () => {
  const phoneFor = async (userId: string) => {
    const job = { techId: DANI, techPhone: PHONE } as JobDetail;
    const details = { view: async () => ({ outcome: "found" as const, job }) };
    const result = await getJobDetail({ details })(userId, "business", "job");
    return result.ok && result.value.techPhone;
  };

  expect(await phoneFor(OLIVE)).toBe(PHONE);
  expect(await phoneFor(DANI)).toBeNull();
});
