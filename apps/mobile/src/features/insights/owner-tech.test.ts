// Spec: agent-os/specs/2026-12-26-0230-owner-no-split-words (B690), Phone: Insights of one tech, and
// Permissions. Assumed door of insights.ts, besides what tech-insights.test.ts has:
//   techOwnerOptions({ call, userId, businessId, techId, canOpen, isFront }): a query from
//     listMembers whose data is true when that member's roleKey is "owner", else false. canOpen
//     false: no `team.manage`, nothing is asked
//   techPage takes team: { canRead, isOwner }: canRead is `team.manage`; isOwner undefined: the
//     team is still being read or that read failed. No `team`: as before
import { QueryClient, QueryObserver, type QueryObserverOptions } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { BRIGHT, fakeCall, ME, noAnswer, ok, settle } from "./fake-own-pay";
import { DANI, daniValue, MIKE } from "./fake-owner";
import * as insights from "./insights";

const base = { userId: ME, businessId: BRIGHT, canOpen: true, isFront: true };
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-0000000000bb";
const { techOwnerOptions } = insights as unknown as {
  techOwnerOptions(ask: Record<string, unknown>): QueryObserverOptions<unknown, Error, boolean>;
};

const member = (userId: string, roleKey: "owner" | "technician") => ({
  userId,
  name: "Olive",
  phone: null,
  roleKey,
});
const members = (roleKey: "owner" | "technician") =>
  ok({ members: [member(MIKE, "technician"), member(DANI, roleKey)] });

/** What the page holds of the team after the read has had its turn. */
async function ownerRead(call: unknown, parts: Record<string, unknown> = {}) {
  const options = techOwnerOptions({ ...base, call, techId: DANI, ...parts });
  const observer = new QueryObserver(new QueryClient(), { ...options, retry: false });
  const close = observer.subscribe(() => undefined);
  await settle();
  const { data, isError } = observer.getCurrentResult();
  close();
  return { data, isError };
}

const lineOf = (team: { canRead: boolean; isOwner: boolean | undefined }) => {
  const input = {
    techId: DANI,
    read: { data: daniValue(), errorCode: null, isPending: false },
    month: null,
    canOpen: true,
    phone: null,
    team,
  };
  return insights.techPage(input).line;
};

describe("one tech who is the owner", () => {
  it('Given Olive at 35%, then the line reads "December, no split (owner)"', async () => {
    const { data } = await ownerRead(fakeCall(() => members("owner")).call);

    const line = lineOf({ canRead: true, isOwner: data });

    expect(line).toBe("December, no split (owner)");
  });

  it('Given Dani, then the line reads "December, 35% share"', async () => {
    const { data } = await ownerRead(fakeCall(() => members("technician")).call);

    const line = lineOf({ canRead: true, isOwner: data });

    expect(data).toBe(false);
    expect(line).toBe("December, 35% share");
  });

  it("Given the team is still being read, then only the month shows", () => {
    const line = lineOf({ canRead: true, isOwner: undefined });

    expect(line).toBe("December");
  });

  it("Given the team read failed, then only the month shows", async () => {
    const { data, isError } = await ownerRead(fakeCall(() => noAnswer()).call);

    const line = lineOf({ canRead: true, isOwner: data });

    expect(isError).toBe(true);
    expect(line).toBe("December");
  });
});

describe("permissions", () => {
  it("Given Insights without `team.manage`, then the team is not asked and the percent shows as today", async () => {
    const fake = fakeCall(() => members("owner"));
    const { data } = await ownerRead(fake.call, { canOpen: false });

    const line = lineOf({ canRead: false, isOwner: data });

    expect(fake.sent).toEqual([]);
    expect(line).toBe("December, 35% share");
  });

  it("Given Olive owns business A and is a tech in B, when B's screens show her, then her percent shows as any tech's", async () => {
    const fake = fakeCall(() => members("technician"));
    const { data } = await ownerRead(fake.call, { businessId: OTHER_BUSINESS });

    const line = lineOf({ canRead: true, isOwner: data });

    expect(fake.sent.map(({ query }) => query.businessId)).toEqual([OTHER_BUSINESS]);
    expect(line).toBe("December, 35% share");
  });
});
