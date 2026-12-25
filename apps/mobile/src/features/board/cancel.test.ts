// Spec: agent-os/specs/2026-12-15-1805-cancel-taken-job-app (B220): the owner cancels a job from
// Today. Job actions and the reason sheet are thin; what they show and send is decided here.
import { type ApiResult, type BoardJob, type CallInput, cancelJob } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../../i18n";
import { ownerJobRoute } from "../owner-job";
import {
  CANCEL_NOTE_MAX,
  CANCEL_REASONS,
  cancelFlow,
  cancelHint,
  cancelReason,
  cancelSheetStart,
  jobActions,
  toCancelInput,
} from "./cancel";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const OWNER = "0193b6a0-7c00-7000-8000-0000000000a9";

const job = (status: BoardJob["status"], tech: { id: string; name: string } | null): BoardJob => ({
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  number: 1001,
  customerName: null,
  status,
  urgent: false,
  scheduledAt: null,
  jobType: { name: "Car lockout", icon: "car" },
  techId: tech?.id ?? null,
  techName: tech?.name ?? null,
  since: "2026-12-15T15:00:00.000Z",
  offeredTo: 0,
  amountCents: null,
});

const annsJob = job("on_the_way", { id: ANN, name: "Ann" });

type Answer = ApiResult<{ techNotified: boolean }>;

const canceled = (techNotified: boolean) =>
  ({ ok: true, value: { job: {}, techNotified } }) as unknown as Answer;
const failure = (code: string, status?: number): Answer => ({
  ok: false,
  error: { code, message: code },
  ...(status === undefined ? {} : { status }),
});

/** Stands in for api.call and the board read: answers in turn and keeps what was sent. */
function setup(answers: Answer[], businessId = A, onJob: BoardJob = annsJob) {
  const sent: { routeId: string; input: CallInput<typeof cancelJob> }[] = [];
  let rereads = 0;
  const flow = cancelFlow({
    businessId,
    job: onJob,
    call: async (route, input) => {
      sent.push({ routeId: route.id, input });
      return (answers.shift() ?? canceled(true)) as never;
    },
    reread: async () => {
      rereads += 1;
    },
  });
  return { flow, sent, rereads: () => rereads };
}

afterEach(() => {
  vi.restoreAllMocks();
});

const JOB = annsJob.id;
const MANAGER = ["job.view_all", "job.cancel", "team.manage"];
const me = {
  userId: OWNER,
  jobRoute: (businessId: string, jobId: string) =>
    ({ pathname: "/job/[jobId]", params: { jobId, businessId } }) as const,
};

// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352): the sheet got Open the job, and is null when
// the person may do neither. Which rows open it: needs-you.test.ts and techs.test.ts.
// Assumed door: jobActions(job, businessId, businesses, me) gives { title, status, open, cancel } or null.
describe("Job actions (Today)", () => {
  it('Given a tech\'s job, when the owner taps it, then Job actions opens with "{job type} · {tech}" and its status', () => {
    const later = job("accepted", { id: ANN, name: "Ann" });

    const sheets = [annsJob, later].map((one) => jobActions(one, A, { [A]: MANAGER }, me));

    expect(sheets[0]).toMatchObject({ title: "Car lockout · Ann", status: "On the way" });
    expect(sheets[1]).toMatchObject({ title: "Car lockout · Ann", status: "Accepted" });
  });

  it("Given a late, on a job or later job, when it is tapped, then Job actions opens with Open the job and Cancel job; each only when the person may", () => {
    const both = jobActions(annsJob, A, { [A]: MANAGER, [B]: [] }, me);
    const openOnly = jobActions(annsJob, A, { [A]: ["job.view_all", "team.manage"] }, me);
    const cancelOnly = jobActions(annsJob, A, { [A]: ["job.view_all", "job.cancel"] }, me);
    const neither = jobActions(annsJob, A, { [A]: ["job.view_all"], [B]: MANAGER }, me);

    expect(both).toMatchObject({
      open: { title: "Open the job", href: ownerJobRoute(JOB, A) },
      cancel: { title: "Cancel job", subtitle: "Closes the job. No money moves." },
    });
    expect(openOnly).toMatchObject({ open: { title: "Open the job" }, cancel: null });
    expect(cancelOnly).toMatchObject({ open: null, cancel: { title: "Cancel job" } });
    expect(neither).toBeNull();
  });
});

describe("Reason", () => {
  it("Given the owner presses Cancel job, when the reason sheet opens, then Customer canceled is picked and the note is empty", () => {
    const labels = CANCEL_REASONS.map((reason) => t(reason.label));

    const start = cancelSheetStart();

    expect(labels).toEqual([
      "Customer canceled",
      "Customer wasn't there",
      "Price too high",
      "Something else",
    ]);
    expect(start).toEqual({ choice: CANCEL_REASONS[0].value, note: "" });
  });

  it("Given a picked choice and no note (or only spaces), when the body is built, then the reason is the choice's words", () => {
    const choice = CANCEL_REASONS[2].value;

    const reasons = [cancelReason(choice, ""), cancelReason(choice, "   ")];

    expect(reasons).toEqual(["Price too high", "Price too high"]);
  });

  it('Given a picked choice and a note with spaces around it, when the body is built, then the reason is "{choice}: {note}" with the note trimmed', () => {
    const reason = cancelReason(CANCEL_REASONS[0].value, "  Found the keys  ");

    expect(reason).toBe("Customer canceled: Found the keys");
  });

  it("Given a note of 250 characters (the most the field takes), when the body is built, then the reason is at most 300 characters", () => {
    const note = "x".repeat(CANCEL_NOTE_MAX);

    const lengths = CANCEL_REASONS.map((reason) => cancelReason(reason.value, note).length);

    expect(CANCEL_NOTE_MAX).toBe(250);
    for (const length of lengths) expect(length).toBeLessThanOrEqual(300);
  });

  it("Given business A's board, when the owner cancels a job there, then the call has A's `businessId`, the job's id and the reason", async () => {
    const { flow, sent } = setup([canceled(true)], A);

    await flow.send(CANCEL_REASONS[0].value, "");

    const expected = {
      params: { jobId: annsJob.id },
      body: { businessId: A, reason: "Customer canceled" },
    };
    expect(toCancelInput(A, annsJob.id, "Customer canceled")).toEqual(expected);
    expect(sent).toEqual([{ routeId: cancelJob.id, input: expected }]);
  });

  it('Given a job taken by another person, when the reason sheet opens, then it says "{tech} is told the job was canceled."', () => {
    const hint = cancelHint(annsJob, OWNER);

    expect(hint).toBe("Ann is told the job was canceled.");
  });

  it("Given a job with no tech, or taken by the signed-in owner, when the reason sheet opens, then it says nothing about a tech", () => {
    const noTech = job("accepted", null);
    const ownersOwn = job("arrived", { id: OWNER, name: "Edan" });

    const hints = [cancelHint(noTech, OWNER), cancelHint(ownersOwn, OWNER)];

    expect(hints).toEqual([null, null]);
  });
});

describe("Sending", () => {
  it('Given the API answers 200 with `techNotified` true, when the cancel ends, then the sheet closes, the board is read again and the line says "Job canceled. {tech} was told."', async () => {
    const { flow, rereads } = setup([canceled(true)]);

    const outcome = await flow.send(CANCEL_REASONS[0].value, "");

    expect(outcome).toMatchObject({
      kind: "canceled",
      techNotified: true,
      closes: true,
      line: "Job canceled. Ann was told.",
    });
    expect(rereads()).toBe(1);
  });

  it('Given the API answers 200 with `techNotified` false, when the cancel ends, then the sheet closes, the board is read again and the line says "Job canceled."', async () => {
    const { flow, rereads } = setup([canceled(false)]);

    const outcome = await flow.send(CANCEL_REASONS[0].value, "");

    expect(outcome).toMatchObject({
      kind: "canceled",
      techNotified: false,
      closes: true,
      line: "Job canceled.",
    });
    expect(rereads()).toBe(1);
  });

  it("Given the job was closed as done meanwhile (409 `illegal_status_change`), when the cancel ends, then the sheet says the job is already done and the board is read again", async () => {
    const { flow, rereads } = setup([failure("illegal_status_change", 409)]);

    const outcome = await flow.send(CANCEL_REASONS[0].value, "");

    expect(outcome).toMatchObject({ kind: "done", closes: false });
    expect("text" in outcome && outcome.text).toMatch(/already done/i);
    expect(rereads()).toBe(1);
  });

  it("Given the job is gone (404 `not_found`), when the cancel ends, then the sheet closes and the board is read again", async () => {
    const { flow, rereads } = setup([failure("not_found", 404)]);

    const outcome = await flow.send(CANCEL_REASONS[0].value, "");

    expect(outcome).toMatchObject({ kind: "gone", closes: true });
    expect(rereads()).toBe(1);
  });

  it("Given no network (`service_unavailable`), when the cancel ends, then the Offline card shows, nothing is kept to send later and Check connection sends the same body again", async () => {
    const { flow, sent, rereads } = setup([failure("service_unavailable"), canceled(true)]);

    const outcome = await flow.send(CANCEL_REASONS[1].value, " Gate locked ");
    await new Promise((resolve) => setTimeout(resolve, 0));
    const before = sent.length;
    const again = await flow.again();

    expect(outcome).toMatchObject({
      kind: "offline",
      closes: false,
      text: t("board.cancel.offline"),
    });
    expect(rereads()).toBe(1);
    expect(before).toBe(1);
    expect(again.kind).toBe("canceled");
    expect(sent[1]?.input).toEqual(sent[0]?.input);
  });

  it('Given any other failure, when the cancel ends, then the Error card shows "Couldn\'t complete cancellation" and Try again sends the same body again', async () => {
    const { flow, sent, rereads } = setup([failure("internal_error", 500), canceled(false)]);

    const outcome = await flow.send(CANCEL_REASONS[3].value, "Duplicate job");
    const again = await flow.again();

    expect(outcome).toMatchObject({ kind: "failed", closes: false });
    expect("text" in outcome && outcome.text).toContain("Couldn't complete cancellation");
    expect(rereads()).toBe(1);
    expect(again.kind).toBe("canceled");
    expect(sent).toHaveLength(2);
    expect(sent[1]?.input).toEqual(sent[0]?.input);
  });

  it("Given a cancel being sent, when Cancel this job is pressed again, then nothing more is sent", async () => {
    let answer: (value: Answer) => void = () => undefined;
    const sent: unknown[] = [];
    const flow = cancelFlow({
      businessId: A,
      job: annsJob,
      call: (_route, input) => {
        sent.push(input);
        return new Promise<Answer>((resolve) => {
          answer = resolve;
        }) as never;
      },
      reread: async () => undefined,
    });

    const first = flow.send(CANCEL_REASONS[0].value, "");
    const second = await flow.send(CANCEL_REASONS[0].value, "");
    answer(canceled(true));
    await first;

    expect(second.kind).toBe("busy");
    expect(sent).toHaveLength(1);
  });

  it("Given the reason sheet, when the owner presses Keep the job, then it closes and nothing is sent", () => {
    const { flow, sent, rereads } = setup([]);

    const outcome = flow.keep();

    expect(outcome).toEqual({ kind: "kept", closes: true });
    expect(sent).toEqual([]);
    expect(rereads()).toBe(0);
  });

  it("Given a cancel being sent, when the owner presses Keep the job, the backdrop or back, then the sheet stays open and shows the answer", async () => {
    let answer: (value: Answer) => void = () => undefined;
    const flow = cancelFlow({
      businessId: A,
      job: annsJob,
      call: () =>
        new Promise<Answer>((resolve) => {
          answer = resolve;
        }) as never,
      reread: async () => undefined,
    });

    const sending = flow.send(CANCEL_REASONS[0].value, "");
    const kept = flow.keep();
    answer(canceled(true));
    const outcome = await sending;

    expect(kept).toEqual({ kind: "busy" });
    expect(outcome).toMatchObject({ kind: "canceled", closes: true });
    expect(flow.keep()).toEqual({ kind: "kept", closes: true });
  });
});

describe("Permissions", () => {
  it("Given the API refuses (403 `permission_denied`), when the cancel ends, then the sheet says the owner can't cancel jobs in this business and the board is read again", async () => {
    const { flow, rereads } = setup([failure("permission_denied", 403)]);

    const outcome = await flow.send(CANCEL_REASONS[0].value, "");

    expect(outcome).toMatchObject({ kind: "refused", closes: false });
    expect("text" in outcome && outcome.text).toMatch(/can't cancel jobs in this business/i);
    expect(rereads()).toBe(1);
  });

  it("Given a cancel's reason and note, when it is sent or fails, then they are not logged and not kept on the phone after the sheet closes", async () => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => undefined),
    );
    const { flow, sent } = setup([failure("internal_error", 500), canceled(true)]);

    await flow.send(CANCEL_REASONS[0].value, "Private gate code 4411");
    flow.keep();
    const afterClose = await flow.again();
    const reopened = cancelSheetStart();

    for (const log of logs) expect(log).not.toHaveBeenCalled();
    expect(afterClose.kind).toBe("closed");
    expect(sent).toHaveLength(1);
    expect(reopened.note).toBe("");
  });
});

// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552)
describe("the text of the cancel note", () => {
  const words = t("board.cancel.reason.somethingElse");
  const withNote = (note: string) => t("board.cancel.reasonWithNote", { choice: words, note });

  it("Given a cancel reason with an invisible control character, when the app builds the body, then it is gone and the lines stay", () => {
    const typed = "Gate\u0000\u000742\r\nDog\t😀\nBye \ud83d";

    const { body } = toCancelInput(A, ANN, cancelReason("something_else", typed));

    expect(body.reason).toBe(withNote("Gate 42\nDog\t😀\nBye"));
    expect(cancelJob.body.safeParse(body).success).toBe(true);
  });

  it("Given a note whose last emoji is cut in two by the length limit, when the app builds the body, then the half is gone", () => {
    const start = "x".repeat(CANCEL_NOTE_MAX - 1);

    const reason = cancelReason("something_else", `${start}😀`);

    expect(reason).toBe(withNote(start));
  });

  it("Given a reason of control characters only, when it is typed, then it counts as blank", () => {
    const typed = ["\u0000", "\u0007 \u009f", "\ud83d"];

    const reasons = typed.map((note) => cancelReason("something_else", note));

    expect(reasons).toEqual([words, words, words]);
  });
});
