// Spec: agent-os/specs/2026-12-24-0643-phone-estimates, "Shared rules": what both apps know about a job's
// estimate (B485), moved down from the web. Read through the package's door.
import { describe, expect, it } from "vitest";
import { estimateOf } from "./estimate.fake";
import {
  countingEstimate,
  emailMark,
  estimateNumberText,
  estimateRefusal,
  estimateRoutes,
  markedEstimate,
} from "./index";

const FAILED_AT = "2026-12-22T19:30:00.000Z";
const approved = estimateOf({ status: "approved" });
const sent = estimateOf({ status: "sent" });
const draft = estimateOf({ version: 2 });

describe("shared estimate rules (B485)", () => {
  it("Given a draft over an approved version, a draft over a sent one, and one version alone, when `countingEstimate` is asked, then it gives the approved one, the draft, and that one", () => {
    const overApproved = countingEstimate({ newest: draft, previous: approved });
    const overSent = countingEstimate({ newest: draft, previous: sent });
    const alone = countingEstimate({ newest: sent, previous: null });
    const none = countingEstimate({ newest: null, previous: null });

    expect([overApproved, overSent, alone, none]).toEqual([approved, draft, sent, null]);
  });

  it("Given a sent estimate whose email failed, one whose customer's email changed, one with both, and a draft, when `emailMark` is asked, then it gives failed, changed, failed and null", () => {
    const failed = emailMark({ ...sent, emailFailedAt: FAILED_AT });
    const changed = emailMark({ ...sent, emailChanged: true });
    const both = emailMark({ ...sent, emailFailedAt: FAILED_AT, emailChanged: true });
    const ofDraft = emailMark({ ...draft, emailFailedAt: FAILED_AT, emailChanged: true });

    expect([failed, changed, both, ofDraft]).toEqual(["failed", "changed", "failed", null]);
    expect([emailMark(sent), emailMark(null)]).toEqual([null, null]);
  });

  // B525. Spec: agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow
  it("Given a sent estimate whose email waits, one that also failed, one whose email also changed, and a draft, when `emailMark` is asked, then it gives waiting, failed, waiting and null; a draft over a waiting one finds it", () => {
    const waiting = { ...sent, emailWaitsUntil: "2026-12-23T00:01:00.000Z" };

    const marks = [
      waiting,
      { ...waiting, emailFailedAt: FAILED_AT },
      { ...waiting, emailChanged: true },
      { ...draft, emailWaitsUntil: waiting.emailWaitsUntil },
    ].map(emailMark);

    expect(marks).toEqual(["waiting", "failed", "waiting", null]);
    expect(markedEstimate({ newest: draft, previous: waiting })).toEqual(waiting);
  });

  it("Given a draft over a version whose email failed, when `markedEstimate` is asked, then it finds the mark on the version before the draft", () => {
    const failed = { ...sent, emailFailedAt: FAILED_AT };

    const before = markedEstimate({ newest: draft, previous: failed });
    const itself = markedEstimate({ newest: failed, previous: null });
    const none = markedEstimate({ newest: draft, previous: sent });

    expect([before, itself, none]).toEqual([failed, failed, null]);
  });

  it("Given an estimate with the number 1007, when `estimateNumberText` is asked, then it reads E-1007", () => {
    expect(estimateNumberText(draft)).toBe("E-1007");
  });
});

describe("why an estimate action was refused (B485)", () => {
  const names = {
    estimate_frozen: "frozen",
    estimate_approved: "approved",
    estimate_replaced: "replaced",
    already_decided: "decided",
    estimate_expired: "expired",
    job_closed: "jobClosed",
    total_changed: "totalChanged",
    estimate_changed: "changed",
    not_newest: "notNewest",
    estimate_draft: "draft",
    no_lines: "noLines",
    passed_job: "passedJob",
  };

  it.each(Object.entries(names))(
    "Given each refusal code of the estimate routes, when `estimateRefusal` reads it, then it gives its short name (%s)",
    (code, name) => {
      expect(estimateRefusal(code)).toBe(name);
    },
  );

  it("Given every 409 of the estimate routes, when `estimateRefusal` reads it, then it has a name, but for `estimate_exists`, which keeps the typed text", () => {
    const conflicts = estimateRoutes
      .flatMap((route) => [...route.errors])
      .filter(({ status }) => status === 409)
      .map(({ code }) => code);

    const nameless = [...new Set(conflicts)].filter((code) => estimateRefusal(code) === null);

    expect(nameless).toEqual(["estimate_exists"]);
  });

  it.each(["a_code_from_later", "toString", "service_unavailable", "", null])(
    "Given an unknown code or null (%s), when `estimateRefusal` reads it, then it gives null",
    (code) => {
      expect(estimateRefusal(code)).toBeNull();
    },
  );
});
