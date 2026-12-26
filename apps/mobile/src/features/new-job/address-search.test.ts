// Spec: agent-os/specs/2026-12-15-0156-address-autocomplete (App, new job address field)
// The hook use-address-suggestions is a thin shell over this plain controller, because the app
// has no React renderer in its unit tests.
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from "vitest";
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
  const search = createAddressSearch({
    suggest,
    resolve,
    newSessionToken: () => `token-${++n}`,
    onSuggestions: (list: Suggestion[]) => shown.push(list),
  });
  return { search, suggest, resolve, shown };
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
  it("Given the owner types, when 300 ms pass with no new key, then suggestAddresses is asked once with the latest text and the search's session token", async () => {
    const { search, suggest } = setup();

    search.type("9 O");
    await vi.advanceTimersByTimeAsync(200);
    search.type("9 Oak");
    await vi.advanceTimersByTimeAsync(299);
    expect(suggest).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(suggest).toHaveBeenCalledTimes(1);
    expect(suggest).toHaveBeenCalledWith({ text: "9 Oak", sessionToken: "token-1" });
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
