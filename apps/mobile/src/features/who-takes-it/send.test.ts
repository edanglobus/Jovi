// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it (B377), "Assign", "Offer to all free techs" and "States": the calls.
// Assumed: createSendFlow({ call, client, businessId, jobId, jobTitle, done, alert }) gives state(),
// subscribe(fn), assign({ id, name }), assignAnyway(), pickAnother(), offer(techIds), tryAgain() and
// open() (the sheet is on screen, also again) and leave() (it was swiped away).
//   client: the QueryClient; it worked or the job changed: every read on screen runs again
//   jobTitle(): names the job in a late alert
//   done(text): the hook plays the haptic, reads the text aloud and closes the sheet
//   alert(title, body): the phone's own alert
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BUSINESS, CARLOS, DANI, fail, fakeCall, JOB, later, MIKE, noAnswer, ok } from "./fake-who";
import type { Holder } from "./read";
import { createSendFlow } from "./send";

const carlos = { id: CARLOS, name: "Carlos" };
const dani = { id: DANI, name: "Dani" };
const JOB_TITLE = "#1042 Car key";
const assignBody = (techId: string, allowOverlap: boolean) => ({
  businessId: BUSINESS,
  techId,
  allowOverlap,
});

const closers: (() => void)[] = [];
afterEach(() => {
  for (const close of closers.splice(0)) close();
});

/** The flow with a fake API, and two reads on screen under keys this feature doesn't know. */
async function setUp(
  answers: Parameters<typeof fakeCall>[0],
  /** Who has the job now; the flow reads it at the press and right before a move. */
  now: { job: Holder | null } = { job: null },
) {
  const fake = fakeCall(answers);
  const client = new QueryClient();
  const reads = [vi.fn(async () => 1), vi.fn(async () => 1)];
  reads.forEach((queryFn, index) => {
    const screen = new QueryObserver(client, { queryKey: [`screen${index}`], queryFn });
    closers.push(screen.subscribe(() => undefined));
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
  await settle();
  const done = vi.fn<(text: string) => void>();
  const alert = vi.fn<(title: string, body: string) => void>();
  let made = 0;
  const flow = createSendFlow({
    call: fake.call,
    newKey: () => `key-${++made}`,
    client,
    businessId: BUSINESS,
    jobId: JOB,
    holder: () => now.job,
    readHolder: async () => now.job,
    jobTitle: () => JOB_TITLE,
    done,
    alert,
  });
  /** How many times each screen read again since it opened. */
  const readAgain = async () => {
    await settle();
    return reads.map((read) => read.mock.calls.length - 1);
  };
  return { ...fake, flow, done, alert, readAgain };
}

describe("assign", () => {
  it("Given a free tech, when Assign is tapped, then assignJob is sent once with allowOverlap false, and the sheet closes", async () => {
    const { flow, sent, done } = await setUp({ assignJob: [ok()] });

    await flow.assign(carlos);

    expect(sent).toEqual([
      {
        route: "assignJob",
        input: { params: { jobId: JOB }, body: assignBody(CARLOS, false) },
      },
    ]);
    expect(done.mock.calls).toEqual([["Assigned to Carlos"]]);
  });

  it("Given a busy tech is picked, also one who became busy after the list was read, then the overlap question shows before the job is assigned", async () => {
    const { flow, bodies, done } = await setUp({ assignJob: [fail("tech_busy")] });

    await flow.assign(dani);

    expect(flow.state().overlap).toEqual(dani);
    expect(bodies()).toEqual([assignBody(DANI, false)]);
    expect(done).not.toHaveBeenCalled();
  });

  it('Given the overlap question, when "Assign to Dani anyway" is tapped, then the same call goes with allowOverlap true', async () => {
    const { flow, bodies, done } = await setUp({ assignJob: [fail("tech_busy"), ok()] });
    await flow.assign(dani);

    await flow.assignAnyway();

    expect(bodies()).toEqual([assignBody(DANI, false), assignBody(DANI, true)]);
    expect(flow.state().overlap).toBeNull();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('Given the overlap question, when "Pick another tech" is tapped, then nothing is sent', async () => {
    const { flow, bodies, done } = await setUp({ assignJob: [fail("tech_busy")] });
    await flow.assign(dani);

    flow.pickAnother();

    expect(flow.state()).toMatchObject({ overlap: null, failed: null, sending: null });
    expect(bodies()).toHaveLength(1);
    expect(done).not.toHaveBeenCalled();
  });

  it("Given the tech became busy after the list was read, then the list reads again, so that tech no longer shows as free", async () => {
    const { flow, readAgain } = await setUp({ assignJob: [fail("tech_busy")] });

    await flow.assign(dani);
    flow.pickAnother();

    expect(await readAgain()).toEqual([1, 1]);
  });

  it("Given the picked tech can't take jobs now, then the flow keeps the failure and the list reads again", async () => {
    const refused = fail("validation_failed", [{ path: "techId", message: "Not active" }]);
    const { flow, readAgain, done } = await setUp({ assignJob: [refused] });

    await flow.assign(carlos);

    expect(flow.state().failed).toBe("validation_failed");
    expect(await readAgain()).toEqual([1, 1]);
    expect(done).not.toHaveBeenCalled();
  });
});

describe("offer", () => {
  it("Given Offer to all free techs, then sendOffers goes once with their ids, and the sheet closes", async () => {
    const { flow, sent, done } = await setUp({ sendOffers: [ok({ offers: [{}, {}] })] });

    await flow.offer([CARLOS, MIKE]);

    expect(sent).toEqual([
      {
        route: "sendOffers",
        input: {
          params: { jobId: JOB },
          body: { businessId: BUSINESS, techIds: [CARLOS, MIKE] },
          idempotencyKey: "key-1",
        },
      },
    ]);
    expect(done.mock.calls).toEqual([["Offered to 2 techs"]]);
  });

  it("Given no answer (B698), when Offer is tapped again or Try again, then the same key goes; with other techs, a new one", async () => {
    const { flow, sent } = await setUp({
      sendOffers: [noAnswer(), noAnswer(), noAnswer(), ok({ offers: [{}] })],
    });

    await flow.offer([CARLOS, MIKE]);
    await flow.offer([CARLOS, MIKE]);
    await flow.tryAgain();
    await flow.offer([CARLOS]);

    expect(sent.map((one) => (one.input as { idempotencyKey?: string }).idempotencyKey)).toEqual([
      "key-1",
      "key-1",
      "key-1",
      "key-2",
    ]);
  });

  it("Given an offer that worked (B698), when the sheet opens again and the same techs are offered, then a new key goes", async () => {
    const { flow, sent } = await setUp({
      sendOffers: [ok({ offers: [{}] }), ok({ offers: [{}] })],
    });
    await flow.offer([CARLOS]);
    flow.open();

    await flow.offer([CARLOS]);

    expect(sent.map((one) => (one.input as { idempotencyKey?: string }).idempotencyKey)).toEqual([
      "key-1",
      "key-2",
    ]);
  });

  it("Given a 400 for one tech, then that tech is kept as refused and the list reads again; nobody else is", async () => {
    const refused = fail("validation_failed", [{ path: "techIds.1", message: "Unavailable" }]);
    const { flow, readAgain, done } = await setUp({ sendOffers: [refused] });

    await flow.offer([CARLOS, MIKE]);

    expect(flow.state().refused).toEqual([MIKE]);
    expect(await readAgain()).toEqual([1, 1]);
    expect(done).not.toHaveBeenCalled();
  });
});

describe("states", () => {
  it("Given 409 job_not_open while the sheet is open, then the reads run again, to say who has it now", async () => {
    const { flow, readAgain } = await setUp({ assignJob: [fail("job_not_open")] });

    await flow.assign(carlos);

    expect(flow.state().failed).toBe("job_not_open");
    expect(await readAgain()).toEqual([1, 1]);
  });

  it("Given no answer to an assign or an offer, then Try again sends the same call", async () => {
    const assign = await setUp({ assignJob: [fail("tech_busy"), noAnswer(), ok()] });
    const offer = await setUp({ sendOffers: [noAnswer(), ok({ offers: [{}] })] });
    await assign.flow.assign(dani);
    await assign.flow.assignAnyway();
    await offer.flow.offer([MIKE]);
    const failed = [assign.flow.state().failed, offer.flow.state().failed];

    await assign.flow.tryAgain();
    await offer.flow.tryAgain();

    expect(failed).toEqual(["service_unavailable", "service_unavailable"]);
    expect(assign.bodies().slice(1)).toEqual([assignBody(DANI, true), assignBody(DANI, true)]);
    expect(offer.sent[1]).toEqual(offer.sent[0]);
    expect(offer.sent).toHaveLength(2);
    expect(assign.flow.state().failed).toBeNull();
  });

  it("Given two quick taps, then one call is sent", async () => {
    const waiting = later();
    const { flow, sent, done } = await setUp({
      assignJob: [waiting.promise],
      sendOffers: [ok({ offers: [{}] })],
    });

    const taps = [flow.assign(carlos), flow.assign(carlos), flow.assign(dani), flow.offer([MIKE])];
    const sending = flow.state().sending;
    waiting.answer(ok());
    await Promise.all(taps);

    expect(sent.map(({ route }) => route)).toEqual(["assignJob"]);
    expect(sending).toEqual({ kind: "assign", techId: CARLOS });
    expect(flow.state().sending).toBeNull();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("Given it worked, when a button is tapped before the sheet is gone, then nothing more is sent", async () => {
    const { flow, sent, done } = await setUp({
      assignJob: [ok()],
      sendOffers: [ok({ offers: [{}] })],
    });
    await flow.offer([MIKE]);

    await flow.offer([MIKE]);
    await flow.assign(carlos);
    await flow.tryAgain();

    expect(flow.state().isDone).toBe(true);
    expect(sent.map(({ route }) => route)).toEqual(["sendOffers"]);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("Given the screen closes and opens again with the same flow, then a success still closes it and a failure shows on it", async () => {
    const worked = await setUp({ assignJob: [ok()] });
    const failed = await setUp({ assignJob: [noAnswer()] });
    for (const { flow } of [worked, failed]) {
      flow.open();
      flow.leave();
      flow.open();
    }

    await worked.flow.assign(carlos);
    await failed.flow.assign(carlos);

    expect(worked.done).toHaveBeenCalledTimes(1);
    expect(failed.flow.state().failed).toBe("service_unavailable");
    expect(failed.alert).not.toHaveBeenCalled();
  });

  it("Given it worked and the sheet closed, when it opens again with the same flow, then its buttons work", async () => {
    const { flow, sent } = await setUp({ sendOffers: [ok({ offers: [{}] })] });
    await flow.offer([MIKE]);

    flow.leave();
    flow.open();
    await flow.offer([MIKE]);

    expect(sent).toHaveLength(2);
  });

  it("Given the sheet was swiped away while sending, then a success reads the screens again, closes nothing and shows no alert", async () => {
    const waiting = later();
    const { flow, done, alert, readAgain } = await setUp({ assignJob: [waiting.promise] });
    const sent = flow.assign(carlos);

    flow.leave();
    waiting.answer(ok());
    await sent;

    expect(await readAgain()).toEqual([1, 1]);
    // A second close would take away the screen under the sheet.
    expect(done).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it.each(["tech_busy", "job_not_open", "service_unavailable"])(
    "Given the sheet was swiped away while sending, then a failure (%s) shows one alert that names the job and no tech",
    async (code) => {
      const waiting = later();
      const { flow, done, alert } = await setUp({ assignJob: [waiting.promise] });
      const sent = flow.assign(carlos);

      flow.leave();
      waiting.answer(fail(code));
      await sent;

      expect(alert).toHaveBeenCalledTimes(1);
      expect(alert.mock.calls[0]?.[0]).toContain(JOB_TITLE);
      expect(alert.mock.calls[0]?.join(" ")).not.toContain("Carlos");
      expect(done).not.toHaveBeenCalled();
    },
  );

  // Spec: agent-os/specs/2026-12-26-1000-late-answers-after-log-out (B697)
  it("Given the sheet was swiped away while sending, when the person logged out before the answer, then no alert shows on the next screen", async () => {
    const waiting = later();
    const { flow, done, alert } = await setUp({ assignJob: [waiting.promise] });
    const sent = flow.assign(carlos);

    flow.leave();
    waiting.answer(fail("session_ended"));
    await sent;

    expect(alert).not.toHaveBeenCalled();
    expect(done).not.toHaveBeenCalled();
  });

  it("Given it worked, then every read on screen runs again", async () => {
    const assign = await setUp({ assignJob: [ok()] });
    const offer = await setUp({ sendOffers: [ok({ offers: [{}] })] });

    await assign.flow.assign(carlos);
    await offer.flow.offer([MIKE]);

    expect(await assign.readAgain()).toEqual([1, 1]);
    expect(await offer.readAgain()).toEqual([1, 1]);
  });

  it("Given a call starts and ends, then the sheet hears of each change", async () => {
    const { flow } = await setUp({ assignJob: [noAnswer()] });
    const seen: unknown[] = [];
    const stop = flow.subscribe(() => seen.push(flow.state().sending));

    await flow.assign(carlos);
    stop();

    expect(seen[0]).toEqual({ kind: "assign", techId: CARLOS });
    expect(seen.at(-1)).toBeNull();
  });
});

describe("a move after a question (B789)", () => {
  const held = (status: Holder["status"]) => ({ status, techId: DANI });

  it.each([
    ["move", "on_the_way", "arrived"],
    ["takeBack", "accepted", "on_the_way"],
  ] as const)(
    "Given %s is asked on a job that is %s, and it is %s by the yes, then it asks again and sends nothing; the next yes sends it",
    async (kind, status, next) => {
      const now: { job: Holder } = { job: held(status) };
      const { flow, bodies } = await setUp({ takeBackJob: [ok()] }, now);
      if (kind === "move") await flow.move(carlos, true);
      else flow.takeBack();
      now.job = held(next);

      await flow.goOn();
      const again = [flow.state().asking?.kind, bodies().length];
      await flow.goOn();

      expect(again).toEqual([kind, 0]);
      expect(bodies()).toHaveLength(1);
    },
  );

  it("Given the overlap question is open and the tech sets off, when Assign anyway is pressed, then it asks before the move", async () => {
    const now: { job: Holder } = { job: held("accepted") };
    const { flow, bodies } = await setUp({ takeBackJob: [fail("tech_busy")] }, now);
    await flow.move(carlos, false);
    now.job = held("on_the_way");

    await flow.assignAnyway();

    expect(flow.state().asking).toMatchObject({ kind: "move", tech: carlos });
    expect(bodies()).toHaveLength(1);
  });
});
