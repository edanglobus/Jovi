// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352, "Taking jobs").
//
// Assumed door (`./taking-jobs`):
//   availabilityOptions(api, { userId, businessId }, { focused, appActive })   query options; data is the Availability,
//     or `{ refused: code }` after a 403 or 404
//   takingRows(reads, { hasOffer, hasNextJob })   { businessId, title, on }[]; a read is
//     { businessId, name, data }, one for each business where the person takes jobs
//   availabilityFlow({ api, client, userId, businessId }).press(available)   one send; { kind: "saved" | "busy" }
//     or { kind: "failed", line }. The answer goes into the read, so the row follows it
import type { ApiClient, ApiResult, Availability } from "@jovi/shared";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { A, ANN, B, DAN } from "../../../test/today.fake";

const load = () => import("./taking-jobs");
const front = { focused: true, appActive: true };
const idle = { hasOffer: false, hasNextJob: false };
const keyPro = (data: Availability | { refused: string } | undefined) => ({
  businessId: A,
  name: "Key Pro",
  data,
});
const bobLocks = (data: Availability | { refused: string } | undefined) => ({
  businessId: B,
  name: "Bob Locks",
  data,
});
const on = { available: true };
const off = { available: false };

type Answer = ApiResult<unknown>;
const saved = (available: boolean): Answer => ({
  ok: true,
  value: { availability: { available } },
});
const failed = (code: string): Answer => ({ ok: false, error: { code, message: code } });

/** Two businesses, both on, as Today read them; `set` answers each press. */
async function openToday(set: Answer | Promise<Answer>) {
  const { availabilityFlow, availabilityOptions, takingRows } = await load();
  const sent: unknown[] = [];
  const api = {
    call: (async (route: { id: string }, input: { body?: unknown }) => {
      if (route.id === "getAvailability") return saved(true);
      sent.push({ route: route.id, body: input.body });
      return set;
    }) as unknown as ApiClient["call"],
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const optionsOf = (businessId: string, userId = ANN) =>
    availabilityOptions(api, { userId, businessId }, front);
  await Promise.all([A, B].map((id) => client.fetchQuery({ ...optionsOf(id), gcTime: 60_000 })));
  const held = (id: string, userId = ANN) => client.getQueryData(optionsOf(id, userId).queryKey);
  return {
    flow: availabilityFlow({ api, client, userId: ANN, businessId: A }),
    sent,
    held,
    signOut: () => client.clear(),
    switches: () => takingRows([keyPro(held(A)), bobLocks(held(B))], idle).map((row) => row.on),
  };
}

describe("While you wait", () => {
  it('Given no offer and no next job, then the row says "You are taking jobs" with the switch on; with an offer or a next job there is no row', async () => {
    const { takingRows } = await load();

    const waiting = takingRows([keyPro(on)], idle);
    const withOffer = takingRows([keyPro(on)], { ...idle, hasOffer: true });
    const withJob = takingRows([keyPro(on)], { ...idle, hasNextJob: true });

    expect(waiting).toEqual([{ businessId: A, title: "You are taking jobs", on: true }]);
    expect([withOffer, withJob]).toEqual([[], []]);
  });

  it("Given a business that is off, then its row shows also with a next job, and for an owner with a board", async () => {
    const { takingRows } = await load();

    const rows = takingRows([keyPro(off), bobLocks(on)], { hasOffer: true, hasNextJob: true });

    expect(rows).toMatchObject([{ businessId: A, on: false }]);
    expect(rows[0]?.title).not.toContain("You are taking jobs");
  });

  it("Given two businesses, then each has its own row with its name, and a switch changes only that one", async () => {
    const { takingRows } = await load();
    const today = await openToday(saved(false));

    const rows = takingRows([keyPro(on), bobLocks(on)], idle);
    await today.flow.press(false);

    expect(rows.map((row) => row.title)).toEqual([
      expect.stringContaining("Key Pro"),
      expect.stringContaining("Bob Locks"),
    ]);
    expect(today.sent).toEqual([
      { route: "setAvailability", body: { businessId: A, available: false } },
    ]);
    expect(today.switches()).toEqual([false, true]);
  });

  it("Given the switch, when it is pressed, then one `setAvailability` goes out and the row follows the answer", async () => {
    let answer: (value: Answer) => void = () => undefined;
    const today = await openToday(
      new Promise<Answer>((resolve) => {
        answer = resolve;
      }),
    );

    const pressed = today.flow.press(false);
    const second = await today.flow.press(false);
    const whileSending = today.switches();
    answer(saved(false));
    const outcome = await pressed;

    expect(second).toEqual({ kind: "busy" });
    expect(today.sent).toHaveLength(1);
    expect(whileSending).toEqual([true, true]);
    expect(outcome).toEqual({ kind: "saved" });
    expect(today.switches()).toEqual([false, true]);
  });

  it("Given a press whose answer comes after sign out, then the next person on this phone gets nothing of it", async () => {
    let answer: (value: Answer) => void = () => undefined;
    const today = await openToday(
      new Promise<Answer>((resolve) => {
        answer = resolve;
      }),
    );

    const pressed = today.flow.press(false);
    today.signOut();
    answer(saved(false));
    await pressed;

    expect(today.held(A, DAN)).toBeUndefined();
  });

  it.each(["service_unavailable", "internal_error"])(
    "Given the switch, when its send fails (%s), then a failure puts it back and says so, and nothing is kept to send later",
    async (code) => {
      const today = await openToday(failed(code));

      const outcome = await today.flow.press(false);
      await new Promise((done) => setTimeout(done, 20));

      expect(outcome).toEqual({ kind: "failed", line: expect.stringMatching(/\S/) });
      expect(today.switches()).toEqual([true, true]);
      expect(today.sent).toHaveLength(1);
    },
  );

  it("Given it is not read or is refused, then there is no row", async () => {
    const { takingRows } = await load();

    const rows = takingRows([keyPro(undefined), bobLocks({ refused: "permission_denied" })], idle);

    expect(rows).toEqual([]);
  });
});

describe("the switch in the new look (B900)", () => {
  const rows = async (reads: Parameters<typeof keyPro>[0][], isQuiet = false) => {
    const { takingSwitches } = await load();
    return takingSwitches(
      reads.map((data, index) => (index === 0 ? keyPro(data) : bobLocks(data))),
      isQuiet,
    );
  };

  it("Given one business, then its row always shows, and says what off means", async () => {
    expect(await rows([on])).toMatchObject([
      { title: "Taking jobs", line: "Turn off when you need a break", on: true },
    ]);
    expect(await rows([on], true)).toMatchObject([{ line: "Turn off when you're done for today" }]);
    expect(await rows([off])).toMatchObject([
      { line: "Off. You get no new job offers.", on: false },
    ]);
  });

  it("Given two businesses, then each says its name; one not read or refused has no row", async () => {
    expect((await rows([on, off])).map(({ title }) => title)).toEqual([
      "Taking jobs from Key Pro",
      "Taking jobs from Bob Locks",
    ]);
    expect(await rows([undefined, { refused: "forbidden" }])).toEqual([]);
  });
});
