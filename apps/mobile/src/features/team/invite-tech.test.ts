// Spec: agent-os/specs/2026-12-21-0300-invite-a-tech-phone (B38), acceptance.md "Invite a tech
// screen". Design 252:9095 (form) and 252:9175 (share sheet). The screen is thin; what it shows
// and sends is decided in invite-tech.ts (plain TS). Assumed door of that file:
//   inviteTechEntry(businesses): the Me row { label, href } or null (needs team.manage)
//   readBusinessDefault({ call, businessId }): getBusinessSplit -> number | null
//   newInvite(): InviteDraft { name, phone, pick }  pick: { kind: "default" } | { kind: "custom", percent }
//   pickCustom(draft, businessDefault), pickDefault(draft), stepShare(draft, 1 | -1)
//   inviteView(draft, { businessDefault }): title, nameLabel, phoneLabel, shareLabel,
//     defaultChoice { label, picked }, customChoice { label, picked, percent }, send
//   shareInvite({ call, share, businessId, businessName }, draft): checks, sends createInvite,
//     then opens the system share sheet -> { kind: "shared" } | { kind: "invalid", errors }
//     | { kind: "failed", text }
import type { ApiResult } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  inviteTechEntry,
  inviteView,
  newInvite,
  pickCustom,
  readBusinessDefault,
  shareInvite,
  stepShare,
} from "./invite-tech";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const TOKEN = "k7Qx9_abc-123k7Qx9_abc-123k7Qx9_abc-123abcd";

type Answer = ApiResult<unknown>;
const ok = (value: unknown): Answer => ({ ok: true, value });
const failure = (code: string, status?: number): Answer => ({
  ok: false,
  error: { code, message: code },
  ...(status === undefined ? {} : { status }),
});

/** Stands in for api.call: answers by route id and keeps what was sent. */
function fakeCall(answers: Record<string, Answer>) {
  const sent: { routeId: string; input: unknown }[] = [];
  const call = async (route: { id: string }, input: unknown) => {
    sent.push({ routeId: route.id, input });
    return answers[route.id] ?? failure("internal_error", 500);
  };
  return { call: call as never, sent };
}

/** Stands in for React Native's Share.share and keeps what it was asked to share. */
function fakeShare() {
  const shared: { title?: string; message: string }[] = [];
  const share = async (content: { title?: string; message: string }) => {
    shared.push(content);
  };
  return { share, shared };
}

const LINK = `https://app.example.com/join#t=${TOKEN}`;
const created = ok({
  invite: {
    id: "0193b6a0-7c00-7000-8000-0000000000f1",
    businessId: BUSINESS,
    phone: "+15551234567",
    email: null,
    channel: null,
    name: "Tia Lopez",
    techPercent: 35,
    expiresAt: "2026-12-28T03:00:00.000Z",
  },
  token: TOKEN,
  link: LINK,
});

function sendSetup(answer: Answer = created) {
  const { call, sent } = fakeCall({ createInvite: answer });
  const { share, shared } = fakeShare();
  const send = (draft: ReturnType<typeof newInvite>) =>
    shareInvite({ call, share, businessId: BUSINESS, businessName: "Key Pro" }, draft);
  return { send, sent, shared };
}

const filled = (parts: Partial<ReturnType<typeof newInvite>> = {}) => ({
  ...newInvite(),
  name: "Tia Lopez",
  phone: "(555) 123-4567",
  ...parts,
});

describe("Entry", () => {
  it('Given an owner on the Me tab, when it shows, then it has an "Invite a tech" row; a tech (no `team.manage`) has none', () => {
    const owner = { [BUSINESS]: ["team.manage", "job.create"] };
    const tech = { [OTHER_BUSINESS]: ["job.accept", "job.close"] };

    const ownerRow = inviteTechEntry(owner);
    const techRow = inviteTechEntry(tech);

    expect(ownerRow?.label).toBe("Invite a tech");
    expect(ownerRow?.href).toContain("/team/invite");
    expect(ownerRow?.href).toContain(BUSINESS);
    expect(techRow).toBeNull();
  });
});

describe("Invite a tech screen", () => {
  it('Given the Invite a tech screen, when it opens, then it shows Name, Mobile phone and Tech share with "Business default {n}%" from the business split, picked', async () => {
    const { call, sent } = fakeCall({
      getBusinessSplit: ok({ split: { businessId: BUSINESS, defaultTechPercent: 35 } }),
    });

    const businessDefault = await readBusinessDefault({ call, businessId: BUSINESS });
    const view = inviteView(newInvite(), { businessDefault });

    expect(sent.map((s) => s.routeId)).toEqual(["getBusinessSplit"]);
    expect(view.title).toBe("Invite a tech");
    expect(view.nameLabel).toBe("Name");
    expect(view.phoneLabel).toBe("Mobile phone");
    expect(view.shareLabel).toBe("Tech share");
    expect(view.defaultChoice).toEqual({ label: "Business default 35%", picked: true });
    expect(view.customChoice.picked).toBe(false);
  });

  it("Given Custom is picked, when the stepper is used, then the percent stays a whole number from 0 to 100", () => {
    const custom = pickCustom(newInvite(), 35);

    let up = custom;
    for (let n = 0; n < 80; n++) up = stepShare(up, 1);
    let down = custom;
    for (let n = 0; n < 80; n++) down = stepShare(down, -1);
    const one = stepShare(custom, 1);

    expect(custom.pick).toEqual({ kind: "custom", percent: 35 });
    expect(one.pick).toEqual({ kind: "custom", percent: 36 });
    expect(up.pick).toEqual({ kind: "custom", percent: 100 });
    expect(down.pick).toEqual({ kind: "custom", percent: 0 });
    for (const draft of [custom, one, up, down]) {
      const percent = draft.pick.kind === "custom" ? draft.pick.percent : Number.NaN;
      expect(Number.isInteger(percent)).toBe(true);
    }
  });

  it("Given a name and a valid phone with Business default, when Share invite link is tapped, then `createInvite` is sent with no `techPercent`; with Custom 40, it is sent with `techPercent` 40", async () => {
    const plain = sendSetup();
    const custom = sendSetup();
    let forty = pickCustom(filled(), 35);
    for (let n = 0; n < 5; n++) forty = stepShare(forty, 1);

    await plain.send(filled());
    await custom.send(forty);

    expect(plain.sent).toEqual([
      {
        routeId: "createInvite",
        input: { body: { businessId: BUSINESS, name: "Tia Lopez", phone: "+15551234567" } },
      },
    ]);
    expect(custom.sent).toEqual([
      {
        routeId: "createInvite",
        input: {
          body: { businessId: BUSINESS, name: "Tia Lopez", phone: "+15551234567", techPercent: 40 },
        },
      },
    ]);
  });

  it("Given the invite is made, when the share sheet opens, then the message holds the business name and the https join link of the answer, and no phone, percent or tech name", async () => {
    const { send, shared } = sendSetup();

    const outcome = await send(pickCustom(filled(), 40));

    expect(outcome.kind).toBe("shared");
    expect(shared).toHaveLength(1);
    const [content] = shared;
    expect(content?.message).toContain("Key Pro");
    expect(content?.message).toContain(LINK);
    expect(JSON.stringify(content)).not.toMatch(/555|123-4567|40|35|%|Tia|Lopez/);
  });

  it("Given an empty name or a phone `toE164` refuses, when Share invite link is tapped, then nothing is sent and the field shows its error", async () => {
    const { send, sent, shared } = sendSetup();

    const noName = await send(filled({ name: "   " }));
    const badPhone = await send(filled({ phone: "12" }));

    expect(sent).toEqual([]);
    expect(shared).toEqual([]);
    expect(noName.kind).toBe("invalid");
    expect(noName.kind === "invalid" && noName.errors.name).toBeTruthy();
    expect(noName.kind === "invalid" && noName.errors.phone).toBeFalsy();
    expect(badPhone.kind).toBe("invalid");
    expect(badPhone.kind === "invalid" && badPhone.errors.phone).toBeTruthy();
    expect(badPhone.kind === "invalid" && badPhone.errors.name).toBeFalsy();
  });

  it("Given the API answers 409 `already_member`, when the screen shows it, then the phone field says the person is already on the team and no share sheet opens", async () => {
    const { send, shared } = sendSetup(failure("already_member", 409));

    const outcome = await send(filled());

    expect(shared).toEqual([]);
    expect(outcome.kind).toBe("invalid");
    const phoneError = outcome.kind === "invalid" ? outcome.errors.phone : undefined;
    expect(phoneError).toMatch(/already on (your|the) team/i);
  });
});
