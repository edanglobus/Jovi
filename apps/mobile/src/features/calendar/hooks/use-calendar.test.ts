// Spec: agent-os/specs/2026-12-24-0040-phone-calendar-v4 (B506). When the hook reads again and which week it
// gives the page. React Native can't render here: these few lines stand in for React, the hook runs as it is.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CALENDAR_REFRESH_MS } from "../calendar";
import type { WeekAnswer } from "../calendar-read";
import { A, NOW, OWNER, roles, TODAY, week } from "../fake-week";
import { useCalendar } from "./use-calendar";

type Interval = (query: { state: { data?: WeekAnswer; error: Error | null } }) => number | false;

const seen = vi.hoisted(() => ({
  cells: [] as unknown[],
  next: 0,
  effects: [] as (() => void)[],
  focused: true,
  appActive: true,
  answer: undefined as unknown,
  refetch: () => undefined as unknown,
  interval: undefined as unknown,
}));

vi.mock("react", () => {
  const useState = (first: unknown) => {
    const at = seen.next++;
    if (!(at in seen.cells)) seen.cells[at] = typeof first === "function" ? first() : first;
    const set = (to: unknown) => {
      seen.cells[at] = typeof to === "function" ? to(seen.cells[at]) : to;
    };
    return [seen.cells[at], set];
  };
  const useRef = (first: unknown) => useState({ current: first })[0];
  return {
    useState,
    useRef,
    // After the render, and only when one of `deps` changed.
    useEffect: (run: () => void, deps: unknown[]) => {
      const last = useRef(null) as { current: unknown[] | null };
      if (last.current && deps.every((one, i) => Object.is(one, last.current?.[i]))) return;
      last.current = deps;
      seen.effects.push(run);
    },
  };
});
vi.mock("@tanstack/react-query", () => ({
  queryOptions: (options: unknown) => options,
  useQuery: (options: { refetchInterval: unknown }) => {
    seen.interval = options.refetchInterval;
    return {
      data: seen.answer,
      error: null,
      isPending: seen.answer === undefined,
      dataUpdatedAt: seen.answer ? Date.now() : 0,
      errorUpdatedAt: 0,
      refetch: seen.refetch,
    };
  },
}));
vi.mock("expo-router", () => ({ useIsFocused: () => seen.focused }));
vi.mock("../../auth", () => ({ api: {} }));
vi.mock("../../shell", () => ({ useAppActive: () => seen.appActive }));

const refetch = vi.fn();

/** One render, then its effects. */
const render = (businesses = roles({ [A]: OWNER })) => {
  seen.next = 0;
  const page = useCalendar(businesses);
  for (const run of seen.effects.splice(0)) run();
  return page;
};
const phoneIn = (timeZone: string) =>
  vi
    .spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions")
    .mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  refetch.mockReset();
  Object.assign(seen, { cells: [], effects: [], focused: true, appActive: true, refetch });
  seen.answer = { kind: "week", week: week() };
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("read again", () => {
  it.each(["focused", "appActive"] as const)(
    "Given the screen or the app comes to the front (%s), then the week is read again, once; in the back not at all",
    (front) => {
      render();
      seen[front] = false;
      render();
      expect(refetch).not.toHaveBeenCalled();
      const every = seen.interval as Interval;
      expect(every({ state: { error: null } })).toBe(false);

      seen[front] = true;
      render();
      render();

      expect(refetch).toHaveBeenCalledTimes(1);
    },
  );

  it("Given no business to ask for, when the app comes to the front, then nothing is read", () => {
    const none = roles({});
    seen.answer = undefined;
    seen.appActive = false;
    render(none);
    seen.appActive = true;
    render(none);

    expect(refetch).not.toHaveBeenCalled();
  });

  it("Given a refused answer, which is no error, then it stops asking; a week is asked again every 15 s", () => {
    render();
    const every = seen.interval as Interval;
    const refused: WeekAnswer = { kind: "refused", code: "permission_denied" };

    expect(every({ state: { data: refused, error: null } })).toBe(false);
    expect(every({ state: { data: { kind: "week", week: week() }, error: null } })).toBe(
      CALENDAR_REFRESH_MS,
    );
  });
});

describe("the phone is on another day than the business", () => {
  it("Given the phone is on another day than the business, when the first answer starts on the phone's day, then the page is still loading, not an empty day", () => {
    // Sunday 11 PM in New York, Monday in Tokyo: the phone asked from the day after.
    vi.setSystemTime("2026-12-21T04:00:00.000Z");
    phoneIn("Asia/Tokyo");
    seen.answer = undefined;
    render();
    seen.answer = { kind: "week", week: week() };

    const page = render();

    expect(page.shown.day).toBe("2026-12-20");
    expect(page.shown.week).toBeUndefined();
    expect(page.state).toBe("loading");

    seen.answer = { kind: "week", week: week([], { from: "2026-12-20" }) };
    const next = render();
    expect(next.shown.week?.from).toBe("2026-12-20");
    expect(next.state).toBe("ready");
  });

  it("Given both are on one day, then the first answer shows at once", () => {
    phoneIn("America/Toronto");
    seen.answer = { kind: "week", week: week([], { from: TODAY }) };

    const page = render();

    expect(page.shown).toMatchObject({ day: TODAY, from: TODAY, week: { from: TODAY } });
    expect(page.state).toBe("ready");
  });
});
