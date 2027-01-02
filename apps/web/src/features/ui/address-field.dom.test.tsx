// Spec: agent-os/specs/2027-01-01-2000-better-address-suggestions (Web) (B991)
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddressField, type AddressPick } from "./AddressField";

interface Body {
  text?: string;
  placeId?: string;
  sessionToken: string;
}
const net = vi.hoisted(() => ({
  call: vi.fn<(route: { id: string }, input: { body: Body }) => Promise<unknown>>(),
}));
vi.mock("../../api", () => ({ getApi: () => ({ call: net.call }) }));

const place = (placeId: string, mainText: string) => ({
  placeId,
  mainText,
  secondaryText: "Dallas, TX",
});
const FULL = "5200 McKinney Ave, Dallas, TX 75205, USA";
/** What each route answers; a test can hold one back. */
const answers: Record<string, () => Promise<unknown>> = {};
const bodies = (id: string) =>
  net.call.mock.calls.filter(([route]) => route.id === id).map(([, { body }]) => body);

let root: Root;
let picks: AddressPick[] = [];
const outerKeys = vi.fn();

function Form({ opensWith = "", isDraft }: { opensWith?: string; isDraft?: boolean }) {
  const [value, setValue] = useState(opensWith);
  const [picked, setPicked] = useState<string | null>(null);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: stands for the panel around the field
    <div onKeyDown={(event) => outerKeys(event.key)}>
      <AddressField
        label="Address"
        businessId="b1"
        value={value}
        isKnown={value === picked}
        {...(isDraft && { isDraft })}
        onType={setValue}
        onPick={(pick) => {
          picks.push(pick);
          setPicked(pick.text);
          setValue(pick.text);
        }}
      />
    </div>
  );
}

const field = () => document.querySelector("input") as HTMLInputElement;
const rows = () =>
  [...document.querySelectorAll("[data-place]")].map((row) => row.getAttribute("data-place"));
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
async function type(text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function search(text: string) {
  await type(text);
  await wait(300);
  // The answer is drawn one tick after it comes.
  await wait(1);
}
async function key(name: string) {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
  await act(async () => void field().dispatchEvent(event));
  await wait(0);
  return event;
}

const open = (form: ReactNode) =>
  act(async () =>
    root.render(<QueryClientProvider client={new QueryClient()}>{form}</QueryClientProvider>),
  );

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  picks = [];
  outerKeys.mockClear();
  answers.suggestAddresses = async () => ({
    ok: true,
    value: { suggestions: [place("p1", "5200 McKinney Ave"), place("p2", "5201 McKinney Ave")] },
  });
  answers.resolveAddress = async () => ({ ok: true, value: { address: { text: FULL } } });
  net.call.mockReset();
  net.call.mockImplementation(({ id }) => answers[id]?.() ?? Promise.reject(new Error(id)));
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await open(<Form />);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("address field", () => {
  it("Given the next letter, then the list stays until the new answer", async () => {
    await search("5200 McK");
    let answer: (value: unknown) => void = () => undefined;
    answers.suggestAddresses = () => new Promise((done) => (answer = done));

    await type("5200 McKi");
    const typing = rows();
    await wait(300);
    const asked = rows();
    await act(async () => answer({ ok: true, value: { suggestions: [place("p3", "x")] } }));
    await wait(1);

    expect([typing, asked, rows()]).toEqual([["p1", "p2"], ["p1", "p2"], ["p3"]]);
  });

  it("Given the same text again, then it is not asked again", async () => {
    await search("5200 McK");
    await search("5200 McKi");
    await search("5200 McK");

    expect(bodies("suggestAddresses")).toHaveLength(2);
  });

  it("Given the arrows and Enter, then that row is picked and the form is not sent; with no row chosen, Enter is the form's", async () => {
    await search("5200 McK");
    const before = await key("Enter");
    await key("ArrowDown");
    await key("ArrowDown");
    const active = document.getElementById(field().getAttribute("aria-activedescendant") ?? "");
    const enter = await key("Enter");

    expect(active?.getAttribute("data-place")).toBe("p2");
    expect([before.defaultPrevented, enter.defaultPrevented]).toEqual([false, true]);
    expect(picks[0]).toEqual({ text: "5201 McKinney Ave, Dallas, TX", placeId: "p2" });
    expect(rows()).toEqual([]);
  });

  it("Given Escape, then only the list closes; the next Escape is the panel's", async () => {
    await search("5200 McK");

    await key("Escape");
    const first = { rows: rows(), outer: outerKeys.mock.calls.length };
    await key("Escape");

    expect(first).toEqual({ rows: [], outer: 0 });
    expect(outerKeys).toHaveBeenCalledWith("Escape");
  });

  it("Given the field is left, then the list closes", async () => {
    await search("5200 McK");

    await act(async () => field().focus());
    await act(async () => field().blur());

    expect(rows()).toEqual([]);
  });

  it("Given a pick, then the full address comes in with the apt, and the next search has a new session token", async () => {
    await search("5200 McK apt 4");
    await key("ArrowDown");
    await key("Enter");
    await search("9 Oak");

    const [first, next] = bodies("suggestAddresses");
    expect(first?.text).toBe("5200 McK");
    expect(picks.at(-1)).toEqual({ text: `${FULL}, apt 4`, placeId: "p1" });
    expect(bodies("resolveAddress")[0]).toMatchObject({ sessionToken: first?.sessionToken });
    expect(next?.sessionToken).not.toBe(first?.sessionToken);
  });

  it("Given the text was changed before the full address came, then the typed text stays", async () => {
    let answer: (value: unknown) => void = () => undefined;
    answers.resolveAddress = () => new Promise((done) => (answer = done));
    await search("5200 McK");
    await key("ArrowDown");
    await key("Enter");

    await type("5200 McKinney Ave, Dallas, TX, rear door");
    await act(async () => answer({ ok: true, value: { address: { text: FULL } } }));

    expect(field().value).toBe("5200 McKinney Ave, Dallas, TX, rear door");
  });

  it("Given a street alone after a typed number, then the number stays, no place is sent and the list stays closed", async () => {
    answers.suggestAddresses = async () => ({
      ok: true,
      value: { suggestions: [{ ...place("p1", "McKinney Ave"), isStreet: true }] },
    });
    await search("5200 McK");
    await key("ArrowDown");
    await key("Enter");
    await wait(300);

    expect(field().value).toBe("5200 McKinney Ave, Dallas, TX");
    expect([picks, rows(), bodies("resolveAddress")]).toEqual([[], [], []]);
  });

  it("Given the form is closed before the full address came, then it gets nothing more", async () => {
    let answer: (value: unknown) => void = () => undefined;
    answers.resolveAddress = () => new Promise((done) => (answer = done));
    await search("5200 McK");
    await key("ArrowDown");
    await key("Enter");

    await act(async () => root.render(null));
    await act(async () => answer({ ok: true, value: { address: { text: FULL } } }));

    expect(picks).toHaveLength(1);
  });

  it("Given a row is chosen and the next answer does not have it, then Enter picks nothing", async () => {
    await search("5200 McK");
    await key("ArrowDown");
    answers.suggestAddresses = async () => ({
      ok: true,
      value: { suggestions: [place("p3", "52 Oak"), place("p1", "5200 McKinney Ave")] },
    });
    await type("5200 McKi");
    await key("ArrowDown");
    await wait(300);
    await wait(1);
    const moved = document.getElementById(field().getAttribute("aria-activedescendant") ?? "");
    answers.suggestAddresses = async () => ({
      ok: true,
      value: { suggestions: [place("p4", "53 Elm")] },
    });
    await type("53");
    await search("53 Elm");
    await key("Enter");

    expect(moved?.getAttribute("data-place")).toBe("p1");
    expect(picks).toEqual([]);
  });

  it("Given Escape closed the list, when an arrow is pressed, then it opens again", async () => {
    await search("5200 McK");
    await key("Escape");
    await key("ArrowDown");

    expect(rows()).toEqual(["p1", "p2"]);
  });

  // Spec: agent-os/specs/2027-01-02-0230-addresses-both-countries (B1005)
  it.each([
    [true, ["5200 McKinney"]],
    [false, []],
  ])(
    "Given it opens with a typed address (a draft: %s), when it is pressed, then %j is searched",
    async (isDraft, asked) => {
      await open(<Form key="again" opensWith="5200 McKinney" isDraft={isDraft} />);
      await wait(300);
      const before = bodies("suggestAddresses").length;

      await act(async () => field().focus());
      await wait(300);
      await wait(1);

      expect(before).toBe(0);
      expect(bodies("suggestAddresses").map(({ text }) => text)).toEqual(asked);
    },
  );

  // Spec: agent-os/specs/2027-01-02-0800-addresses-while-typing (B1023)
  it("Given the third letter, then it is asked at once; typed on without a pause over a slow line, then rows show before the person stops, never older ones, and the whole text is asked last", async () => {
    net.call.mockImplementation(
      (_route, { body: { text = "" } }) =>
        new Promise((done) =>
          setTimeout(() => done({ ok: true, value: { suggestions: [place(text, text)] } }), 600),
        ),
    );
    const whole = "110 Covina avenue long beach";
    const seen: string[] = [];
    await type("110");
    await wait(0);
    const first = bodies("suggestAddresses").map(({ text }) => text);

    for (let end = 4; end <= whole.length; end++) {
      await type(whole.slice(0, end));
      await wait(150);
      seen.push(rows()[0] ?? "");
    }
    await wait(300);
    await wait(600);
    await wait(1);

    expect(first).toEqual(["110"]);
    expect(new Set(seen).size).toBeGreaterThan(5);
    const lengths = seen.map((text) => text.length);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
    expect(rows()).toEqual([whole]);
    const asked = bodies("suggestAddresses");
    // With the pick, 12 calls or fewer are one search of the plan.
    expect(asked.length).toBeLessThanOrEqual(11);
    expect(new Set(asked.map(({ sessionToken }) => sessionToken)).size).toBe(1);
  });

  it("Given a pick while the next answer is on its way, then that answer shows nothing", async () => {
    await search("5200 McK");
    answers.suggestAddresses = () =>
      new Promise((done) =>
        setTimeout(() => done({ ok: true, value: { suggestions: [place("late", "x")] } }), 200),
      );
    await type("5200 McKi");
    await wait(260);

    await act(async () => document.querySelector<HTMLElement>('[data-place="p1"]')?.click());
    await wait(500);

    expect(picks.at(-1)?.placeId).toBe("p1");
    expect(rows()).toEqual([]);
  });

  it("Given the text gets too short, then an answer on its way shows nothing", async () => {
    answers.suggestAddresses = () =>
      new Promise((done) =>
        setTimeout(() => done({ ok: true, value: { suggestions: [place("late", "x")] } }), 200),
      );
    await type("5200");
    await wait(50);
    await type("52");
    await wait(500);

    expect(rows()).toEqual([]);
  });
});
