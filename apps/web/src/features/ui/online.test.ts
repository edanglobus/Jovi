// Spec: agent-os/specs/2026-12-14-2230-web-layout (Page states). useOnline listens through
// listenOnline, so the browser events are tested here without a DOM.
import { describe, expect, it } from "vitest";
import { listenOnline } from ".";

describe("useOnline", () => {
  it("Given the browser fires offline then online, when useOnline listens, then it reports false then true", () => {
    const browser = new EventTarget();
    const reports: boolean[] = [];
    const stop = listenOnline(browser, (online) => reports.push(online));

    browser.dispatchEvent(new Event("offline"));
    browser.dispatchEvent(new Event("online"));
    stop();
    browser.dispatchEvent(new Event("offline"));

    expect(reports).toEqual([false, true]);
  });
});
