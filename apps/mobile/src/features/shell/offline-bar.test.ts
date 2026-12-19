// Spec: agent-os/specs/2026-12-15-0715-offline-moves (F15: one bar on every tab, "Offline, 2
// actions waiting"; designs: today-today-empty-and-offline.png)
import { describe, expect, it } from "vitest";
import { offlineBar } from "./offline-bar";

describe("offline bar", () => {
  it(`Given the last API call found no network, when any tab shows, then the bar says "You're offline" and "Your updates will send when you're back"`, () => {
    const bar = offlineBar({ offline: true, waiting: 0 });

    expect(bar?.title).toBe("You're offline");
    expect(bar?.body).toContain("Your updates will send when you're back");
    expect(bar?.count).toBeNull();
  });

  it('Given 2 moves or closes waiting, when the bar shows, then it says "2 waiting"', () => {
    const bar = offlineBar({ offline: true, waiting: 2 });

    expect(bar?.title).toBe("You're offline");
    expect(bar?.count).toContain("2 waiting");
  });

  it("Given an answer from the API after being offline, when the tabs show, then the bar shows only the waiting count", () => {
    const bar = offlineBar({ offline: false, waiting: 2 });

    expect(bar?.title).toBeNull();
    expect(bar?.body).toBeNull();
    expect(bar?.count).toContain("2 waiting");
  });

  it("Given an answer from the API after being offline, when the tabs show, then the bar shows nothing when none wait", () => {
    const bar = offlineBar({ offline: false, waiting: 0 });

    expect(bar).toBeNull();
  });
});
