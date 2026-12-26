import { type Business, type Invite, LEGAL_PAGES } from "@jovi/shared";
import { afterEach, describe, expect, it } from "vitest";
import type { Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createInvite, joinInvite, resendInvite } from "./invites";
import type {
  CreateInviteOutcome,
  InvitesRepo,
  JoinInviteOutcome,
  NewInviteRow,
  ResendInviteOutcome,
} from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const TIA = "0193b6a0-7c00-7000-8000-0000000000c1";
const TOKEN = "t".repeat(43);
const hashInviteToken = (token: string) => `hash of ${token}`;
const row: NewInviteRow = {
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  phone: "+15551234567",
  name: "Tia",
};
const invite: Invite = {
  id: "0193b6a0-7c00-7000-8000-0000000000f1",
  businessId: row.businessId,
  phone: "+15551234567",
  email: null,
  channel: null,
  name: "Tia",
  techPercent: 35,
  expiresAt: "2026-12-20T20:00:00.000Z",
};
const business: Business = {
  id: row.businessId,
  name: "Key Pro",
  timeZone: "America/New_York",
  defaultTechPercent: 35,
};

type Sent = { to: string; subject: string; text: string; html?: string; senderName?: string };
const LINK = `https://app.example.com/join#t=${TOKEN}`;
const emailRow: NewInviteRow = {
  businessId: row.businessId,
  name: "Tia Lopez",
  channel: "email",
  email: "tia@example.com",
};
const emailInvite: Invite = {
  ...invite,
  phone: null,
  email: "tia@example.com",
  channel: "email",
  name: "Tia Lopez",
};
const keyPro = { businessName: "Key Pro" };

function setup(
  created: CreateInviteOutcome,
  joined: JoinInviteOutcome = { outcome: "not_found" },
  resent: ResendInviteOutcome = { outcome: "not_found" },
  send: () => Promise<unknown> = async () => undefined,
  webAddress: string | null = "https://app.example.com",
) {
  const calls: unknown[][] = [];
  const sent: Sent[] = [];
  const lines: unknown[] = [];
  const line = (...parts: unknown[]) => void lines.push(parts);
  const logger = { info: line, warn: line, error: line, debug: line } as unknown as Logger;
  const errorReporter = createFakeErrorReporter();
  const invites: InvitesRepo = {
    create: async (...args) => {
      calls.push(args);
      return created;
    },
    join: async (...args) => {
      calls.push(args);
      return joined;
    },
    preview: async () => null,
    listPending: async () => [],
    resend: async (...args) => {
      calls.push(args);
      return resent;
    },
    cancel: async () => ({ outcome: "not_found" }),
  };
  const deps = {
    invites,
    newToken: () => TOKEN,
    hashToken: hashInviteToken,
    webAddress,
    email: {
      send: async (message: Sent) => {
        sent.push(message);
        await send();
      },
    },
    logger,
    errorReporter,
  };
  return {
    create: createInvite(deps),
    join: joinInvite(deps),
    resend: resendInvite(deps),
    calls,
    sent,
    lines,
    errorReporter,
  };
}

describe("createInvite", () => {
  it("given an owner, when they invite a phone, then only the token hash goes to the database and the token comes back", async () => {
    const { create, calls } = setup({ outcome: "created", invite, ...keyPro });
    const result = await create(OLIVE, row);
    expect(result).toEqual({ ok: true, value: { invite, token: TOKEN, link: LINK } });
    expect(calls).toEqual([[OLIVE, row, hashInviteToken(TOKEN)]]);
  });

  it("Given no public web address (local), when an invite is made, then its link opens the app", async () => {
    const saved = { outcome: "created", invite, ...keyPro } as const;
    const { create } = setup(saved, undefined, undefined, undefined, null);

    const result = await create(OLIVE, row);

    expect(result).toMatchObject({ ok: true, value: { link: `jovi://join#t=${TOKEN}` } });
  });

  it("given a phone that is already an active member, when it is invited, then the error is already_member", async () => {
    const { create } = setup({ outcome: "already_member" });
    expect(await create(OLIVE, row)).toEqual({ ok: false, error: "already_member" });
  });
});

describe("joinInvite", () => {
  it("given the invited person, when they join with the token, then the database gets its hash and the business comes back", async () => {
    const { join, calls } = setup({ outcome: "already_member" }, { outcome: "joined", business });
    expect(await join(TIA, TOKEN)).toEqual({ ok: true, value: { business } });
    expect(calls).toEqual([[TIA, hashInviteToken(TOKEN), null]]);
  });

  it("given an expired invite or one for someone else, when they join, then the errors are invite_expired and invite_not_found", async () => {
    expect(
      await setup({ outcome: "already_member" }, { outcome: "expired" }).join(TIA, TOKEN),
    ).toEqual({ ok: false, error: "invite_expired" });
    expect(await setup({ outcome: "already_member" }).join(TIA, TOKEN)).toEqual({
      ok: false,
      error: "invite_not_found",
    });
  });
});

// B477. Spec: agent-os/specs/2026-12-22-2345-invite-channels (API)
describe("invite by email", () => {
  it("Given channel `email`, when the invite is made, then one email goes to that address in the business's name with a Join button to the https link, and `emailSent` is true", async () => {
    const { create, sent } = setup({ outcome: "created", invite: emailInvite, ...keyPro });

    const result = await create(OLIVE, emailRow);

    expect(result).toEqual({
      ok: true,
      value: { invite: emailInvite, token: TOKEN, link: LINK, emailSent: true },
    });
    expect(sent).toHaveLength(1);
    const [message] = sent;
    expect(message).toMatchObject({
      to: "tia@example.com",
      senderName: "Key Pro",
      subject: "Join Key Pro on Servlex",
    });
    expect(message?.text).toContain("Tia, the team is waiting.");
    expect(message?.text).toContain(LINK);
    expect(message?.html).toContain(`href="${LINK}"`);
    expect(message?.html).toContain("Join the team");
  });

  // B546
  it("Given an email invite, then the mascot waves on top from our own address, with no alt; the text has everything without him", async () => {
    const { create, sent } = setup({ outcome: "created", invite: emailInvite, ...keyPro });

    await create(OLIVE, emailRow);

    const pictures = sent[0]?.html?.match(/<img[^>]*>/g) ?? [];
    expect(pictures).toHaveLength(1);
    expect(pictures[0]).toContain('src="https://app.example.com/mascot/invite.jpg"');
    expect(pictures[0]).toContain('alt=""');
    for (const words of ["Tia, the team is waiting.", "Key Pro", LINK]) {
      expect(sent[0]?.text).toContain(words);
    }
  });

  it("Given a business and an invited name with HTML in them, when the email is made, then they show as text", async () => {
    const nasty = { ...emailInvite, name: '<img/src="x">' };
    const { create, sent } = setup({
      outcome: "created",
      invite: nasty,
      businessName: "<b>Key & Pro",
    });

    await create(OLIVE, emailRow);

    expect(sent[0]?.html).not.toMatch(/<img\/src|<b>Key/);
    expect(sent[0]?.html).toContain("&lt;b&gt;Key &amp; Pro");
  });

  it("Given names that look like a link, when the email is made, then no mail app can turn them into one", async () => {
    const { create, sent } = setup({
      outcome: "created",
      invite: { ...emailInvite, name: "https://evil.example/pay now" },
      businessName: "Verify at www.evil.example/x",
    });

    await create(OLIVE, emailRow);

    const words = [sent[0]?.subject, sent[0]?.text, sent[0]?.html, sent[0]?.senderName].join(" ");
    expect(words).not.toMatch(/evil\.example|www\.|https:\/\/evil/);
    expect(sent[0]?.subject).toBe("Join Verify at www evil example x on Servlex");
  });

  it("Given an invite with a percent, when the email is made, then it holds no percent and no inviter", async () => {
    const { create, sent } = setup({
      outcome: "created",
      invite: { ...emailInvite, techPercent: 37 },
      ...keyPro,
    });

    await create(OLIVE, { ...emailRow, techPercent: 37 });

    expect(`${sent[0]?.subject} ${sent[0]?.text}`).not.toMatch(/37|%|percent/i);
    expect(`${sent[0]?.text} ${sent[0]?.html}`).not.toContain(OLIVE);
  });

  it("Given the email provider fails, when an email invite is made, then the invite stays, `emailSent` is false and no log or report holds the address, a name or the token", async () => {
    const { create, lines, errorReporter } = setup(
      { outcome: "created", invite: emailInvite, ...keyPro },
      undefined,
      undefined,
      async () => {
        throw new Error("refused tia@example.com");
      },
    );

    const result = await create(OLIVE, emailRow);

    expect(result).toMatchObject({ ok: true, value: { invite: emailInvite, emailSent: false } });
    expect(lines).toHaveLength(1);
    expect(errorReporter.captured).toHaveLength(1);
    const said =
      JSON.stringify(lines) +
      errorReporter.captured.map((c) => `${String(c.error)} ${JSON.stringify(c)}`).join();
    expect(said).not.toMatch(/tia|example\.com|ttttt|Key Pro/i);
  });

  it("Given channel `text` or `whatsapp`, when the invite is made, then no email goes out and the answer has the link and no `emailSent`", async () => {
    for (const channel of ["text", "whatsapp"] as const) {
      const made = { ...invite, channel };
      const { create, sent } = setup({ outcome: "created", invite: made, ...keyPro });

      const result = await create(OLIVE, { ...row, channel });

      expect(result).toEqual({ ok: true, value: { invite: made, token: TOKEN, link: LINK } });
      expect(sent).toEqual([]);
    }
  });

  it("Given a person already on the team, when they are invited by email, then no email goes out", async () => {
    const { create, sent } = setup({ outcome: "already_member" });

    expect(await create(OLIVE, emailRow)).toEqual({ ok: false, error: "already_member" });
    expect(sent).toEqual([]);
  });

  it("Given a resend by email, when it is asked, then the new invite is saved with the new address and its link is emailed", async () => {
    const { resend, sent, calls } = setup({ outcome: "already_member" }, undefined, {
      outcome: "resent",
      invite: emailInvite,
      ...keyPro,
    });
    const contact = { channel: "email", email: "tia@example.com" } as const;

    const result = await resend(OLIVE, row.businessId, invite.id, contact);

    expect(result).toMatchObject({ ok: true, value: { link: LINK, emailSent: true } });
    expect(calls).toEqual([[OLIVE, row.businessId, invite.id, contact, hashInviteToken(TOKEN)]]);
    expect(sent.map((m) => m.to)).toEqual(["tia@example.com"]);
  });

  it("Given a resend with no channel (an installed app), when it is asked for an email invite, then it only answers a new link and no email goes out", async () => {
    const { resend, sent } = setup({ outcome: "already_member" }, undefined, {
      outcome: "resent",
      invite: emailInvite,
      ...keyPro,
    });

    const result = await resend(OLIVE, row.businessId, invite.id, {});

    expect(result).toEqual({ ok: true, value: { invite: emailInvite, token: TOKEN, link: LINK } });
    expect(sent).toEqual([]);
  });
});

// B325. Spec: agent-os/specs/2026-12-23-0041-terms-privacy-pages (Emails). The one switch is the
// object `LEGAL_PAGES`, read when the email is made.
describe("invite email: Terms and Privacy", () => {
  const TERMS = "https://app.example.com/terms";
  const PRIVACY = "https://app.example.com/privacy";
  const legal = LEGAL_PAGES as { areLive: boolean };
  const wasLive = legal.areLive;
  const saved = { outcome: "created", invite: emailInvite, ...keyPro } as const;
  const emailFrom = async (webAddress: string | null) => {
    const { create, sent } = setup(saved, undefined, undefined, undefined, webAddress);
    const result = await create(OLIVE, emailRow);
    expect(result).toMatchObject({ ok: true, value: { emailSent: true } });
    return { text: String(sent[0]?.text), html: String(sent[0]?.html) };
  };

  afterEach(() => {
    legal.areLive = wasLive;
  });

  it("Given an invite email, then its text and html end with links to Terms and Privacy", async () => {
    const { text, html } = await emailFrom("https://app.example.com");

    const textEnd = text.slice(text.indexOf("Sent by Servlex for Key Pro"));
    const lastLinks = [...html.matchAll(/<a [^>]*href="([^"]*)"/g)].slice(-2).map((m) => m[1]);
    expect(textEnd).toContain(TERMS);
    expect(textEnd).toContain(PRIVACY);
    expect(text).toMatch(/\/(terms|privacy)\s*$/);
    expect(lastLinks.sort()).toEqual([PRIVACY, TERMS]);
    expect(html.lastIndexOf("Sent by Servlex for Key Pro")).toBeLessThan(html.indexOf(PRIVACY));
  });

  it("Given no public address or the pages are not live, then the invite email is sent with no Terms or Privacy link", async () => {
    const live = await emailFrom("https://app.example.com");
    const noAddress = await emailFrom(null);
    legal.areLive = false;
    const notLive = await emailFrom("https://app.example.com");

    // The guard means something only when the links are there otherwise.
    expect(live.text).toContain(PRIVACY);
    for (const { text, html } of [noAddress, notLive]) {
      expect(`${text} ${html}`).not.toMatch(/terms|privacy/i);
    }
  });
});

// B722. Spec: agent-os/specs/2026-12-26-1300-customer-reply-address
describe("The invite email has no reply address (B722)", () => {
  it("Given an invite, when its email is sent, then it has no `replyTo`", async () => {
    const { create, sent } = setup({ outcome: "created", invite: emailInvite, ...keyPro });

    await create(OLIVE, emailRow);

    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toHaveProperty("replyTo");
  });
});
