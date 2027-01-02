// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it (B377), "The list", "Offer to all free techs", "States" and
// "Permissions": what the sheet shows. Design: design/v4/ux-review/phone-assign-tech.png.
// Assumed: whoTakesItView({ read, send, selfId, now, canOpen }) with
//   read: { isPending, data?: WhoRead, errorCode: string | null }
//   send: SendState { sending: { kind: "assign", techId } | { kind: "offer" } | null,
//     overlap: { id, name } | null, refused: string[], failed: string | null (the last code),
//     isDone: it worked and the sheet is closing }
// gives { kind: "list", subtitle, rows, offer, problem, overlap, noOffer } or
//   { kind: "loading" | "failed" | "offline" | "none" | "taken" | "closed" | "gone", text, action }
//   rows: { id, name, line, tone, assign: { label, spoken, variant, loading, disabled } }[]
//   offer: { label, techIds, loading, disabled } | null; noOffer: the line in its place | null
//   problem: { text, action: "Try again" | null } | null
//   overlap: { title, body, pickAnother, anyway } | null
import { describe, expect, it } from "vitest";
import {
  CARLOS,
  carlos,
  clash,
  DANI,
  daniBusy,
  freeTechs,
  jobDetail,
  ME,
  MIKE,
  mike,
  NOW,
  tech,
} from "./fake-who";
import type { WhoRead } from "./read";
import type { SendState } from "./send";
import { shownRows, whoTakesItView } from "./view";

const idle: SendState = {
  sending: null,
  overlap: null,
  asking: null,
  refused: [],
  failed: null,
  isDone: false,
};
const loaded = (parts: Partial<WhoRead> = {}): WhoRead => ({
  free: freeTechs([carlos, mike, daniBusy]),
  job: jobDetail(),
  unavailableIds: [],
  ...parts,
});

type ViewInput = Parameters<typeof whoTakesItView>[0];
const show = (data: WhoRead | undefined, parts: Partial<ViewInput> = {}) =>
  whoTakesItView({
    read: { isPending: false, data, errorCode: null },
    send: idle,
    selfId: ME,
    now: NOW,
    canOpen: true,
    ...parts,
  });
/** The view as a list; anything else fails the test. */
function list(parts: Partial<WhoRead> = {}, send: Partial<SendState> = {}) {
  const view = show(loaded(parts), { send: { ...idle, ...send } });
  if (view.kind !== "list") throw new Error(`shows ${view.kind}, not the list`);
  return view;
}
const lineOf = (view: ReturnType<typeof list>, id: string) =>
  view.rows.find((row) => row.id === id)?.line;
const free = (...techs: Parameters<typeof freeTechs>[0]) => ({ free: freeTechs(techs) });

describe("the list", () => {
  it("Given the techs, then free ones come first and busy ones say when they get free", () => {
    const view = list(free(daniBusy, carlos, mike));

    const shown = view.rows.map(({ name, tone, assign }) => [name, tone, assign?.variant]);

    expect(shown).toEqual([
      ["Carlos Mendez", "neutral", "secondary"],
      ["Mike Tan", "neutral", "secondary"],
      ["Dani", "warning", "tertiary"],
    ]);
    expect(lineOf(view, DANI)).toBe("Free from 4:00 PM");
  });

  // Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off (B624)
  it("Given a tech who is off that day, then they come after who is free, say until when, and can still be picked", () => {
    const view = list(free({ ...carlos, offUntil: "2027-01-02" }, mike));

    expect(view.rows.map(({ name, tone, assign }) => [name, tone, assign?.disabled])).toEqual([
      ["Mike Tan", "neutral", false],
      ["Carlos Mendez", "warning", false],
    ]);
    expect(view.rows[1]?.line).toBe("Off through Jan 2");
  });

  it('Given a free tech, then the line says "Free at 3:00 PM, 1 job today"; for a "now" job "Free now"; for another day "1 job that day"', () => {
    const none = tech(MIKE, "Mike Tan", { jobsThatDay: 0 });
    const onTheDay = freeTechs([carlos, none], { start: "2026-12-24T21:00:00.000Z" });

    const today = list(free(carlos, none));
    const now = list({
      free: freeTechs([carlos], { start: NOW.toISOString() }),
      job: jobDetail({ scheduledAt: null }),
    });
    const otherDay = list({
      free: onTheDay,
      job: jobDetail({ scheduledAt: "2026-12-24T21:00:00.000Z" }),
    });

    expect([lineOf(today, CARLOS), lineOf(today, MIKE)]).toEqual([
      "Free at 3:00 PM, 1 job today",
      "Free at 3:00 PM, no jobs today",
    ]);
    expect(lineOf(now, CARLOS)).toBe("Free now, 1 job today");
    expect([lineOf(otherDay, CARLOS), lineOf(otherDay, MIKE)]).toEqual([
      "Free at 3:00 PM, 1 job that day",
      "Free at 3:00 PM, no jobs that day",
    ]);
  });

  it("Given a tech with two clashes, then they get free when the last one ends", () => {
    // 2:30 to 4:30 PM holds the later 3:30 to 4:00 PM one, so the last start is not the last end.
    const clashes = [clash("2026-12-22T20:30:00.000Z", 120), clash("2026-12-22T21:30:00.000Z", 30)];

    const view = list(free(tech(DANI, "Dani", { overlapMinutes: 60, clashes })));

    expect(lineOf(view, DANI)).toBe("Free from 4:30 PM");
  });

  it("Given a clash from 11:30 AM to 12:30 PM, then both AM and PM show", () => {
    const clashes = [clash("2026-12-22T17:30:00.000Z", 60)];

    const view = list(free(tech(DANI, "Dani", { overlapMinutes: 30, clashes })));

    expect(lineOf(view, DANI)).toBe("Busy 11:30 AM to 12:30 PM");
  });

  it("Given the subtitle, then it says customer, job type and time on the business clock, and a length only when somebody set one (B1024); without a customer name it starts at the job type", () => {
    const noName = { number: 1042, customerName: null, quotedPriceCents: null, offeredTo: 0 };
    const start = "2026-12-24T21:00:00.000Z";

    const subtitles = [
      list(),
      list({ free: freeTechs([carlos], { job: noName }) }),
      list({ free: freeTechs([carlos], { start }), job: jobDetail({ scheduledAt: start }) }),
      list({ job: jobDetail({ scheduledAt: null, durationMinutes: 120 }) }),
    ].map(({ subtitle }) => subtitle);

    expect(subtitles).toEqual([
      "Kevin Brooks, Car key, 3:00 PM",
      "Car key, 3:00 PM",
      "Kevin Brooks, Car key, Dec 24, 3:00 PM",
      "Kevin Brooks, Car key, now, about 2 hr",
    ]);
  });

  it("Given a tech who takes no offers, then the row says so and still has Assign", () => {
    const view = list({ unavailableIds: [CARLOS, DANI] });

    const [row] = view.rows;

    expect(row?.line).toBe("Free at 3:00 PM, 1 job today, takes no offers");
    expect(row?.assign).toMatchObject({ label: "Assign", disabled: false });
    expect(lineOf(view, DANI)).toBe("Free from 4:00 PM, takes no offers");
  });

  it("Given a tech who has the offer or declined it, then the row says so", () => {
    const openOffers = [{ techId: CARLOS, techName: "Carlos", sentAt: NOW.toISOString() }];

    const view = list({
      job: jobDetail({ status: "offered", openOffers, declinedTechIds: [MIKE] }),
    });

    expect(lineOf(view, CARLOS)).toBe("Free at 3:00 PM, 1 job today, has the offer");
    expect(lineOf(view, MIKE)).toBe("Free at 3:00 PM, 1 job today, declined");
  });

  it('Given a row, then its button is read "Assign to Carlos Mendez"', () => {
    const [row] = list().rows;

    expect(row?.assign?.spoken).toBe("Assign to Carlos Mendez");
  });
});

describe("the overlap question", () => {
  it('Given a busy tech is picked, then the question has "Send to Dani anyway" and "Pick another tech"', () => {
    const view = list({}, { overlap: { id: DANI, name: "Dani" } });

    expect(view.overlap).toMatchObject({
      title: "Dani is busy then",
      pickAnother: "Pick another tech",
      anyway: "Send to Dani anyway",
    });
    expect(list().overlap).toBeNull();
  });
});

describe("offer to all free techs", () => {
  it("Given Offer to all free techs, then only free techs get the offer", () => {
    const { offer } = list();

    expect(offer).toMatchObject({ techIds: [CARLOS, MIKE], disabled: false });
  });

  it("Given free techs who are the person themselves, declined, were refused or take no offers, then they are not in techIds and not in the button's count", () => {
    const [declined, refused, off] = ["b1", "b2", "b3"].map((end) => MIKE.replace(/a2$/, end));
    const others = [ME, declined, refused, off].map((id) => tech(id as string, "Someone"));

    const { offer } = list(
      {
        ...free(carlos, ...others),
        job: jobDetail({ declinedTechIds: [declined as string] }),
        unavailableIds: [off as string],
      },
      { refused: [refused as string] },
    );

    expect(offer).toMatchObject({ techIds: [CARLOS], label: "Offer to Carlos" });
  });

  it('Given one, two or three techs to ask, then the button says "Offer to Carlos", "Offer to Carlos and Mike" or "Offer to all 3 free techs"', () => {
    const techs = [carlos, mike, tech(DANI, "Dani")];

    const labels = [1, 2, 3].map((count) => list(free(...techs.slice(0, count))).offer?.label);

    expect(labels).toEqual([
      "Offer to Carlos",
      "Offer to Carlos and Mike",
      "Offer to all 3 free techs",
    ]);
  });

  it("Given a 400 for one tech, then that tech is marked and left out of the next tap", () => {
    const view = list({}, { refused: [MIKE] });

    expect(lineOf(view, MIKE)).toBe("Free at 3:00 PM, 1 job today, can't get offers now");
    expect(view.offer?.techIds).toEqual([CARLOS]);
  });
});

describe("states", () => {
  const failedRead = (errorCode: string, data?: WhoRead) =>
    show(undefined, { read: { isPending: false, data, errorCode } });

  it('Given the first read, then "Loading techs…" shows', () => {
    const view = show(undefined, { read: { isPending: true, data: undefined, errorCode: null } });

    expect(view).toMatchObject({ kind: "loading", text: "Loading techs…", action: null });
  });

  it('Given no tech in the business, then "No tech can take jobs yet." shows and no offer button', () => {
    const view = show(loaded(free()));

    expect(view).toMatchObject({ kind: "none", text: "No tech can take jobs yet." });
    expect(view).not.toHaveProperty("offer");
  });

  it("Given every tech is busy, then the list shows, with no offer button and a line that says why", () => {
    const view = list(free(daniBusy));

    expect(view.rows.map(({ name }) => name)).toEqual(["Dani"]);
    expect(view.offer).toBeNull();
    expect(view.noOffer).toBe("No free tech can get an offer. You can still assign one.");
    expect(list().noOffer).toBeNull();
  });

  it('Given the read failed, then the error and Try again show; offline, "You\'re offline" shows', () => {
    const [failed, offline] = [failedRead("internal_error"), failedRead("service_unavailable")];

    expect(failed).toMatchObject({
      kind: "failed",
      text: "Couldn't load the techs.",
      action: "Try again",
    });
    expect(offline).toMatchObject({
      kind: "offline",
      text: "You're offline",
      action: "Try again",
    });
  });

  it("Given someone took the job before the sheet opened, or while it was open (409 job_not_open), then it says who has it now, with no Assign and no offer button", () => {
    const taken = jobDetail({ status: "accepted", techId: MIKE, techName: "Mike" });
    const conflict = { send: { ...idle, failed: "job_not_open" } };

    const before = show(loaded({ job: taken }));
    const whileOpen = show(loaded({ job: taken }), conflict);
    const notReadYet = show(loaded(), conflict);
    const noName = show(loaded({ job: { ...taken, techName: null } }));

    const words = { kind: "taken", text: "Mike has this job now.", action: "Close" };
    expect(before).toMatchObject(words);
    expect(whileOpen).toMatchObject(words);
    expect(noName).toMatchObject({ kind: "taken", text: "This job was already taken." });
    for (const view of [before, whileOpen, notReadYet]) {
      expect(view).not.toHaveProperty("rows");
      expect(view).not.toHaveProperty("offer");
    }
  });

  it.each(["done", "canceled"] as const)(
    "Given the job was closed or canceled (%s), then it says the job is closed",
    (status) => {
      const view = show(loaded({ job: jobDetail({ status, techId: MIKE, techName: "Mike" }) }));

      expect(view).toMatchObject({
        kind: "closed",
        text: "This job is closed.",
        action: "Close",
      });
    },
  );

  it("Given no answer to an assign or an offer, then the list stays with Try again; another failure has no Try again", () => {
    const silent = list({}, { failed: "service_unavailable" });
    const other = list({}, { failed: "internal_error" });

    expect(silent.rows).toHaveLength(3);
    expect(silent.problem?.action).toBe("Try again");
    expect(other.problem?.text).toBeTruthy();
    expect(other.problem?.action).toBeNull();
    expect(list().problem).toBeNull();
  });

  it("Given the picked tech can't take jobs now, then the sheet says so over the list", () => {
    const view = list({}, { failed: "validation_failed" });

    expect(view.rows).toHaveLength(3);
    expect(view.problem?.text).toContain("can't take jobs now");
    expect(view.problem?.action).toBeNull();
  });

  it("Given it worked, then every button stays off until the sheet is closed", () => {
    const view = list({}, { isDone: true });

    const off = [...view.rows.map(({ assign }) => assign?.disabled), view.offer?.disabled];

    expect(off).toEqual([true, true, true, true]);
  });

  it("Given a call on its way, then the pressed button is read as busy and the others as off", () => {
    const assigning = list({}, { sending: { kind: "assign", techId: CARLOS } });
    const offering = list({}, { sending: { kind: "offer" } });

    const looks = (view: ReturnType<typeof list>) => [
      ...view.rows.map(({ assign }) => [assign?.loading, assign?.disabled]),
      [view.offer?.loading, view.offer?.disabled],
    ];

    expect(looks(assigning).map(([loading]) => loading)).toEqual([true, false, false, false]);
    expect(looks(assigning).slice(1)).toEqual([
      [false, true],
      [false, true],
      [false, true],
    ]);
    expect(looks(offering).map(([loading]) => loading)).toEqual([false, false, false, true]);
    expect(looks(offering).slice(0, 3)).toEqual([
      [false, true],
      [false, true],
      [false, true],
    ]);
  });
});

describe("permissions", () => {
  const gone = { kind: "gone", text: "This job is no longer there.", action: "Close" };

  it('Given a person without job.assign, then the route by itself shows "This job is no longer there."', () => {
    const view = show(undefined, {
      read: { isPending: true, data: undefined, errorCode: null },
      canOpen: false,
    });

    expect(view).toMatchObject(gone);
  });

  it.each(["permission_denied", "not_found"])(
    "Given a 403 or 404 (%s), then no tech name stays on the sheet",
    (code) => {
      const fromRead = show(undefined, {
        read: { isPending: false, data: loaded(), errorCode: code },
      });
      const fromCall = show(loaded(), { send: { ...idle, failed: code } });

      for (const view of [fromRead, fromCall]) {
        expect(view).toMatchObject(gone);
        expect(JSON.stringify(view)).not.toMatch(/Carlos|Mike|Dani/);
      }
    },
  );
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B902)
describe("on the page of a job nobody has", () => {
  const people = ["Al", "Bo", "Cy", "Di", "Ed", "Flo", "Gus"].map((name) =>
    tech(`0193b6a0-7c00-7000-8000-0000000000${name.toLowerCase().padStart(2, "0")}`, name),
  );
  const rowsFor = (selfId: string | null) => {
    const view = show(loaded(free(...people)), { selfId, isInPage: true });
    if (view.kind !== "list") throw new Error(`shows ${view.kind}, not the list`);
    return shownRows(view.rows, 5).map(({ title, name }) => title ?? name);
  };

  it("Given more techs than fit, then the first ones show, and my own row always", () => {
    expect(rowsFor(null)).toEqual(["Al", "Bo", "Cy", "Di", "Ed"]);
    expect(rowsFor(people[1]?.id ?? null)).toEqual(["Al", "Cy", "Di", "Ed", "I'll take it"]);
  });

  it.each(["job_not_open", "not_found", "permission_denied"])(
    "Given a call the API refused (%s), then the list stays and says why, until the next read",
    (failed) => {
      const view = show(loaded(), { send: { ...idle, failed }, isInPage: true });
      expect(view).toMatchObject({ kind: "list", problem: { text: expect.any(String) } });
    },
  );
});

// Spec: agent-os/specs/2027-01-02-0800-built-app-review (B1013)
describe("the sheet in the new look", () => {
  const give = (parts: Partial<WhoRead> = {}, more: Partial<ViewInput> = {}) => {
    const view = show(loaded(parts), { isNewLook: true, ...more });
    if (view.kind !== "list") throw new Error(`shows ${view.kind}, not the list`);
    return view;
  };
  const until = "2026-12-22T23:00:00.000Z";
  const customer = { name: "Kevin Brooks", address: "10 Park Row, New York, NY 10038" };

  it("Given a job nobody has, then whose job it is is the title, and the work, the street and the time are under it, with a length only when somebody set one (B1024)", () => {
    const job = jobDetail({ customer: customer as never });

    expect(give({ job })).toMatchObject({
      title: "Who takes Kevin Brooks?",
      subtitle: "Car key, 10 Park Row, 3:00 PM",
    });
    expect(give({ job: { ...job, durationMinutes: 120 } })).toMatchObject({
      subtitle: "Car key, 10 Park Row, 3:00 PM, about 2 hr",
    });
    const noName = freeTechs([carlos]);
    expect(give({ free: { ...noName, job: { ...noName.job, customerName: null } } }).title).toBe(
      "Who takes this job?",
    );
  });

  it("Given who is free first, a busy tech and the person, then it is green, calm, and I'll take it comes last, each with a light blue button", () => {
    const me = tech(ME, "Edan Cohen", { freeUntil: "2026-12-23T00:30:00.000Z" });
    const view = give(free(me, { ...carlos, freeUntil: until }, mike));

    expect(
      view.rows.map(({ title, name, line, tone, assign }) => [
        title ?? name,
        line,
        tone,
        assign?.label,
        assign?.variant,
      ]),
    ).toEqual([
      ["Carlos Mendez", "Free first, until 5:00 PM", "good", "Give", "soft"],
      ["Mike Tan", "Free at 3:00 PM, 1 job today", "neutral", "Give", "soft"],
      ["I'll take it", "You're free until 6:30 PM", "neutral", "Take", "soft"],
    ]);
    expect(give(free(daniBusy)).rows[0]).toMatchObject({
      line: "Free from 4:00 PM",
      tone: "neutral",
    });
  });

  it("Given who works alone, then no words speak of techs, and a job at that time says You're busy", () => {
    const me = tech(ME, "Edan Cohen", { overlapMinutes: 30 });
    const overlap = { id: ME, name: "Edan Cohen" };
    const view = give(free(me), { send: { ...idle, overlap } });

    expect(view).toMatchObject({ note: "", noOffer: null, offer: null });
    expect(view.overlap).toMatchObject({
      title: "You're busy then",
      pickAnother: "Not now",
      anyway: "Take it anyway",
    });
    expect(give(free(daniBusy)).noOffer).not.toBeNull();
  });

  it("Given the person is free and the other tech is busy, then I'll take it still comes last", () => {
    const names = give(free(tech(ME, "Edan Cohen"), daniBusy)).rows.map(
      ({ title, name }) => title ?? name,
    );

    expect(names).toEqual([daniBusy.name, "I'll take it"]);
  });

  it("Given one, several or no techs for an offer, then the note says what an offer does, if there is one", () => {
    expect(give(free(carlos)).note).toBe(
      "Give sends it to one tech now. With an offer, Carlos can say no.",
    );
    expect(give(free(carlos, mike)).note).toBe(
      "Give sends it to one tech now. An offer goes to the first who says yes.",
    );
    expect(give(free(daniBusy)).note).toBe("Give sends it to one tech now.");
  });

  it("Given a job a tech holds, then it is still Change the tech, with Move", () => {
    const job = jobDetail({ status: "accepted", techId: DANI, techName: "Dani" });
    const view = give({ job }, { isChange: true });

    expect(view.title).toBe("Change the tech");
    expect(view.rows.map(({ assign }) => assign?.label)).toContain("Move");
  });
});
