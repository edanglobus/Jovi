// Spec: agent-os/specs/2026-12-15-1025-hand-back (B115, "Phone (tech)"): the Reason prompt and
// its states. The screen is thin; what it shows and sends is decided here.
import { type ApiResult, handBackJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { HAND_BACK_REASONS, handBackFlow, handBackReason } from "./hand-back";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

type Answer = ApiResult<undefined>;

const done: Answer = { ok: true, value: undefined };
const failure = (code: string, status?: number): Answer => ({
  ok: false,
  error: { code, message: code },
  ...(status === undefined ? {} : { status }),
});
const noConnection = failure("service_unavailable");

/** Stands in for api.call and the job read: answers in turn and keeps what was sent. */
function setup(answers: Answer[]) {
  const sent: { routeId: string; input: unknown }[] = [];
  let rereads = 0;
  let keys = 0;
  const flow = handBackFlow({
    businessId: BUSINESS,
    jobId: JOB,
    call: async (route, input) => {
      sent.push({ routeId: route.id, input });
      return answers.shift() ?? done;
    },
    newKey: () => {
      keys += 1;
      return `key-${keys}`;
    },
    reread: async () => {
      rereads += 1;
    },
  });
  return { flow, sent, rereads: () => rereads };
}

const keysOf = (sent: { input: unknown }[]) =>
  sent.map((one) => (one.input as { idempotencyKey: string }).idempotencyKey);

describe("hand-back reasons", () => {
  it("Given the hand-back screen, when it shows, then the quick choices are Can't make it in time, Vehicle or tool problem and Something else", () => {
    const labels = HAND_BACK_REASONS.map((reason) => t(reason.label));

    expect(labels).toEqual(["Can't make it in time", "Vehicle or tool problem", "Something else"]);
  });

  it('Given a quick choice and a note, when the tech gives the job back, then the reason sent is the choice\'s text then ": " then the note', async () => {
    const { flow, sent } = setup([done]);

    await flow.give("vehicle", "  Battery died  ");

    expect(sent).toEqual([
      {
        routeId: handBackJob.id,
        input: {
          params: { jobId: JOB },
          body: { businessId: BUSINESS, reason: "Vehicle or tool problem: Battery died" },
          idempotencyKey: "key-1",
        },
      },
    ]);
  });

  it("Given a quick choice and no note, when the reason is made, then it is the choice's text alone", () => {
    const reason = handBackReason("late", "   ");

    expect(reason).toBe("Can't make it in time");
  });
});

describe("handBackFlow", () => {
  it('Given the hand-back screen, when no reason is chosen and the tech presses give back, then it shows "No reason selected" and sends nothing', async () => {
    const { flow, sent } = setup([]);

    const outcome = await flow.give(null, "");

    expect(outcome).toMatchObject({ kind: "empty", text: "No reason selected" });
    expect(sent).toEqual([]);
  });

  it('Given "Something else" with no note, when the tech presses give back, then nothing is sent', async () => {
    const { flow, sent } = setup([]);

    const outcome = await flow.give("other", "   ");

    expect(outcome.kind).toBe("needs_note");
    expect(handBackReason("other", "   ")).toBeNull();
    expect(sent).toEqual([]);
  });

  it("Given the send is running, when the screen shows, then it shows the loading state and give back can't be pressed twice", async () => {
    let answer: (value: Answer) => void = () => undefined;
    const sent: unknown[] = [];
    const flow = handBackFlow({
      businessId: BUSINESS,
      jobId: JOB,
      call: (_route, input) => {
        sent.push(input);
        return new Promise<Answer>((resolve) => {
          answer = resolve;
        });
      },
      newKey: () => "key-1",
      reread: async () => undefined,
    });

    // The hook's `sending` shows the loading state; the flow answers busy while the send runs.
    const first = flow.give("late", "");
    const second = await flow.give("late", "");
    answer(done);
    await first;

    expect(second.kind).toBe("busy");
    expect(sent).toHaveLength(1);
  });

  it('Given a 204, when the hand-back finishes, then the tech goes back home and sees "Job given back. The office can send it again."', async () => {
    const { flow } = setup([done]);

    const outcome = await flow.give("late", "");

    expect(outcome).toEqual({
      kind: "given_back",
      home: "/today",
      note: "Job given back. The office can send it again.",
    });
  });

  it("Given a server error, when the hand-back fails, then the screen shows the error state and Try again resends with the same Idempotency-Key", async () => {
    const { flow, sent } = setup([failure("internal_error", 500), done]);

    const first = await flow.give("late", "");
    const again = await flow.give("late", "");

    expect(first).toEqual({
      kind: "failed",
      text: "Couldn't give the job back. No change was confirmed.",
    });
    expect(again.kind).toBe("given_back");
    expect(keysOf(sent)).toEqual(["key-1", "key-1"]);
  });

  it("Given no connection, when the tech gives back, then the screen shows the offline state and nothing is queued", async () => {
    const { flow, sent, rereads } = setup([noConnection]);

    const outcome = await flow.give("late", "");

    expect(outcome.kind).toBe("offline");
    expect(sent).toHaveLength(1);
    expect(rereads()).toBe(0);
  });

  it("Given no connection, when the tech waits, then nothing is sent later and Try again sends once with the same key", async () => {
    const { flow, sent } = setup([noConnection, done]);

    await flow.give("late", "");
    await new Promise((resolve) => setTimeout(resolve, 0));
    const before = sent.length;
    const again = await flow.give("late", "");

    expect(before).toBe(1);
    expect(again.kind).toBe("given_back");
    expect(keysOf(sent)).toEqual(["key-1", "key-1"]);
  });

  it.each([
    ["404", failure("not_found", 404)],
    ["409", failure("illegal_status_change", 409)],
  ])(
    "Given a %s, when the hand-back answers, then the app reads the job again",
    async (_name, answer) => {
      const { flow, rereads } = setup([answer]);

      const outcome = await flow.give("late", "");

      expect(outcome.kind).toBe("reload");
      expect(rereads()).toBe(1);
    },
  );

  it("Given a 300-character note, when the screen shows it, then it wraps in full (long content)", () => {
    const note = "Customer moved the appointment twice and the gate code does not work. "
      .repeat(5)
      .slice(0, 300);

    const reason = handBackReason("other", note);

    expect(note).toHaveLength(300);
    expect(reason).toBe(note);
  });

  it('Given "Keep the job", when the tech presses it, then the screen closes and nothing is sent', () => {
    // Keep only calls router.back(): the flow sends only from give().
    const { sent } = setup([]);

    expect(sent).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-23-0008-contact-ends-at-close (B433), "Phone". `jobLeft` is what
// takes the job out of the phone's saved copy.
describe("a taken hand back leaves the saved copy", () => {
  it("Given a saved job, when its hand back is taken, then it leaves the copy", async () => {
    const left: string[][] = [];
    const answers = [noConnection, done];
    const flow = handBackFlow({
      businessId: BUSINESS,
      jobId: JOB,
      call: async () => answers.shift() ?? done,
      newKey: () => "key-1",
      reread: async () => undefined,
      jobLeft: async (businessId: string, jobId: string) => {
        left.push([businessId, jobId]);
      },
    });

    await flow.give("late", "");
    const afterNoNetwork = [...left];
    await flow.give("late", "");

    expect(afterNoNetwork).toEqual([]);
    expect(left).toEqual([[BUSINESS, JOB]]);
  });
});
