// Spec: agent-os/specs/2026-12-23-2300-phone-who-is-free-later (B567): the view, rows, button and send.
// Words since 2026-12-27-1120-new-job-any-order (B858).
import type { ApiResult, TechFreeAt, Techs } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createDispatchFlow } from "./dispatch-flow";
import {
  A,
  assigned,
  BO,
  board,
  CHICAGO,
  created,
  DANI,
  fakeCall,
  filled,
  freeAt,
  lockout,
  MIKE,
  OWNER,
  offered,
  offTech,
  TWO_PM,
} from "./fake-new-job";
import type { NewJobDraft } from "./form";
import { offersNote, offersStateOf } from "./offers-state";
import { withPick } from "./when";
import { isWhoMissing, mainButton, sendTo, techRows, whoCard, withTech } from "./who";

const KIM = offTech.id;
const all = { canAssign: true, canAccept: true, canList: true };
const mike = { id: MIKE, name: "Mike Tan" };
/** The board with Kim, who takes no offers. */
const techs: Techs = { ...board, others: [...board.others, offTech] };
const answer = [
  freeAt(MIKE),
  freeAt(DANI),
  freeAt(BO, { isFree: false }),
  freeAt(KIM, { takesOffers: false }),
];
const nobody = answer.map((one) => ({ ...one, isFree: false }));
const known = (list: TechFreeAt[]) => ({ techs: list, isAsking: false });
const asking = { techs: null, isAsking: true };
const notKnown = { techs: null, isAsking: false };

type Later = { techs: TechFreeAt[] | null; isAsking: boolean };

const view = (
  later: Later | undefined,
  parts: Partial<NewJobDraft> = {},
  { can = all, of = techs as Techs | null } = {},
) => ({
  draft: filled({ when: "today", scheduledAt: TWO_PM, ...parts }),
  can,
  techs: of,
  ...(later ? { later } : {}),
});
const lineOf = (shown: ReturnType<typeof view>) => whoCard(shown, false)?.everyone?.line ?? null;
const rowsOf = (shown: ReturnType<typeof view>) =>
  techRows({ ...shown, timeZone: CHICAGO }).map(({ tech, line }) => [tech.name, line]);

/** Presses the main button; gives what was sent. */
async function press(shown: ReturnType<typeof view>, answers: ApiResult<unknown>[] = []) {
  const api = fakeCall({
    createJob: [created],
    sendOffers: answers.length > 0 ? answers : [offered(1)],
    assignJob: [assigned],
  });
  const flow = createDispatchFlow({
    call: api.call,
    newKey: () => "key",
    businessId: A,
    selfId: OWNER,
  });
  const job = { jobType: lockout, can: shown.can, ...sendTo(shown) };
  const outcome = await flow.send(shown.draft, job);
  return { api, outcome };
}
const toFree = { businessId: A, only: "free" };

describe("Everyone free, later", () => {
  it('Given Later today at 2:00 PM and an answer with Mike and Dani free, Bo busy and Kim free but not taking offers, then the button says "Send to 2 free techs" and their names are under Everyone free', () => {
    const shown = view(known(answer));

    const button = mainButton(shown);

    expect(button).toEqual({ label: "Send to 2 free techs", disabled: false });
    expect(lineOf(shown)).toBe("Mike and Dani");
  });

  it('Given "Send to 2 free techs" is pressed, then the job is made and one `sendOffers` goes with exactly those 2 ids and `only` "free"', async () => {
    const shown = view(known(answer));

    const { api } = await press(shown);

    expect(api.routes()).toEqual(["createJob", "sendOffers"]);
    expect(api.bodies("sendOffers")).toEqual([{ ...toFree, techIds: [MIKE, DANI] }]);
  });

  it('Given one is free, then the button says "Send to Mike"', () => {
    const shown = view(known([freeAt(MIKE), freeAt(DANI, { isFree: false })]));

    const button = mainButton(shown);

    expect(button.label).toBe("Send to Mike");
  });

  it("Given nobody is free then, then the card says so, the button asks who gets it and nothing can be sent; given Decide later, then only `createJob` is sent", async () => {
    const shown = view(known(nobody));
    const waits = view(known(nobody), { who: "none" });

    const { api } = await press(waits);

    expect(whoCard(shown, false)?.everyone).toEqual({
      title: "Nobody is free then",
      line: "Pick someone anyway, or choose below",
      picked: null,
    });
    expect([isWhoMissing(shown), isWhoMissing(waits)]).toEqual([true, false]);
    expect(mainButton(shown)).toEqual({ label: "Next: who gets it?", disabled: true });
    expect(api.routes()).toEqual(["createJob"]);
  });

  it("Given everyone got busy before the send, when the API answers 409 `no_techs`, then the form says the job was created but no tech can take it, with no Try again", async () => {
    const gone: ApiResult<unknown> = {
      ok: false,
      status: 409,
      error: { code: "no_techs", message: "No tech can take it" },
    };

    const { api, outcome } = await press(view(known(answer)), [gone]);
    const state = offersStateOf(outcome);

    expect(api.bodies("sendOffers")).toEqual([{ ...toFree, techIds: [MIKE, DANI] }]);
    expect(state && offersNote(state)).toEqual({
      text: "The job was created, but no tech is available to take it now.",
      canRetry: false,
    });
  });

  it('Given it is being asked, then "Loading your techs…" shows, the button has no count, and the send has `only` "free" and no ids', async () => {
    const shown = view(asking);

    const { api } = await press(shown);

    expect(lineOf(shown)).toBe("Loading your techs…");
    expect(mainButton(shown).label).toBe("Send to free techs");
    expect(api.bodies("sendOffers")).toEqual([toFree]);
  });

  it('Given it is not known (no job type, failed or offline), then "We check who is free when you send it." shows, the button has no count, and the send has `only` "free" and no ids', async () => {
    const shown = [view(notKnown), view(undefined, { jobTypeId: null })];

    const { api } = await press(view(notKnown));

    expect(shown.map(lineOf)).toEqual([
      "We check who is free when you send it.",
      "We check who is free when you send it.",
    ]);
    expect(shown.map((one) => mainButton(one).label)).toEqual([
      "Send to free techs",
      "Send to free techs",
    ]);
    expect(api.bodies("sendOffers")).toEqual([toFree]);
  });
});

describe("The techs, later", () => {
  const one = { who: "assign" } as const;

  it('Given an answer for a Chicago business, then every tech but the caller is listed, free ones first, then busy, then off, with "Free", "Free until 5:15 PM" on the Chicago clock, "Busy then" or "Not taking offers", and busy wins', () => {
    const shown = view(
      known([
        freeAt(MIKE),
        freeAt(DANI, { freeUntil: "2026-12-15T23:15:00.000Z" }),
        freeAt(BO, { isFree: false, takesOffers: false }),
        freeAt(KIM, { takesOffers: false }),
      ]),
      one,
    );

    const rows = rowsOf(shown);

    expect(rows).toEqual([
      ["Mike Tan", "Free"],
      ["Dani Reyes", "Free until 5:15 PM"],
      ["Bo Lind", "Busy then"],
      ["Kim Off", "Not taking offers"],
    ]);
  });

  it("Given no answer yet, or a failed one, then the names show with no line and can be picked", () => {
    const shown = [view(asking, one), view(notKnown, one)];

    const rows = shown.map(rowsOf);
    const picked = shown.map((of) =>
      mainButton({ ...of, draft: withTech(of.draft, mike), timeZone: CHICAGO }),
    );

    const names = ["Mike Tan", "Dani Reyes", "Bo Lind", "Kim Off"].map((name) => [name, null]);
    expect(rows).toEqual([names, names]);
    expect(picked).toEqual([
      { label: "Assign to Mike, 2:00 PM", disabled: false },
      { label: "Assign to Mike, 2:00 PM", disabled: false },
    ]);
  });

  it("Given a tech who is not in the answer, then their name shows with no line", () => {
    const shown = view(known([freeAt(MIKE)]), one);

    const rows = rowsOf(shown);

    expect(rows.slice(0, 2)).toEqual([
      ["Mike Tan", "Free"],
      ["Dani Reyes", null],
    ]);
  });

  // Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off (B624)
  it("Given a tech who is off that day, then the list says until when", () => {
    const list = view(known([freeAt(MIKE, { isFree: false, offUntil: "2027-01-02" })]), {
      who: "assign",
    });

    expect(rowsOf(list)).toContainEqual(["Mike Tan", "Off through Jan 2"]);
  });

  it('Given Mike is "Busy then", when he is picked and sent, then `assignJob` goes with `allowOverlap` false and `tech_busy` is answered as today', async () => {
    const list = view(known([freeAt(MIKE, { isFree: false })]), one);
    const shown = { ...list, draft: withTech(list.draft, mike) };
    const busy: ApiResult<unknown> = {
      ok: false,
      status: 409,
      error: { code: "tech_busy", message: "Busy" },
    };
    const api = fakeCall({ createJob: [created], assignJob: [busy] });
    const flow = createDispatchFlow({
      call: api.call,
      newKey: () => "key",
      businessId: A,
      selfId: OWNER,
    });

    const job = { jobType: lockout, can: all, ...sendTo(shown) };
    const outcome = await flow.send(shown.draft, job);

    expect(rowsOf(list)).toContainEqual(["Mike Tan", "Busy then"]);
    expect(api.bodies("assignJob")).toEqual([{ businessId: A, techId: MIKE, allowOverlap: false }]);
    expect(outcome.kind).toBe("tech_busy");
  });

  it("Given a picked tech, when the time is changed, then they stay picked", () => {
    const before = view(known(answer), { who: "assign", assignTo: mike });

    const draft = withPick(before.draft, {
      when: "today",
      picked: new Date(2026, 11, 15, 16, 0),
      timeZone: CHICAGO,
      now: new Date("2026-12-15T15:07:00.000Z"),
    });
    const rows = techRows({ ...before, draft, later: asking, timeZone: CHICAGO });

    expect(draft.scheduledAt).toBe("2026-12-15T22:00:00.000Z");
    expect(rows.filter((row) => row.picked).map((row) => row.tech.id)).toEqual([MIKE]);
  });
});

// What is asked is decided in the hook; here: what shows and what is sent.
describe("Permissions", () => {
  it("Given no `job.assign`, then there is no Who gets it, nothing is asked and only `createJob` is sent", async () => {
    const shown = view(known(answer), {}, { can: { ...all, canAssign: false }, of: null });

    const { api } = await press(shown);

    expect(whoCard(shown, false)).toBeNull();
    expect(api.routes()).toEqual(["createJob"]);
  });

  it('Given no board (loading, failed, or no `job.view_all`), then nothing is asked, "It goes to every tech who takes offers." shows, and the send has no ids and no `only`, as before', async () => {
    const shown = view(undefined, {}, { of: null });

    const { api } = await press(shown);

    expect(lineOf(shown)).toBe("It goes to every tech who takes offers.");
    expect(api.bodies("sendOffers")).toEqual([{ businessId: A }]);
  });

  it("Given Me or Decide later, then no offer is sent", async () => {
    const choices = ["self", "none"] as const;

    const sent = await Promise.all(choices.map((who) => press(view(undefined, { who }))));

    expect(sent.flatMap(({ api }) => api.routes())).not.toContain("listTechsFreeAt");
    expect(sent.flatMap(({ api }) => api.routes())).not.toContain("sendOffers");
  });
});
