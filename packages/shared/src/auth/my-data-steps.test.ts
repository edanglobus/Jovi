// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (Download first). The acceptance lines
// are tested through each app (me/my-data.test.ts, settings/pages/account-page.dom.test.tsx); here
// is what only the shared steps can show.
import { describe, expect, it, vi } from "vitest";
import type { ApiClient } from "../contract/client";
import type { RouteContract } from "../contract/route";
import { createMyDataSteps } from "./my-data-steps";

const BRIGHT_HOME = "0193b6a0-7c00-7000-8000-00000000000a";
const FAST_FIX = "0193b6a0-7c00-7000-8000-00000000000b";

/** An account with too many jobs for one file; `queue` answers each queued export. */
function setUp(queue: (businessId: string) => boolean, isSamePerson = () => true) {
  const asked: { id: string; businessId: string }[] = [];
  let made = 0;
  const call = vi.fn(async (route: RouteContract, input: { body?: unknown }) => {
    if (route.id === "exportJobs") {
      return { ok: false, status: 422, error: { code: "export_too_large", message: "" } };
    }
    if (route.id !== "queueJobsExport") throw new Error("no network");
    const body = input.body as { id: string; businessId: string };
    asked.push(body);
    if (!queue(body.businessId)) throw new Error("keychain locked");
    return { ok: true, value: { export: {} } };
  });
  const steps = createMyDataSteps({
    api: { call: call as unknown as ApiClient["call"] },
    businesses: () => ({ [BRIGHT_HOME]: ["export.run"], [FAST_FIX]: ["export.run"] }),
    newId: () => {
      made += 1;
      return `id-${made}`;
    },
    save: async () => undefined,
    isSamePerson,
  });
  return { steps, asked };
}

describe("Download first, shared steps (B324)", () => {
  it("Given one queued export throws and the names can't be read, when Try again is pressed, then only that one is sent, with the same id, and the business stays unnamed", async () => {
    let works = false;
    const { steps, asked } = setUp((id) => works || id === BRIGHT_HOME);

    await steps.download();
    const failed = steps.state();
    works = true;
    await steps.tryAgain();

    expect(failed).toEqual({
      step: "queue_failed",
      leftOut: [],
      notQueued: [null],
      hasQueued: true,
    });
    expect(asked).toEqual([
      { id: "id-1", businessId: BRIGHT_HOME },
      { id: "id-2", businessId: FAST_FIX },
      { id: "id-2", businessId: FAST_FIX },
    ]);
    expect(steps.state().step).toBe("queued");
  });

  it("Given one export is queued and one failed, when Download is pressed again, then the queued one is not asked for again and the other keeps its id", async () => {
    let works = false;
    const { steps, asked } = setUp((id) => works || id === BRIGHT_HOME);

    await steps.download();
    works = true;
    await steps.download();
    const second = steps.state().step;
    await steps.download();

    expect(asked).toEqual([
      { id: "id-1", businessId: BRIGHT_HOME },
      { id: "id-2", businessId: FAST_FIX },
      { id: "id-2", businessId: FAST_FIX },
    ]);
    expect(second).toBe("queued");
    expect(steps.state()).toMatchObject({ step: "queued", hasQueued: true });
  });

  it("Given someone else logs in between two queued exports, then the second is not sent", async () => {
    let isSame = true;
    const { steps, asked } = setUp(
      () => {
        isSame = false;
        return true;
      },
      () => isSame,
    );

    await steps.download();

    expect(asked).toHaveLength(1);
    expect(steps.state().step).toBe("idle");
  });
});
