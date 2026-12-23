// Spec: agent-os/specs/2026-12-15-2150-web-team-settings (List, Invite, Permissions): the three
// team calls carry the shown business and the invite's fields. No network: getApi is a fake.
// Assumed shape of `api.ts`: readMembers(businessId), readInvites(businessId), each through `valueOrThrow` (sendInvite moved to features/ui/invite.test.ts, B290).
import {
  disableMember,
  enableMember,
  eraseMember,
  getBusinessSplit,
  listInvites,
  listMembers,
  listPastMembers,
  searchJobs,
  setMemberPercent,
} from "@jovi/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => [] as { route: unknown; input: unknown }[]);
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: unknown, input: unknown) => {
      calls.push({ route, input });
      return { ok: true, value: { members: [], invites: [] } };
    },
  }),
}));

const A = "0193b6a0-7c00-7000-8000-00000000000a";

beforeEach(() => {
  calls.length = 0;
});

describe("team api", () => {
  it("Given an owner of a business with `team.manage`, when the Team page opens, then members and invites of that business are each asked once", async () => {
    const { readInvites, readMembers } = await import("./api");

    await readMembers(A);
    await readInvites(A);

    expect(calls).toEqual([
      { route: listMembers, input: { query: { businessId: A } } },
      { route: listInvites, input: { query: { businessId: A } } },
    ]);
  });
});

// Spec: agent-os/specs/2026-12-18-1645-web-member-actions (Save share, Turn off, Turned off).
// Assumed shape: setPercent(businessId, userId, techPercent | null), turnOff(businessId, userId),
// turnOn(businessId, userId), readOpenJobs(businessId, userId).
describe("member actions api", () => {
  const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";

  it("Given the owner sets 41% and presses Save, then `POST /v1/members/percent` is sent once with the business id, the tech's id and `techPercent` 41", async () => {
    const { setPercent } = await import("./api");

    await setPercent(A, DANI, 41);
    await setPercent(A, DANI, null);

    expect(calls).toEqual([
      {
        route: setMemberPercent,
        input: { body: { businessId: A, userId: DANI, techPercent: 41 } },
      },
      {
        route: setMemberPercent,
        input: { body: { businessId: A, userId: DANI, techPercent: null } },
      },
    ]);
  });

  it('Given the owner presses "Turn off", then `POST /v1/members/disable` is sent once with the business id and Dani\'s id', async () => {
    const { turnOff } = await import("./api");

    await turnOff(A, DANI);

    expect(calls).toEqual([
      { route: disableMember, input: { body: { businessId: A, userId: DANI } } },
    ]);
  });

  it('Given the owner presses "Turn Dani back on", then `POST /v1/members/enable` is sent once with the business id and Dani\'s id', async () => {
    const { turnOn } = await import("./api");

    await turnOn(A, DANI);

    expect(calls).toEqual([
      { route: enableMember, input: { body: { businessId: A, userId: DANI } } },
    ]);
  });

  it("Given Dani holds 2 open jobs, when the confirm opens, then `POST /v1/jobs/search` asks the business's accepted, on the way and arrived jobs of Dani", async () => {
    const { readOpenJobs } = await import("./api");

    await readOpenJobs(A, DANI);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.route).toBe(searchJobs);
    expect(calls[0]?.input).toEqual({
      body: {
        businessId: A,
        techIds: [DANI],
        statuses: ["accepted", "on_the_way", "arrived"],
        limit: 25,
      },
    });
  });
});

// Spec: agent-os/specs/2026-12-18-2010-default-share-read (Web member drawer).
describe("business split api", () => {
  it("Given the owner of A opens the Team page, when the split is read, then `GET /v1/businesses/{A}/split` is sent with A's id", async () => {
    // Moved down: the invite form of setup reads it too (B479).
    const { readSplit } = await import("../ui");

    await readSplit(A);

    expect(calls).toEqual([{ route: getBusinessSplit, input: { params: { businessId: A } } }]);
  });
});

// Spec: agent-os/specs/2026-12-19-0200-cheap-reads (B179). Assumed shape of `api.ts`:
// membersQuery(businessId) returns query options with no `staleTime` hold (memberships are never held).
describe("team members read", () => {
  it("Given the web team page, when it opens again, then members are read again (memberships are never held)", async () => {
    const { membersQuery } = await import("./api");
    const { QueryClient } = await import("@tanstack/react-query");
    const client = new QueryClient();
    await client.fetchQuery(membersQuery(A));

    await client.fetchQuery(membersQuery(A));

    expect(membersQuery(A).staleTime ?? 0).toBe(0);
    expect(calls.filter((call) => call.route === listMembers)).toHaveLength(2);
  });
});

// Spec: agent-os/specs/2026-12-20-1946-web-erase-removed-tech (Confirm). Assumed shape of
// `api.ts`: eraseData(businessId, userId) on `eraseMember`, no Idempotency-Key.
describe("erase api", () => {
  const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";

  it("Given the confirm, when the owner presses Erase for good, then one POST /v1/members/erase is sent with Key Pro's id and Dani's user id", async () => {
    const { eraseData } = await import("./api");

    await eraseData(A, DANI);

    expect(calls).toEqual([
      { route: eraseMember, input: { body: { businessId: A, userId: DANI } } },
    ]);
  });
});

// Spec: agent-os/specs/2026-12-21-0026-web-past-members-erase (B305, Past members section).
// Assumed shape of `api.ts`: pastMembersQuery(businessId) returns query options on
// `listPastMembers` under `teamKey(businessId)`, read on every open (`gcTime: 0`, no hold).
describe("past members api", () => {
  it("Given the owner's actions for Key Pro hold team.erase and Jordan left, when the Team page shows, then GET /v1/past-members is asked with Key Pro's id under the team key, read on every open", async () => {
    const { pastMembersQuery, teamKey } = await import("./api");
    const query = pastMembersQuery(A);

    await query.queryFn();

    expect(query.queryKey.slice(0, 2)).toEqual([...teamKey(A)]);
    expect(query.staleTime ?? 0).toBe(0);
    expect(query.gcTime).toBe(0);
    expect(calls).toEqual([{ route: listPastMembers, input: { query: { businessId: A } } }]);
  });
});
