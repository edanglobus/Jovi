// Spec: agent-os/specs/2026-12-19-0905-web-create-account (Setup page): the gate holds the setup
// page until the phone is saved, though the refreshed token already holds the business.
import { describe, expect, it, vi } from "vitest";
import { heldPage, holdSetUpPage, setUpHold } from "./setup-hold";

describe("setup hold (B275)", () => {
  it("Given a setup in flight, when the refreshed token makes the person an owner, then the setup page stays until it is released", () => {
    const listener = vi.fn();
    const stop = setUpHold.subscribe(listener);

    const release = holdSetUpPage();
    const during = heldPage("owner", setUpHold.isHeld());
    release();
    release();
    const after = heldPage("owner", setUpHold.isHeld());
    stop();

    expect(during).toBe("set_up");
    expect(after).toBe("owner");
    expect(setUpHold.isHeld()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("Given a hold, when the page is anything but owner, then the hold changes nothing", () => {
    const pages = (["loading", "log_in", "set_up", "use_phone_app"] as const).map((page) =>
      heldPage(page, true),
    );

    expect(pages).toEqual(["loading", "log_in", "set_up", "use_phone_app"]);
  });
});
