// Spec: agent-os/specs/2026-12-15-1025-ask-amount-fix (B69: "Question a line", the tech's ask)
import { type ApiResult, createFixRequest, type FixRequest, type JobLine } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  askFixFlow,
  initialForm,
  openQuestionLine,
  type QuestionForm,
  questionLoadState,
  questionScreen,
} from "./question-line";

const ann = "0193b6a0-7c00-7000-8000-0000000000a1";
const shopA = "0193b6a0-7c00-7000-8000-0000000000b1";
const job = "0193b6a0-7c00-7000-8000-0000000000c1";

const openAsk: FixRequest = {
  id: "0193b6a0-7c00-7000-8000-0000000000f1",
  businessId: shopA,
  jobId: job,
  jobNumber: 1042,
  jobTypeName: "Car lockout",
  techId: ann,
  techName: "Ann",
  reason: "parts_missing",
  note: "The cylinder is not on it",
  createdAt: "2026-12-15T10:00:00.000Z",
  answeredAt: null,
};

/** #1042 Car lockout, $210 at 35%: Ann's line +$73.50, owner Mike. */
const line = (change: Partial<JobLine> = {}): JobLine => ({
  jobId: job,
  businessName: "Key Pro Locksmith",
  jobNumber: 1042,
  jobTypeName: "Car lockout",
  amountCents: 21000,
  techPercent: 35,
  lineCents: 7350,
  ownerName: "Mike",
  openFixRequest: null,
  ...change,
});

const form = (change: Partial<QuestionForm> = {}): QuestionForm => ({
  reason: null,
  note: "",
  sent: false,
  ...change,
});

const screen = (change: { line?: JobLine; form?: QuestionForm; sending?: boolean } = {}) =>
  questionScreen({
    line: change.line ?? line(),
    businessName: "Key Pro Locksmith",
    form: change.form ?? form(),
    sending: change.sending ?? false,
  });

type Answer = ApiResult<{ fixRequest: FixRequest }>;

const failure = (code: string, status: number): Answer => ({
  ok: false,
  status,
  error: { code, message: code },
});

/** Stands in for api.call and router.back: answers in turn and keeps what was sent. */
function setup(answers: (Answer | "no_network")[]) {
  const sent: { routeId: string; input: unknown }[] = [];
  let keys = 0;
  let backs = 0;
  const flow = askFixFlow({
    businessId: shopA,
    jobId: job,
    call: async (route, input) => {
      sent.push({ routeId: route.id, input });
      const answer = answers.shift() ?? { ok: true, value: { fixRequest: openAsk } };
      if (answer === "no_network") throw new Error("Network request failed");
      return answer;
    },
    newKey: () => {
      keys += 1;
      return `key-${keys}`;
    },
    back: () => {
      backs += 1;
    },
  });
  return { flow, sent, backs: () => backs };
}

describe("questionScreen", () => {
  it('Given a loaded line, when the screen shows, then it has "Settle-up · <business>", "#<number> · <type>", "<percent>% of <amount>", the line amount, the three chips, the "What\'s wrong" field and "Send to <owner name>"', () => {
    const shown = screen();

    expect(shown).toMatchObject({
      header: "Settle-up · Key Pro Locksmith",
      title: "#1042 · Car lockout",
      detail: "35% of $210.00",
      amount: "+$73.50",
      noteLabel: "What's wrong",
      send: { label: "Send to Mike" },
    });
    expect(shown.chips.map((chip) => [chip.reason, chip.label])).toEqual([
      ["wrong_price", "Wrong price"],
      ["parts_missing", "Parts missing"],
      ["not_my_job", "Not my job"],
    ]);
  });

  it("Given no chip picked, when the screen shows, then Send is disabled; after a chip is picked it is enabled", () => {
    const none = screen();
    const picked = screen({ form: form({ reason: "wrong_price" }) });

    expect(none.send.disabled).toBe(true);
    expect(none.chips.map((chip) => chip.selected)).toEqual([false, false, false]);
    expect(picked.send.disabled).toBe(false);
    expect(picked.chips.map((chip) => chip.selected)).toEqual([true, false, false]);
  });

  it('Given an open ask (from the load or a 409 `fix_already_asked`), when the screen shows, then the chip and note are read-only and the button is disabled and reads "Sent to <owner name>"', async () => {
    const loaded = line({ openFixRequest: openAsk });
    const { flow } = setup([failure("fix_already_asked", 409)]);
    const typed = form({ reason: "wrong_price", note: "Was $250" });

    const fromLoad = screen({ line: loaded, form: initialForm(loaded) });
    const outcome = await flow.send(typed);
    const fromConflict = screen({ form: { ...typed, sent: outcome.kind === "already_asked" } });

    expect(initialForm(loaded)).toEqual({
      reason: "parts_missing",
      note: "The cylinder is not on it",
      sent: true,
    });
    expect(outcome.kind).toBe("already_asked");
    for (const shown of [fromLoad, fromConflict]) {
      expect(shown.readOnly).toBe(true);
      expect(shown.send).toEqual({ label: "Sent to Mike", disabled: true });
    }
    expect(fromLoad.chips.find((chip) => chip.selected)?.reason).toBe("parts_missing");
    expect(fromConflict.chips.find((chip) => chip.selected)?.reason).toBe("wrong_price");
  });

  it('Given no owner name, when the screen shows, then the button reads "Send to the owner"', () => {
    const shown = screen({ line: line({ ownerName: null }), form: form({ reason: "not_my_job" }) });

    expect(shown.send.label).toBe("Send to the owner");
  });
});

describe("askFixFlow", () => {
  it("Given a chip and a note, when the tech taps Send, then `createFixRequest` is called once with the reason, the trimmed note and an idempotency key, and on success the screen goes back", async () => {
    const { flow, sent, backs } = setup([{ ok: true, value: { fixRequest: openAsk } }]);

    const outcome = await flow.send(form({ reason: "parts_missing", note: "  No cylinder  " }));

    expect(outcome).toEqual({ kind: "sent" });
    expect(sent).toEqual([
      {
        routeId: createFixRequest.id,
        input: {
          params: { jobId: job },
          body: { businessId: shopA, reason: "parts_missing", note: "No cylinder" },
          idempotencyKey: "key-1",
        },
      },
    ]);
    expect(backs()).toBe(1);
  });

  it("Given a send that fails, when the error shows, then the chip and note are kept and Send works again with the same key", async () => {
    const { flow, sent, backs } = setup(["no_network", failure("service_unavailable", 503)]);
    const typed = form({ reason: "wrong_price", note: "Was $250" });

    const first = await flow.send(typed);
    const second = await flow.send(typed);
    const third = await flow.send(typed);

    expect(first).toEqual({ kind: "failed", text: expect.any(String) });
    expect(second).toEqual({ kind: "failed", text: expect.any(String) });
    expect(third).toEqual({ kind: "sent" });
    expect(screen({ form: typed })).toMatchObject({
      readOnly: false,
      send: { label: "Send to Mike", disabled: false },
    });
    expect(sent.map((one) => (one.input as { idempotencyKey: string }).idempotencyKey)).toEqual([
      "key-1",
      "key-1",
      "key-1",
    ]);
    expect(backs()).toBe(1);
  });
});

describe("questionLoadState", () => {
  it("Given loading, offline or a failed load, when the screen shows, then it shows the loading text, the offline text, or the error text with Retry", () => {
    const loading = questionLoadState({ isPending: true, hasData: false, errorCode: null });
    const offline = questionLoadState({
      isPending: false,
      hasData: false,
      errorCode: "service_unavailable",
    });
    const failed = questionLoadState({ isPending: false, hasData: false, errorCode: "internal" });
    const ready = questionLoadState({ isPending: false, hasData: true, errorCode: null });

    expect(loading).toEqual({ state: "loading", text: "Loading…", retry: null });
    expect(offline).toMatchObject({ state: "offline", retry: "Try again" });
    expect(failed).toMatchObject({ state: "failed", retry: "Try again" });
    expect(offline.text).toMatch(/connection/i);
    expect(failed.text).toMatch(/couldn't load/i);
    expect(ready).toEqual({ state: "ready", text: null, retry: null });
  });
});

describe("openQuestionLine", () => {
  it('Given the tech\'s own balance card, when a line with a job is tapped, then "Question a line" is pushed for that job and business', () => {
    const pushed: unknown[] = [];

    openQuestionLine(shopA, (href) => pushed.push(href))(job);

    expect(pushed).toEqual([
      { pathname: "/question-line/[jobId]", params: { jobId: job, businessId: shopA } },
    ]);
  });
});
