// Spec: agent-os/specs/2026-12-24-0731-web-invite-rules (B554), Red: setup's ready page asks
// `@jovi/shared` which invites are expired. The mock gives that rule another answer, so a copy in the
// web would show. A file of its own: no other test sees the mock.
import { isInviteExpired } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  atReady,
  businessOf,
  hasBusiness,
  invite,
  open,
  ready,
  readyRows,
  setUp,
  tearDown,
} from "../../../test/setup-pages.fake";
// First load is slow: here, not in the first test's time (B362).
import "../../router";

vi.mock("@jovi/shared", async (importOriginal) => {
  const real = await importOriginal<typeof import("@jovi/shared")>();
  return { ...real, isInviteExpired: vi.fn(real.isInviteExpired) };
});
vi.setConfig({ testTimeout: 20_000 });

beforeEach(setUp);
afterEach(() => {
  tearDown();
  vi.mocked(isInviteExpired).mockReset();
});

describe("Ready", () => {
  it("Given the shared `isInviteExpired` answers something else, then setup's ready page follows it", async () => {
    hasBusiness(A);
    businessOf(A).invites = [invite("Luis Perez"), invite("Sam Hill", { expired: true })];
    // The other way round: Luis's is over, Sam's still works.
    vi.mocked(isInviteExpired).mockImplementation((one) => !one.expired);

    await atReady(await open(ready(A)));

    expect(readyRows().find(([row]) => row === "Invited")?.[1]).toBe("Sam Hill");
  });
});
