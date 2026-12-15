// Spec: agent-os/specs/2026-12-15-1651-questions-drawer-states (Drawer states; B214).
// `questionsDrawerState(view, timeZone)` picks what the open questions drawer shows:
// "loading", "error", "empty" or "ready". It is never nothing.
import type { FixRequest } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import type { QuestionsView } from "./hooks/use-questions";
import { questionsDrawerState } from "./questions";

const ZONE = "America/Chicago";

const ask = {
  id: "0193b6a0-7c00-7000-8000-000000000401",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  jobId: "0193b6a0-7c00-7000-8000-0000000003a1",
  jobNumber: 1842,
  jobTypeName: "Drain cleaning",
  techId: "0193b6a0-7c00-7000-8000-0000000000a6",
  techName: "Naomi",
  reason: "parts_missing",
  note: null,
  createdAt: "2026-12-09T18:00:00.000Z",
  answeredAt: null,
} as unknown as FixRequest;

type ViewOver = { asks?: FixRequest[] | undefined; loading?: boolean; failed?: boolean };
const view = (over: ViewOver): QuestionsView =>
  ({
    asks: undefined,
    loading: false,
    failed: false,
    hasMore: false,
    moreFailed: false,
    onMore: () => undefined,
    onRefresh: () => undefined,
    onRetry: () => undefined,
    ...over,
  }) as QuestionsView;

const drawerState = questionsDrawerState;

describe("questions drawer state", () => {
  it('Given open asks were shown and the questions drawer is opened, when the fresh read fails, then the state is "error"', () => {
    const failedRead = view({ asks: undefined, failed: true });

    const state = drawerState(failedRead, ZONE);

    expect(state).toBe("error");
  });

  it('Given the drawer shows the error, when Try again is pressed and the read runs, then the state is "loading"', () => {
    const retrying = view({ asks: undefined, failed: false, loading: true });

    const state = drawerState(retrying, ZONE);

    expect(state).toBe("loading");
  });

  it('Given open asks were shown and the questions drawer is opened, when the fresh read answers no open ask, then the state is "empty"', () => {
    const none = view({ asks: [] });

    const state = drawerState(none, ZONE);

    expect(state).toBe("empty");
  });

  it('Given open asks were shown and the questions drawer is opened, when the fresh read is still running, then the held asks show ("ready")', () => {
    const refetching = view({ asks: [ask], loading: true });

    const state = drawerState(refetching, ZONE);

    expect(state).toBe("ready");
  });

  it('Given the drawer is open with no asks held, when the asks are being read, then the state is "loading"', () => {
    const reading = view({ asks: undefined, loading: true });

    const state = drawerState(reading, ZONE);

    expect(state).toBe("loading");
  });

  it('Given the drawer is open, when the business time zone is loading, then the state is "loading"', () => {
    const held = view({ asks: [ask] });

    const state = drawerState(held, null);

    expect(state).toBe("loading");
  });

  it('Given the drawer is open, when the fresh read answers 403 or 404, then the state is "error" and no ask shows', () => {
    const denied = view({ asks: undefined, failed: true });

    const state = drawerState(denied, ZONE);

    expect(state).toBe("error");
  });

  it("Given the drawer is open, when it shows, then it is never empty: it shows the asks, loading, the error or the empty state", () => {
    const views = [
      view({ asks: [ask] }),
      view({ asks: [ask], loading: true }),
      view({ asks: [] }),
      view({ asks: undefined, loading: true }),
      view({ asks: undefined, failed: true }),
      view({ asks: undefined }),
    ];

    const states = views.flatMap((one) => [drawerState(one, ZONE), drawerState(one, null)]);

    for (const state of states) expect(["loading", "error", "empty", "ready"]).toContain(state);
  });
});
