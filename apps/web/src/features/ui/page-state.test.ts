// Spec: agent-os/specs/2026-12-14-2230-web-layout (Page states).
import { describe, expect, it } from "vitest";
import { pageState, showsData } from ".";

const query = {
  isPending: false,
  hasData: true,
  isEmpty: false,
  errorCode: null as string | null,
  online: true,
};

describe("pageState", () => {
  it("Given a query still loading with no data, when pageState runs, then it is loading", () => {
    const loading = { ...query, isPending: true, hasData: false };

    const state = pageState(loading);

    expect(state).toBe("loading");
  });

  it("Given a loaded query with no items, when pageState runs, then it is empty", () => {
    const empty = { ...query, isEmpty: true };

    const state = pageState(empty);

    expect(state).toBe("empty");
  });

  it("Given a failed query whose error is not service_unavailable, when pageState runs, then it is error", () => {
    const failed = { ...query, hasData: false, errorCode: "internal_error" };

    const state = pageState(failed);

    expect(state).toBe("error");
  });

  it("Given service_unavailable or the browser offline, when pageState runs, then it is offline", () => {
    const unavailable = { ...query, hasData: false, errorCode: "service_unavailable" };
    const browserOffline = { ...query, isPending: true, hasData: false, online: false };

    const states = [pageState(unavailable), pageState(browserOffline)];

    expect(states).toEqual(["offline", "offline"]);
  });

  it("Given data already loaded and the browser goes offline, when pageState runs, then it is offline and the data is still shown under the offline banner", () => {
    const loadedOffline = { ...query, online: false };

    const state = pageState(loadedOffline);

    expect(state).toBe("offline");
    expect(showsData(loadedOffline)).toBe(true);
    expect(showsData({ ...loadedOffline, hasData: false })).toBe(false);
  });

  it("Given a loaded query with items and the browser online, when pageState runs, then it is ready", () => {
    const state = pageState(query);

    expect(state).toBe("ready");
  });
});
