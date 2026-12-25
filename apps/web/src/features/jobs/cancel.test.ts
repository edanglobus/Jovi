// Spec: agent-os/specs/2026-12-18-2041-web-cancel-reason (B227). Design:
// design/web/new-team-actions-job-money-insights-and-log-in-web/jobs-cancel-job-reason.png. The
// web cancel dialog's words and call in plain .ts, tested in node.
// Assumed shape of `cancel.ts`:
// - cancelShown(status, canCancel) -> boolean (display only; the API checks)
// - cancelChoices() -> { value, label }[]: customer_canceled, found_someone_else, made_by_mistake, other
// - cancelStart() -> { choice: "customer_canceled", other: "" }
// - CANCEL_OTHER_MAX = 300
// - cancelReason(choice, other) -> the reason sent (a choice's words, or the trimmed Other text)
// - cancelSendable(choice, other) -> false while Other is picked and its text is blank
// - cancelLine({ status, techId, techName }, userId | null) -> the line under the title
// - cancelInput(businessId, jobId, reason) -> { params: { jobId }, body: { businessId, reason } }
// - cancelDoneBanner(techNotified, techName | null) -> the drawer banner after a 200
// - cancelFailure(code | null) -> { message, closes, readAgain, tryAgain }
import { cancelJob, type JobStatus } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  CANCEL_OTHER_MAX,
  cancelChoices,
  cancelDoneBanner,
  cancelFailure,
  cancelInput,
  cancelLine,
  cancelReason,
  cancelSendable,
  cancelShown,
  cancelStart,
} from "./cancel";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const OWNER = "0193b6a0-7c00-7000-8000-0000000000a9";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

describe("web cancel reason (B227) button", () => {
  it("Given a new, offered, accepted, on the way or arrived job and job.cancel, when the drawer shows, then its footer has Cancel job", () => {
    const open: JobStatus[] = ["new", "offered", "accepted", "on_the_way", "arrived"];

    const shown = open.map((status) => cancelShown(status, true));

    expect(shown).toEqual([true, true, true, true, true]);
  });

  it("Given a done or canceled job, when the drawer shows, then its footer has no Cancel job", () => {
    const closed: JobStatus[] = ["done", "canceled"];

    const shown = closed.map((status) => cancelShown(status, true));

    expect(shown).toEqual([false, false]);
  });

  it("Given no job.cancel in that business, when the drawer shows, then its footer has no Cancel job", () => {
    const all: JobStatus[] = ["new", "offered", "accepted", "on_the_way", "arrived", "done"];

    const shown = all.map((status) => cancelShown(status, false));

    expect(shown.every((one) => one === false)).toBe(true);
  });
});

describe("web cancel reason (B227) dialog", () => {
  it('Given Cancel job is pressed, when the dialog opens, then it reads "Cancel this job?", Customer canceled is picked and the Other text is empty', () => {
    const start = cancelStart();

    expect(start).toEqual({ choice: "customer_canceled", other: "" });
  });

  it("Given the dialog, when it shows, then the choices are Customer canceled, Customer found someone else, Made by mistake and Other", () => {
    const choices = cancelChoices();

    expect(choices).toEqual([
      { value: "customer_canceled", label: "Customer canceled" },
      { value: "found_someone_else", label: "Customer found someone else" },
      { value: "made_by_mistake", label: "Made by mistake" },
      { value: "other", label: "Other" },
    ]);
  });

  it('Given a job taken by Dani (accepted, on the way or arrived) and a signed-in owner who is not Dani, when the dialog opens, then it reads "Dani is on this job and gets a notice with the reason. No money moves. The customer gets no message."', () => {
    const taken: JobStatus[] = ["accepted", "on_the_way", "arrived"];

    const lines = taken.map((status) =>
      cancelLine({ status, techId: DANI, techName: "Dani" }, OWNER),
    );

    expect(new Set(lines)).toEqual(
      new Set([
        "Dani is on this job and gets a notice with the reason. No money moves. The customer gets no message.",
      ]),
    );
  });

  it('Given a new or offered job, or a job held by the signed-in owner, when the dialog opens, then it reads "No money moves. The customer gets no message." and names no tech', () => {
    const fresh = cancelLine({ status: "new", techId: null, techName: null }, OWNER);
    const offered = cancelLine({ status: "offered", techId: null, techName: null }, OWNER);
    const mine = cancelLine({ status: "accepted", techId: OWNER, techName: "Avi" }, OWNER);

    expect([fresh, offered, mine]).toEqual([
      "No money moves. The customer gets no message.",
      "No money moves. The customer gets no message.",
      "No money moves. The customer gets no message.",
    ]);
  });

  it("Given Other is picked, when the dialog shows, then a text field takes at most 300 characters", () => {
    const max = CANCEL_OTHER_MAX;

    expect(max).toBe(300);
  });

  it("Given Other is picked and its text is empty or only spaces, when the dialog shows, then Cancel job is off", () => {
    const empty = cancelSendable("other", "");
    const spaces = cancelSendable("other", "   ");
    const typed = cancelSendable("other", "Door was open");
    const fixed = cancelSendable("customer_canceled", "");

    expect([empty, spaces, typed, fixed]).toEqual([false, false, true, true]);
  });
});

describe("web cancel reason (B227) reason sent", () => {
  it("Given Customer canceled, Customer found someone else or Made by mistake is picked, when the call is built, then the reason is that choice's words", () => {
    const reasons = (["customer_canceled", "found_someone_else", "made_by_mistake"] as const).map(
      (choice) => cancelReason(choice, "left over text"),
    );

    expect(reasons).toEqual([
      "Customer canceled",
      "Customer found someone else",
      "Made by mistake",
    ]);
  });

  it("Given Other with text that has spaces around it, when the call is built, then the reason is the trimmed text", () => {
    const reason = cancelReason("other", "  Door was already open  ");

    expect(reason).toBe("Door was already open");
  });

  it("Given business A's jobs page, when the owner cancels a job, then cancelJob is sent with A's businessId, the job's id and the reason, and nothing else", () => {
    const input = cancelInput(A, JOB, "Made by mistake");

    expect(input).toEqual({
      params: { jobId: JOB },
      body: { businessId: A, reason: "Made by mistake" },
    });
  });
});

describe("web cancel reason (B227) answers", () => {
  it('Given the API answers 200 with techNotified true, when the cancel ends, then the drawer banner says "Job canceled. Dani was told."', () => {
    const banner = cancelDoneBanner(true, "Dani");

    expect(banner).toBe("Job canceled. Dani was told.");
  });

  it('Given the API answers 200 with techNotified false, when the cancel ends, then the banner says "Job canceled."', () => {
    const banner = cancelDoneBanner(false, "Dani");

    expect(banner).toBe("Job canceled.");
  });

  it('Given 409 illegal_status_change, when the cancel ends, then the dialog says "This job is already done, so it can\'t be canceled." and the jobs read again', () => {
    const outcome = cancelFailure("illegal_status_change");

    expect(outcome).toEqual({
      message: "This job is already done, so it can't be canceled.",
      closes: false,
      readAgain: true,
      tryAgain: false,
    });
  });

  it('Given 404 not_found, when the cancel ends, then the dialog closes, the jobs read again and the drawer says "This job is no longer available."', () => {
    const outcome = cancelFailure("not_found");

    expect(outcome).toEqual({
      message: "This job is no longer available.",
      closes: true,
      readAgain: true,
      tryAgain: false,
    });
  });

  // Spec: agent-os/specs/2026-12-25-1831-time-limit-and-offline (B604)
  it.each([null, "service_unavailable"])(
    "Given no answer (%s), when the cancel ends, then the dialog says it can't tell if it was canceled, with Try again",
    (code) => {
      expect(cancelFailure(code)).toEqual({
        message: "We can't tell if it was canceled. Check your connection and try again.",
        closes: false,
        readAgain: false,
        tryAgain: true,
      });
    },
  );

  it('Given any other failure, when the cancel ends, then the dialog says "Couldn\'t cancel the job" with Try again', () => {
    const outcomes = ["internal_error", "validation_failed"].map((code) => cancelFailure(code));

    for (const outcome of outcomes) {
      expect(outcome).toMatchObject({
        message: "Couldn't cancel the job",
        closes: false,
        tryAgain: true,
      });
    }
  });
});

describe("web cancel reason (B227) permissions", () => {
  it('Given the API refuses (403 permission_denied), when the cancel ends, then the dialog says "You can\'t cancel jobs in this business." and the jobs read again', () => {
    const outcome = cancelFailure("permission_denied");

    expect(outcome).toEqual({
      message: "You can't cancel jobs in this business.",
      closes: false,
      readAgain: true,
      tryAgain: false,
    });
  });

  it("Given the web, when Cancel job is shown or hidden, then it follows job.cancel for display only", () => {
    const withCancel = cancelShown("accepted", true);
    const withoutCancel = cancelShown("accepted", false);

    expect([withCancel, withoutCancel]).toEqual([true, false]);
  });
});

// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552)
describe("web cancel reason: its text", () => {
  it("Given a cancel reason with an invisible control character, when the app builds the body, then it is gone and the lines stay", () => {
    const typed = "Gate\u0000\u000742\r\nDog\t😀\nBye \ud83d";

    const input = cancelInput(A, JOB, cancelReason("other", typed));

    expect(input.body.reason).toBe("Gate 42\nDog\t😀\nBye");
    expect(cancelJob.body.safeParse(input.body).success).toBe(true);
  });

  it("Given a reason of control characters only, when it is typed, then it counts as blank", () => {
    const typed = ["\u0000", "\u0007 \u009f", "\ud83d"];

    const sendable = typed.map((other) => cancelSendable("other", other));

    expect(sendable).toEqual([false, false, false]);
  });
});
