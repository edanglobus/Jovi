// Spec: agent-os/specs/2026-12-26-0500-phone-owner-close (B522): a saved close the API refused later.
import { describe, expect, it } from "vitest";
import type { SavedAction } from "./close-outbox";
import { notSentText } from "./not-sent";

const OWNER = "0193b6a0-7c00-7000-8000-0000000000a9";
const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";

const refused = (techId: string | undefined, code = "job_tech_changed") =>
  ({
    kind: "close",
    notSent: { code, message: "" },
    body: { result: "done", amountCents: 10_000, paymentMethod: "cash", techId },
  }) as unknown as SavedAction;

describe("why a saved close was not sent", () => {
  it("Given an owner closed a tech's job and another tech took it, then it says so, not that the job was theirs", () => {
    const text = notSentText(refused(DANI), OWNER);

    expect(text).toContain("Cash $100.00");
    expect(text).toContain("Another tech has this job now.");
  });

  it("Given a person's own job, an older entry with no tech, or another reason, then the words are as before", () => {
    expect(notSentText(refused(OWNER), OWNER)).toContain("This job is no longer yours.");
    expect(notSentText(refused(undefined), OWNER)).toContain("This job is no longer yours.");
    expect(notSentText(refused(DANI, "not_found"), OWNER)).not.toContain("Another tech");
  });
});
