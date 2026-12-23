// Spec: agent-os/specs/2026-12-22-2308-help-screens. The acceptance lines are tested through each app
// (mobile features/help/help.test.ts, web settings/pages/help-page.dom.test.tsx); here are the shared
// rules both use.
import { describe, expect, it } from "vitest";
import { cleanDevice, helpQuestions, LEGAL_PAGES, versionText, versionToSend } from "./help";
import { type BusinessActions, feedbackInputSchema, feedbackLimits } from "./index";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const OWNER = ["team.manage", "settlement.manage", "export.run"] as const;
const TECH = ["job.accept", "balance.view_own"] as const;

describe("Help, shared rules (B328)", () => {
  it("Given an owner, then the phone lists invite, split, settle and offline, and the web also lists export", () => {
    const owner: BusinessActions = { [A]: OWNER };

    const phone = helpQuestions("phone", owner);
    const web = helpQuestions("web", owner);

    expect(phone).toEqual(["invite", "split", "settle", "offline"]);
    expect(web).toEqual(["invite", "split", "settle", "export", "offline"]);
  });

  it("Given a tech on the phone, then only split and offline are listed; a tech in A who owns B gets the owner questions", () => {
    const tech = helpQuestions("phone", { [A]: TECH });
    const both = helpQuestions("phone", { [A]: TECH, [B]: OWNER });

    expect(tech).toEqual(["split", "offline"]);
    expect(both).toEqual(["invite", "split", "settle", "offline"]);
  });

  it('Given version 1.0.0 and build 42, then it reads "1.0.0 (42)" and `1.0.0+42` is sent; without a build, "1.0.0" and `1.0.0`', () => {
    const withBuild = [versionText("1.0.0", "42"), versionToSend("1.0.0", "42")];
    const without = [versionText("1.0.0", null), versionToSend("1.0.0", "")];

    expect(withBuild).toEqual(["1.0.0 (42)", "1.0.0+42"]);
    expect(without).toEqual(["1.0.0", "1.0.0"]);
  });

  it.each([
    ["empty", ""],
    ["only spaces", "   "],
    ["over 120 characters", "x".repeat(400)],
    ["control characters", "iPhone\u0000 15,\niOS\u009f 18.2\t"],
  ])("Given a device text that is %s, then what is sent passes the contract", (_, device) => {
    const sent = cleanDevice(device);

    expect(feedbackInputSchema.shape.device.safeParse(sent).success).toBe(true);
    expect(sent.length).toBeLessThanOrEqual(feedbackLimits.deviceMaxChars);
    if (!device.trim()) expect(sent).toBe("unknown");
  });

  it("Given the legal pages are not live, then the flag is off and the paths are `/terms` and `/privacy`", () => {
    expect(LEGAL_PAGES).toEqual({ areLive: false, terms: "/terms", privacy: "/privacy" });
  });
});
