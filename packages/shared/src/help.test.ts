// Spec: agent-os/specs/2026-12-22-2308-help-screens. The acceptance lines are tested through each app
// (mobile features/help/help.test.ts, web settings/pages/help-page.dom.test.tsx); here are the shared
// rules both use.
import { describe, expect, it } from "vitest";
import { cleanDevice, helpQuestions, versionText, versionToSend } from "./help";
import { type BusinessActions, feedbackInputSchema, feedbackLimits } from "./index";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const OWNER = ["team.manage", "job.close", "settlement.manage", "export.run"] as const;
const TECH = ["job.accept", "job.close", "balance.view_own"] as const;

describe("Help, shared rules (B328)", () => {
  it("Given an owner, then the phone lists invite, split, settle, estimate and offline (B539), and the web also lists export", () => {
    const owner: BusinessActions = { [A]: OWNER };

    const phone = helpQuestions("phone", owner);
    const web = helpQuestions("web", owner);

    expect(phone).toEqual(["invite", "split", "settle", "estimate", "offline"]);
    expect(web).toEqual(["invite", "split", "settle", "estimate", "export", "offline"]);
  });

  it("Given a tech on the phone, then split, estimate and offline are listed; a tech in A who owns B gets the owner questions", () => {
    const tech = helpQuestions("phone", { [A]: TECH });
    const both = helpQuestions("phone", { [A]: TECH, [B]: OWNER });

    expect(tech).toEqual(["split", "estimate", "offline"]);
    expect(both).toEqual(["invite", "split", "settle", "estimate", "offline"]);
  });

  // Spec: agent-os/specs/2026-12-24-0643-phone-estimates (B539)
  it("Given a person with `job.close`, when Help opens on the phone, then the estimate question is in the web's place in the list; without `job.close` it doesn't show", () => {
    const held: BusinessActions = { [A]: OWNER };
    const web = helpQuestions("web", held);

    const phone = helpQuestions("phone", held);
    const without = helpQuestions("phone", { [A]: OWNER.filter((key) => key !== "job.close") });

    expect(phone).toEqual(web.filter((key) => key !== "export"));
    expect(phone).toContain("estimate");
    expect(without).toEqual(["invite", "split", "settle", "offline"]);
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
});
