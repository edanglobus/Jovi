// Spec: agent-os/specs/2026-12-15-0156-address-autocomplete (App, new job address field)
// The hook use-address-suggestions is a thin shell over this plain controller, because the app
// has no React renderer in its unit tests.
import { type AddressTrouble, ApiFailure } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { en } from "../../i18n/en";
import { type AddressPick, type AddressSearchDeps, createAddressSearch } from "./address-search";
import type { AddressRow } from "./address-suggest";

type Suggestion = { placeId: string; mainText: string; secondaryText: string | null };
const one = (placeId: string, mainText: string): Suggestion => ({
  placeId,
  mainText,
  secondaryText: "Austin, TX",
});

function setup(
  overrides: {
    suggest?: Mock<AddressSearchDeps["suggest"]>;
    resolve?: Mock<AddressSearchDeps["resolve"]>;
  } = {},
) {
  let n = 0;
  const suggest =
    overrides.suggest ?? vi.fn<AddressSearchDeps["suggest"]>(async () => [one("p1", "9 Oak Ave")]);
  const resolve =
    overrides.resolve ??
    vi.fn<AddressSearchDeps["resolve"]>(async () => ({ text: "9 Oak Ave, Austin, TX 78701, USA" }));
  const shown: Suggestion[][] = [];
  /** Each time the search said why there are no rows (B678, B1005). */
  const trouble: (AddressTrouble | null)[] = [];
  const search = createAddressSearch({
    suggest,
    resolve,
    newSessionToken: () => `token-${++n}`,
    onSuggestions: (list: Suggestion[]) => shown.push(list),
    onTrouble: (why) => trouble.push(why),
  });
  return { search, suggest, resolve, shown, trouble };
}

type Search = ReturnType<typeof createAddressSearch>;
/** Everything a pick fills in, in order. */
async function filled(search: Search, row: AddressRow) {
  const picks: AddressPick[] = [];
  await search.pick(row, (pick) => picks.push(pick));
  return picks;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("address search", () => {
  // Spec: agent-os/specs/2027-01-02-0800-addresses-while-typing (B1023)
  /** Types it letter by letter, one each `ms`. */
  const typeOut = async (search: Search, text: string, ms: number) => {
    for (let end = 1; end <= text.length; end++) {
      search.type(text.slice(0, end));
      await vi.advanceTimersByTimeAsync(ms);
    }
  };

  it("Given the third letter, then it is asked at once; typed on without a pause, then at a pace, with one session token and the whole text last", async () => {
    const { search, suggest } = setup();

    search.type("110");
    await vi.advanceTimersByTimeAsync(0);
    expect(suggest).toHaveBeenCalledWith({ text: "110", sessionToken: "token-1" });
    search.type("110 ");
    await typeOut(search, "110 Covina avenue long beach", 150);
    await vi.advanceTimersByTimeAsync(300);

    const asked = suggest.mock.calls.map(([ask]) => ask);
    // With the pick, 12 calls or fewer are one search of the plan.
    expect(asked.length).toBeGreaterThan(6);
    expect(asked.length).toBeLessThanOrEqual(11);
    expect(asked.at(-1)?.text).toBe("110 Covina avenue long beach");
    expect(new Set(asked.map(({ sessionToken }) => sessionToken))).toEqual(new Set(["token-1"]));
  });

  it("Given slow answers, when the person types without a pause, then rows show before they stop, and no older ones come back", async () => {
    const suggest = vi.fn<AddressSearchDeps["suggest"]>(
      ({ text }) => new Promise((done) => setTimeout(() => done([one(text, text)]), 600)),
    );
    const { search, shown } = setup({ suggest });

    await typeOut(search, "110 Covina avenue", 100);
    const whileTyping = shown.flat().length;
    await vi.advanceTimersByTimeAsync(1000);

    const lengths = shown.flat().map(({ placeId }) => placeId.length);
    expect(whileTyping).toBeGreaterThan(2);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
    expect(shown.at(-1)).toEqual([one("110 Covina avenue", "110 Covina avenue")]);
  });

  it("Given no address for fewer letters, when the person types on, then nothing is said before the newest answer", async () => {
    const suggest = vi.fn<AddressSearchDeps["suggest"]>(
      () => new Promise((done) => setTimeout(() => done([]), 200)),
    );
    const { search, trouble } = setup({ suggest });

    search.type("9 Oa");
    await vi.advanceTimersByTimeAsync(100);
    search.type("9 Oak");
    await vi.advanceTimersByTimeAsync(150);
    const early = trouble.filter((why) => why !== null);
    await vi.advanceTimersByTimeAsync(400);

    expect(early).toEqual([]);
    expect(trouble.at(-1)).toBe("none");
  });

  it("Given an ask that fails after the next letter, when that letter is deleted at once, then the text is asked again", async () => {
    const suggest = vi
      .fn<AddressSearchDeps["suggest"]>(async () => [one("p1", "9 Oak Ave")])
      .mockImplementationOnce(
        () => new Promise((_done, fail) => setTimeout(() => fail(new Error("offline")), 50)),
      );
    const { search, shown } = setup({ suggest });

    search.type("9 Oak");
    await vi.advanceTimersByTimeAsync(20);
    search.type("9 Oak S");
    await vi.advanceTimersByTimeAsync(60);
    search.type("9 Oak");
    await vi.advanceTimersByTimeAsync(300);

    expect(suggest.mock.calls.map(([{ text }]) => text)).toEqual(["9 Oak", "9 Oak"]);
    expect(shown.at(-1)).toEqual([one("p1", "9 Oak Ave")]);
  });

  it("Given the text gets too short or a row is picked, then an answer on its way shows nothing", async () => {
    const slow = () =>
      vi.fn<AddressSearchDeps["suggest"]>(
        () => new Promise((done) => setTimeout(() => done([one("late", "9 Oak Ave")]), 200)),
      );
    const short = setup({ suggest: slow() });
    const picked = setup({ suggest: slow() });
    short.search.type("9 Oak");
    picked.search.type("9 Oak");
    await vi.advanceTimersByTimeAsync(50);

    short.search.type("9");
    await picked.search.pick({ kind: "past", text: "1 Elm St" }, () => undefined);
    await vi.advanceTimersByTimeAsync(500);

    expect([short.shown.flat(), picked.shown.flat()]).toEqual([[], []]);
  });

  it("Given fewer than 3 typed characters, when the owner types, then no suggestion is asked", async () => {
    const { search, suggest } = setup();

    search.type("9 ");
    await vi.advanceTimersByTimeAsync(1000);

    expect(suggest).not.toHaveBeenCalled();
  });

  it("Given an answer for older text comes after a newer one, when it arrives, then it is dropped", async () => {
    const waiting: Array<(list: Suggestion[]) => void> = [];
    const suggest = vi.fn<AddressSearchDeps["suggest"]>(
      () => new Promise<Suggestion[]>((done) => waiting.push(done)),
    );
    const { search, shown } = setup({ suggest });

    search.type("9 Oak");
    await vi.advanceTimersByTimeAsync(300);
    search.type("9 Oakw");
    await vi.advanceTimersByTimeAsync(300);
    waiting[1]?.([one("new", "9 Oakwood Dr")]);
    await vi.advanceTimersByTimeAsync(0);
    waiting[0]?.([one("old", "9 Oak Ave")]);
    await vi.advanceTimersByTimeAsync(0);

    expect(shown.flat().map((s) => s.placeId)).toEqual(["new"]);
  });

  it("Given the owner picks a suggestion, when resolveAddress answers, then the street field holds its text and the next search uses a new session token", async () => {
    const { search, resolve, suggest } = setup();
    search.type("9 Oak");
    await vi.advanceTimersByTimeAsync(300);

    const street = (await filled(search, { kind: "suggestion", ...one("p1", "9 Oak Ave") })).at(
      -1,
    )?.street;
    search.type("9 Oakw");
    await vi.advanceTimersByTimeAsync(300);

    expect(street).toBe("9 Oak Ave, Austin, TX 78701, USA");
    expect(resolve).toHaveBeenCalledWith({ placeId: "p1", sessionToken: "token-1" });
    expect(suggest).toHaveBeenLastCalledWith({ text: "9 Oakw", sessionToken: "token-2" });
  });

  it("Given the owner picks the past row, when it is picked, then the street field holds the last address and no API call is made", async () => {
    const { search, resolve, suggest } = setup();

    const street = (await filled(search, { kind: "past", text: "9 Oak Ave, Austin, TX" })).at(
      -1,
    )?.street;

    expect(street).toBe("9 Oak Ave, Austin, TX");
    expect(resolve).not.toHaveBeenCalled();
    expect(suggest).not.toHaveBeenCalled();
  });

  it.each([
    ["503", Object.assign(new Error("maps_unavailable"), { status: 503 })],
    ["429", Object.assign(new Error("rate_limited"), { status: 429 })],
    ["the network fails", new TypeError("Network request failed")],
  ])(
    "Given suggestAddresses answers %s, when the owner types, then no list shows and the typed text stays (the job can be sent as typed)",
    async (_name, failure) => {
      const suggest = vi.fn<AddressSearchDeps["suggest"]>(async () => {
        throw failure;
      });
      const { search, shown } = setup({ suggest });

      search.type("9 Oak");
      await vi.advanceTimersByTimeAsync(300);

      expect(shown.at(-1) ?? []).toEqual([]);
      expect(search.typed).toBe("9 Oak");
    },
  );

  it("Given resolveAddress fails, when a suggestion is picked, then the street field holds the suggestion's main and secondary text", async () => {
    const resolve = vi.fn<AddressSearchDeps["resolve"]>(async () => {
      throw new Error("maps_unavailable");
    });
    const { search } = setup({ resolve });

    const street = (await filled(search, { kind: "suggestion", ...one("p1", "9 Oak Ave") })).at(
      -1,
    )?.street;

    expect(street).toBe("9 Oak Ave, Austin, TX");
  });
});

// Spec: agent-os/specs/2026-12-15-1740-new-job-picked-place (B207, New job form)
describe("address search pick with its place", () => {
  it("Given the owner picks a suggestion, when the pick resolves, then the answer keeps that `placeId` with the filled street", async () => {
    const { search } = setup();

    const pick = (await filled(search, { kind: "suggestion", ...one("p1", "9 Oak Ave") })).at(-1);

    expect(pick).toEqual({ street: "9 Oak Ave, Austin, TX 78701, USA", placeId: "p1" });
  });

  it("Given resolve fails on a pick, when the street is filled with the suggestion text, then the answer still keeps the `placeId`", async () => {
    const resolve = vi.fn<AddressSearchDeps["resolve"]>(async () => {
      throw new Error("maps_unavailable");
    });
    const { search } = setup({ resolve });

    const pick = (await filled(search, { kind: "suggestion", ...one("p1", "9 Oak Ave") })).at(-1);

    expect(pick).toEqual({ street: "9 Oak Ave, Austin, TX", placeId: "p1" });
  });

  it("Given the owner picks the past address row, when it fills the street, then the answer has no `placeId`", async () => {
    const { search } = setup();

    const pick = (await filled(search, { kind: "past", text: "9 Oak Ave, Austin, TX" })).at(-1);

    expect(pick).toEqual({ street: "9 Oak Ave, Austin, TX", placeId: null });
  });

  // Spec: agent-os/specs/2026-12-26-0300-edit-whole-job
  it("Given a suggestion is picked, then its text and place fill in at once, before the full address comes", async () => {
    let answer: (full: { text: string }) => void = () => undefined;
    const { search } = setup({
      resolve: vi.fn(() => new Promise<{ text: string }>((done) => (answer = done))),
    });
    const picks: AddressPick[] = [];

    const done = search.pick({ kind: "suggestion", ...one("p1", "9 Oak Ave") }, (pick) =>
      picks.push(pick),
    );
    const atOnce = [...picks];
    answer({ text: "9 Oak Ave, Austin, TX 78701, USA" });
    await done;

    expect(atOnce).toEqual([{ street: "9 Oak Ave, Austin, TX", placeId: "p1" }]);
    expect(picks.at(-1)).toEqual({ street: "9 Oak Ave, Austin, TX 78701, USA", placeId: "p1" });
  });

  it("Given the person types while the full address is on its way, then it does not write over them", async () => {
    let answer: (full: { text: string }) => void = () => undefined;
    const { search } = setup({
      resolve: vi.fn(() => new Promise<{ text: string }>((done) => (answer = done))),
    });
    const picks: AddressPick[] = [];

    const done = search.pick({ kind: "suggestion", ...one("p1", "9 Oak Ave") }, (pick) =>
      picks.push(pick),
    );
    search.type("12 Elm");
    answer({ text: "9 Oak Ave, Austin, TX 78701, USA" });
    await done;

    expect(picks).toHaveLength(1);
    expect(search.typed).toBe("12 Elm");
  });
});

// Spec: agent-os/specs/2026-12-24-0911-odd-characters-last (B595).
describe("odd characters in the address search (B595)", () => {
  it("Given a business or address search with an odd character, when it is asked, then the text sent is clean; under 3 characters once clean, an emoji counting as one, nothing is asked", async () => {
    const { search, suggest } = setup();

    search.type("a😀");
    await vi.advanceTimersByTimeAsync(1000);
    search.type("9\u0007\u0001");
    await vi.advanceTimersByTimeAsync(1000);
    const short = suggest.mock.calls.length;
    search.type("9 Oak\u0000St \ud83d");
    await vi.advanceTimersByTimeAsync(1000);

    expect(short).toBe(0);
    expect(suggest.mock.calls.map(([input]) => input.text)).toEqual(["9 Oak St"]);
  });
});

// Spec: agent-os/specs/2026-12-25-2350-paid-features/b678.md (What people see)
// Assumed: `onTrouble(why)` says after each answer, pick or too short text which hint shows. The screens
// don't load in node, so how the fields use it is read from disk.
describe("address search is off (B678)", () => {
  const HINT = "Suggestions are off right now. Type the street, city and ZIP.";
  type Answer = () => Promise<Suggestion[]>;
  const refused =
    (code: string): Answer =>
    async () => {
      throw new ApiFailure(code);
    };
  const some: Answer = async () => [one("p1", "9 Oak Ave")];
  /** A search whose next answers are these, in order. */
  const answering = (...answers: Answer[]) => {
    const suggest = vi.fn<AddressSearchDeps["suggest"]>();
    for (const answer of answers) suggest.mockImplementationOnce(answer);
    return setup({ suggest });
  };
  const typeAndWait = async (search: Search, text: string) => {
    search.type(text);
    await vi.advanceTimersByTimeAsync(300);
  };

  it("Given no address searches left, when an address is typed, then the hint shows and what was typed can be sent", async () => {
    const { search, shown, trouble } = answering(refused("address_search_off"));

    await typeAndWait(search, "9 Oak");

    expect(trouble.at(-1)).toBe("off");
    expect(shown.at(-1) ?? []).toEqual([]);
    expect(search.typed).toBe("9 Oak");
  });

  // Spec: agent-os/specs/2027-01-02-0230-addresses-both-countries (B1005)
  it.each([
    ["feature_off", null],
    ["maps_unavailable", "failed"],
    ["rate_limited", "failed"],
    ["network_error", "failed"],
  ])(
    "Given a search refused with %s, also after suggestions were off, then there are no suggestions and the field says %s",
    async (code, why) => {
      const { search, shown, trouble } = answering(refused("address_search_off"), refused(code));
      await typeAndWait(search, "9 Oak");
      const before = trouble.at(-1);

      await typeAndWait(search, "9 Oak A");

      expect([before, trouble.at(-1)]).toEqual(["off", why]);
      expect(shown.at(-1) ?? []).toEqual([]);
    },
  );

  it("Given an answer with no address, then the field says none was found, also when the same text comes back without a new search", async () => {
    const { search, suggest, trouble } = answering(async () => [], some);

    await typeAndWait(search, "9 Oak");
    const first = trouble.at(-1);
    await typeAndWait(search, "9 Oak A");
    const second = trouble.at(-1);
    await typeAndWait(search, "9 Oak");

    expect([first, second, trouble.at(-1)]).toEqual(["none", null, "none"]);
    expect(suggest).toHaveBeenCalledTimes(2);
  });

  it("Given the hint shows, when suggestions come again, a row is picked or the text gets too short, then it is gone", async () => {
    const off = refused("address_search_off");
    const again = answering(off, some);
    const picked = answering(off);
    const short = answering(off);
    for (const { search } of [again, picked, short]) await typeAndWait(search, "9 Oak");
    const before = [again, picked, short].map((one) => one.trouble.at(-1));

    await typeAndWait(again.search, "9 Oak A");
    await filled(picked.search, { kind: "past", text: "9 Oak Ave, Austin, TX" });
    short.search.type("9");

    expect(before).toEqual(["off", "off", "off"]);
    expect([again, picked, short].map((one) => one.trouble.at(-1))).toEqual([null, null, null]);
  });

  it("Given the hint shows, when the person types on, then it stays until the next answer: the form does not jump", async () => {
    let answerNow: (list: Suggestion[]) => void = () => undefined;
    const slow: Answer = () => new Promise((done) => (answerNow = done));
    const { search, trouble } = answering(refused("address_search_off"), slow);
    await typeAndWait(search, "9 Oak");

    await typeAndWait(search, "9 Oak A");
    const whileAsking = [...trouble];
    answerNow([one("p1", "9 Oak Ave")]);
    await vi.advanceTimersByTimeAsync(0);

    expect(whileAsking).toEqual(["off"]);
    expect(trouble.at(-1)).toBe(null);
  });

  it("Given an old answer says suggestions are off after a newer one came, then there is no hint", async () => {
    let refuseOld: () => void = () => undefined;
    const old: Answer = () =>
      new Promise((_done, refuse) => {
        refuseOld = () => refuse(new ApiFailure("address_search_off"));
      });
    const { search, trouble } = answering(old, some);
    await typeAndWait(search, "9 Oak");
    await typeAndWait(search, "9 Oak A");

    refuseOld();
    await vi.advanceTimersByTimeAsync(0);

    expect(trouble.length).toBeGreaterThan(0);
    expect(trouble).not.toContain("off");
  });

  // The app has no @types/node, so type just the fs call used here.
  const { readFileSync } = (
    globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
  ).process.getBuiltinModule("node:fs") as { readFileSync(path: URL, encoding: "utf8"): string };
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

  it("Given New job, Add a job and Edit job, then the hint is the field's own line, in the words of the design", () => {
    const rows = read("./components/CustomerRows.tsx");
    const extras = read("../owner-job/components/JobExtras.tsx");

    expect(en).toMatchObject({ "newJob.address.off": HINT });
    for (const code of [rows, extras]) {
      expect(code).toMatch(/hint: t\(`newJob\.address\.\$\{(addresses\.)?trouble\}`\)/);
    }
  });

  it("Given the field has its own hint, when suggestions are off, then the field's own line shows", () => {
    const rows = read("./components/CustomerRows.tsx");

    // The last spread wins.
    const places = ["addresses.trouble && {", "address.noNumber", "address.lastUsed"].map((part) =>
      rows.indexOf(part),
    );
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });
});

// Spec: agent-os/specs/2027-01-01-2000-better-address-suggestions (B991)
describe("address search, apt and house number", () => {
  const WAIT = 300;
  const street: AddressRow = {
    kind: "suggestion",
    placeId: "p1",
    mainText: "9 Oak Ave",
    secondaryText: "Austin, TX",
  };

  it("Given a typed apt, then it is left out of the search and comes back after the full address", async () => {
    const { search, suggest } = setup();
    search.type("9 Oak Ave Apt 4B");
    await vi.advanceTimersByTimeAsync(WAIT);

    const picks = await filled(search, street);

    expect(suggest).toHaveBeenCalledWith({ text: "9 Oak Ave", sessionToken: "token-1" });
    expect(picks).toEqual([
      { street: "9 Oak Ave, Austin, TX, Apt 4B", placeId: "p1" },
      { street: "9 Oak Ave, Austin, TX 78701, USA, Apt 4B", placeId: "p1" },
    ]);
  });

  it("Given a pick of the street alone after a typed number, then the number stays, no place is sent and nothing is read", async () => {
    const { search, resolve } = setup();
    search.type("412 oak");

    const picks = await filled(search, { ...street, mainText: "Oak Ave", isStreet: true });

    expect(picks).toEqual([{ street: "412 Oak Ave, Austin, TX", placeId: null }]);
    expect(resolve).not.toHaveBeenCalled();
  });

  it("Given text added after a pick, then nothing is searched; given the pick itself changes, then it is", async () => {
    const { search, suggest } = setup();
    await filled(search, street);

    search.type("9 Oak Ave, Austin, TX 78701, USA, Apt 4");
    await vi.advanceTimersByTimeAsync(WAIT);
    const added = suggest.mock.calls.length;
    search.type("9 Oak Av");
    await vi.advanceTimersByTimeAsync(WAIT);

    expect([added, suggest.mock.calls.length]).toEqual([0, 1]);
  });

  it("Given the same text again, then its rows show at once and it is not asked again", async () => {
    const { search, suggest, shown } = setup();
    for (const text of ["9 Oak", "9 Oak A", "9 Oak"]) {
      search.type(text);
      if (text !== "9 Oak" || suggest.mock.calls.length === 0) {
        await vi.advanceTimersByTimeAsync(WAIT);
      }
    }

    expect(suggest).toHaveBeenCalledTimes(2);
    expect(shown.at(-1)).toEqual([one("p1", "9 Oak Ave")]);
  });

  it("Given Hebrew letters, then the pick is read in Hebrew", async () => {
    const { search, resolve } = setup();
    search.type("הרצל 12");

    await filled(search, { ...street, mainText: "הרצל 12" });

    expect(resolve).toHaveBeenCalledWith(expect.objectContaining({ language: "he" }));
  });
});
