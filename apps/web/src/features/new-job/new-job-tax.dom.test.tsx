// Tax on New job (B719). Spec: agent-os/specs/2026-12-26-0900-tax-on-top
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  asked,
  bodyOf,
  button,
  errorOf,
  failed,
  fillJob,
  keepDraft,
  OWNER,
  ok,
  open,
  openMore,
  openNewJob,
  pressButton,
  pressMain,
  setUp,
  shownIn,
  tearDown,
  type,
} from "../../../test/new-job.fake";
import { loadNewJob } from "./index";

vi.mock("../../api", async () => (await import("../../../test/new-job-api.fake")).apiModule);
vi.mock("../auth", async () => (await import("../../../test/new-job-api.fake")).authModule);

beforeAll(loadNewJob);
beforeEach(() => {
  setUp();
  api.answers.getBusinessTaxRate = () => ok({ taxBasisPoints: 825 });
});
afterEach(tearDown);

const openAsOwner = () => open({ [A]: [...OWNER, "business.manage"] });
const made = () => bodyOf("createJob")?.taxBasisPoints;

describe("Tax on New job", () => {
  it("Given a saved rate, when the part opens, then Tax starts with it, the part doesn't count as filled in, and the job is made with it", async () => {
    await openAsOwner();
    expect(button("Add price, notes or source")).toBeDefined();
    await fillJob();
    await openMore();
    expect(shownIn("tax")).toBe("8.25%");

    await pressMain();

    expect(made()).toBe(825);
  });

  it("Given another rate, or an emptied field, then that rate, or 0 (no tax), is sent", async () => {
    for (const [typed, sent] of [
      ["5", 500],
      ["", 0],
    ] as const) {
      tearDown();
      setUp();
      api.answers.getBusinessTaxRate = () => ok({ taxBasisPoints: 825 });
      await openAsOwner();
      await fillJob();
      await openMore();
      await type("tax", typed);

      await pressMain();

      expect(made(), typed).toBe(sent);
    }
  });

  it("Given no saved rate, one that can't be read, or a person who may not read it, then no rate is sent", async () => {
    api.answers.getBusinessTaxRate = () => failed("internal_error");
    await openAsOwner();
    await fillJob();
    await pressMain();
    const unread = bodyOf("createJob");
    tearDown();
    setUp();
    await open({ [A]: OWNER });
    await fillJob();
    await pressMain();

    expect(unread).not.toHaveProperty("taxBasisPoints");
    expect(bodyOf("createJob")).not.toHaveProperty("taxBasisPoints");
    expect(asked("getBusinessTaxRate")).toEqual([]);
  });

  it('Given "101", then nothing is sent, the part opens and the field says what to type', async () => {
    await openAsOwner();
    await fillJob();
    await openMore();
    await type("tax", "101");
    await pressButton("Hide");

    await pressMain();

    expect(asked("createJob")).toEqual([]);
    expect(errorOf("taxBasisPoints")).toBe("Use 0 to 100, like 8.25");
  });

  it("Given a kept draft from before this, or one with a typed rate, then it opens with the saved rate, or the typed one", async () => {
    keepDraft();
    await openAsOwner();
    await openMore();
    const old = shownIn("tax");
    await type("tax", "6");
    await pressButton("Cancel");

    await openNewJob();

    expect(old).toBe("8.25%");
    expect(shownIn("tax")).toBe("6");
  });
});
