// Spec: agent-os/specs/2026-12-24-0430-clean-text-left (B571), the invite name the phone sends.
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { BUSINESS, fakeCall, LUIS_PHONE, made, NOW } from "./fake-team";
import { createInviteFlow } from "./invite-flow";

function sheet() {
  const api = fakeCall({ createInvite: [made(1, { channel: "text", phone: LUIS_PHONE })] });
  const flow = createInviteFlow({
    call: api.call,
    client: new QueryClient(),
    businessId: BUSINESS,
    invite: null,
    facts: () => ({ businessName: "Key Pro", defaultPercent: 35, timeZone: "America/Chicago" }),
    now: () => new Date(NOW),
    mayManage: () => true,
    openUrl: async () => undefined,
    share: async () => undefined,
    alert: () => undefined,
    close: () => undefined,
  });
  flow.open();
  flow.setContact("(512) 555-0163");
  return { flow, api };
}

describe("invite name (B571)", () => {
  it("Given a business, invite or sign up name with a tab or half an emoji inside, when the app builds the body, then it is one clean line the contract accepts", async () => {
    const { flow, api } = sheet();
    flow.setName("Luis\tPerez \ud83d");

    await flow.press();

    // The fake call throws on a body the contract refuses.
    expect(api.bodies("createInvite")).toMatchObject([{ name: "Luis Perez" }]);
  });

  it("Given such a name of control characters only, when the form is checked, then it says the name is missing", async () => {
    const { flow, api } = sheet();
    flow.setName("\u0007\u0001");

    await flow.press();

    expect(flow.state().errors.name).toBe(t("team.invite.nameMissing"));
    expect(api.sent).toEqual([]);
  });
});
