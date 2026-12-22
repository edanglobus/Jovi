// Spec: agent-os/specs/2026-12-22-1100-clear-reads-on-sign-out (When the saved reads go). One run
// is one person's time signed in: what ends it and what does not, on a store the test drives.
import type { SessionState } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { createSessionRun } from "./session-run";

const LOADING: SessionState = { status: "loading" };
const NO_ONE: SessionState = { status: "signed_out" };
const signedIn = (userId: string, accessToken = "token-1"): SessionState => ({
  status: "signed_in",
  session: { userId, accessToken },
});

/** A session store in memory: `become` tells every listener, as the real one does. */
function fakeStore(first: SessionState = LOADING) {
  let state = first;
  const listeners = new Set<() => void>();
  return {
    state: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    become(next: SessionState) {
      state = next;
      for (const listener of [...listeners]) listener();
    },
  };
}

/** A run on a store already in `first`, with spies on both ways to hear of an end. */
function runOn(first: SessionState) {
  const store = fakeStore(first);
  const run = createSessionRun(store as never);
  const ended = vi.fn();
  const told = vi.fn();
  run.onEnd(ended);
  const stop = run.subscribe(told);
  return { store, run, ended, told, stop, before: run.current() };
}

describe("a session run ends (B390)", () => {
  it("Given a signed-in owner, when the auth client reports no session, then the run ends once", () => {
    const { store, run, ended, told, before } = runOn(signedIn("a"));

    store.become(NO_ONE);
    store.become(NO_ONE);

    expect(run.current()).toBe(before + 1);
    expect(ended).toHaveBeenCalledTimes(1);
    expect(told).toHaveBeenCalledTimes(1);
  });

  it("Given owner A with a page open, when the session becomes owner B's with no signed-out step between, then the run ends", () => {
    const { store, run, ended, before } = runOn(signedIn("a"));

    store.become(signedIn("b"));

    expect(run.current()).toBe(before + 1);
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it("Given an owner who logged out, when the same person logs in again and out again, then each log out ends a new run", () => {
    const { store, run, ended, before } = runOn(signedIn("a"));

    store.become(NO_ONE);
    store.become(signedIn("a"));
    const again = run.current();
    store.become(NO_ONE);

    expect(again).toBe(before + 1);
    expect(run.current()).toBe(before + 2);
    expect(ended).toHaveBeenCalledTimes(2);
  });

  it("Given someone who stopped listening, when the session ends, then they are not told", () => {
    const { store, told, stop } = runOn(signedIn("a"));
    stop();

    store.become(NO_ONE);

    expect(told).not.toHaveBeenCalled();
  });
});

describe("a session run goes on (B390)", () => {
  it("Given a signed-in owner, when their token is refreshed or the same person is reported again, then the run goes on", () => {
    const { store, run, ended, told, before } = runOn(signedIn("a", "token-1"));

    store.become(signedIn("a", "token-2"));
    store.become(signedIn("a", "token-2"));

    expect(run.current()).toBe(before);
    expect(ended).not.toHaveBeenCalled();
    expect(told).not.toHaveBeenCalled();
  });

  it.each([
    ["the page is loading", LOADING],
    ["no one is signed in", NO_ONE],
  ])("Given %s, when a person logs in, then no run ends", (_name, first) => {
    const { store, run, ended, told, before } = runOn(first);

    store.become(NO_ONE);
    store.become(signedIn("a"));

    expect(run.current()).toBe(before);
    expect(ended).not.toHaveBeenCalled();
    expect(told).not.toHaveBeenCalled();
  });
});
