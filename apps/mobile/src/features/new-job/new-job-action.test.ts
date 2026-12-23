// Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4 (New job button, Permissions): the "+" beside
// the tab bar. `useNewJobAction` is a thin shell over this; the API checks `job.create` again.
import type { BusinessActions } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { chosenBusinessId } from "./business";
import { newJobAction } from "./new-job-action";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const avi: BusinessActions = { [A]: ["job.create", "job.view_all"] };
const dani: BusinessActions = { [A]: ["job.accept", "job.close"] };

/** The screens on top of each other. As Expo Router: `push` always adds one, `navigate` not twice. */
function fakeRouter() {
  const screens = ["/today"];
  return {
    screens,
    push: (href: string) => void screens.push(href),
    navigate: (href: string) => {
      if (screens.at(-1) !== href) screens.push(href);
    },
  };
}

describe("new job action", () => {
  it('Given Avi may create jobs in one business, then the "+" is named "New job"', () => {
    const action = newJobAction(avi, fakeRouter());

    expect(action).toMatchObject({ label: "New job", icon: "plus" });
  });

  it("Given Avi presses it, then `/new-job` opens through `navigate`, so a second quick tap opens no second sheet", () => {
    const router = fakeRouter();
    const action = newJobAction(avi, router);

    action?.onPress();
    action?.onPress();

    expect(router.screens).toEqual(["/today", "/new-job"]);
  });

  it('Given Dani without `job.create`, then there is no "+"', () => {
    const action = newJobAction(dani, fakeRouter());

    expect(action).toBeNull();
  });

  it('Given Dani may create jobs only in business B, then the "+" shows, and New job opens for B, never A', () => {
    const businesses: BusinessActions = { ...dani, [B]: ["job.accept", "job.create"] };

    const action = newJobAction(businesses, fakeRouter());
    const opensFor = [
      chosenBusinessId(businesses, { fixed: null, lastUsed: null }),
      chosenBusinessId(businesses, { fixed: null, lastUsed: A }),
      chosenBusinessId(businesses, { fixed: A, lastUsed: null }),
    ];

    expect(action?.label).toBe("New job");
    expect(opensFor).toEqual([B, B, B]);
  });

  it('Given the token is refreshed and `job.create` is gone, then the "+" goes without a new log in', () => {
    const router = fakeRouter();

    const before = newJobAction(avi, router);
    const after = newJobAction({ [A]: ["job.view_all"] }, router);

    expect(before).not.toBeNull();
    expect(after).toBeNull();
  });

  it('Given nobody is signed in, then there is no "+"', () => {
    const action = newJobAction(undefined, fakeRouter());

    expect(action).toBeNull();
  });
});
