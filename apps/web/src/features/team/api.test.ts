// Spec: agent-os/specs/2026-12-15-2150-web-team-settings (List, Invite, Permissions): the three
// team calls carry the shown business and the invite's fields. No network: getApi is a fake.
// Assumed shape of `api.ts`: readMembers(businessId), readInvites(businessId),
// sendInvite(businessId, { phone, name, techPercent? }), each through `valueOrThrow`.
import { createInvite, listInvites, listMembers } from "@jovi/shared";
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

  it('Given phone "(929) 555-0133", name "Carlos Ruiz" and share "40", when the owner sends, then `POST /v1/invites` is sent once with the business id, that phone, that name and `techPercent` 40', async () => {
    const { sendInvite } = await import("./api");

    await sendInvite(A, { phone: "+19295550133", name: "Carlos Ruiz", techPercent: 40 });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.route).toBe(createInvite);
    expect(calls[0]?.input).toEqual({
      body: { businessId: A, phone: "+19295550133", name: "Carlos Ruiz", techPercent: 40 },
    });
  });

  it("Given the share is left empty, when the owner sends, then no `techPercent` is sent", async () => {
    const { sendInvite } = await import("./api");

    await sendInvite(A, { phone: "+19295550133", name: "Carlos Ruiz" });

    const body = (calls[0]?.input as { body?: Record<string, unknown> } | undefined)?.body ?? {};
    expect(body).toEqual({ businessId: A, phone: "+19295550133", name: "Carlos Ruiz" });
    expect("techPercent" in body).toBe(false);
  });
});
