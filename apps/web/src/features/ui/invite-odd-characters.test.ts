// Spec: agent-os/specs/2026-12-24-0430-clean-text-left (B571), the invite name the web sends.
import { createInvite } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { checkInvite, EMPTY_INVITE } from "./invite";

const form = (name: string) => ({ ...EMPTY_INVITE, name, phone: "(512) 555-0163" });

describe("invite name (B571)", () => {
  it("Given a business, invite or sign up name with a tab or half an emoji inside, when the app builds the body, then it is one clean line the contract accepts", () => {
    const checked = checkInvite(form("Luis\tPerez \ud83d"));

    const invite = checked.ok ? checked.invite : null;
    expect(invite?.name).toBe("Luis Perez");
    const body = { businessId: "0193b6a0-7c00-7000-8000-00000000000a", ...invite };
    expect(createInvite.body.safeParse(body).success).toBe(true);
  });

  it("Given such a name of control characters only, when the form is checked, then it says the name is missing", () => {
    const checked = checkInvite(form("\u0007\u0001"));

    expect(checked).toEqual({ ok: false, errors: { name: t("team.invite.nameMissing") } });
  });
});
