// Spec: agent-os/specs/2026-12-14-2140-notification-center (Settings, Permissions)
import type { BusinessActions, NotificationSetting } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  applyChange,
  businessChips,
  changeAction,
  settingRows,
  settingsRequest,
  settingsState,
  visibleSettings,
} from "./settings";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";

const TECH = ["job_offer", "job_reminder", "job_changed", "week_closed"] as const;
const OWNER = ["job_taken", "job_not_taken", "job_closed", "job_stuck", "evening_summary"] as const;

function all(): NotificationSetting[] {
  return [
    ...TECH.map((category) => ({
      category,
      audience: "tech" as const,
      enabled: true,
      locked: category === "job_offer",
    })),
    ...OWNER.map((category) => ({
      category,
      audience: "owner" as const,
      enabled: true,
      locked: false,
    })),
  ];
}

const cats = (rows: { category: string }[]) => rows.map((r) => r.category);

describe("visibleSettings", () => {
  it("Given a tech in a business, when settings show, then only tech categories show", () => {
    const actions: BusinessActions = { [A]: ["job.accept"] };

    expect(cats(visibleSettings(all(), actions, A))).toEqual([...TECH]);
  });

  it("Given an owner who does not take jobs, when settings show, then only owner categories show", () => {
    const actions: BusinessActions = { [A]: ["job.view_all"] };

    expect(cats(visibleSettings(all(), actions, A))).toEqual([...OWNER]);
  });

  it("Given an owner who also takes jobs, when settings show, then both sets show", () => {
    const actions: BusinessActions = { [A]: ["job.view_all", "job.accept"] };

    expect(cats(visibleSettings(all(), actions, A))).toEqual([...TECH, ...OWNER]);
  });

  it("Given a tech, when settings show, then no owner category shows (the API still decides who may change what)", () => {
    const actions: BusinessActions = { [A]: ["job.accept"], [B]: ["job.view_all"] };

    const shown = cats(visibleSettings(all(), actions, A));

    for (const c of OWNER) expect(shown).not.toContain(c);
  });
});

describe("settingRows", () => {
  it('Given job_offer, when settings show, then its switch is on, can\'t be changed and says "Always on"', () => {
    const [offer] = settingRows(all().filter((s) => s.category === "job_offer"));

    expect(offer).toMatchObject({
      category: "job_offer",
      on: true,
      disabled: true,
      note: "Always on",
    });
  });

  it("Given a category that is on, when its row is made, then the switch can change and has no note", () => {
    const [row] = settingRows(all().filter((s) => s.category === "job_reminder"));

    expect(row).toMatchObject({ on: true, disabled: false, note: null });
  });
});

describe("changeAction", () => {
  it("Given a category that is on, when the person turns it off, then the change is sent for that business and the switch shows off at once", () => {
    const list = all();

    const action = changeAction(list, A, "job_reminder", false);

    expect(action?.request).toEqual({
      category: "job_reminder",
      body: { businessId: A, enabled: false },
    });
    const shown = applyChange(list, "job_reminder", false);
    expect(shown.find((s) => s.category === "job_reminder")?.enabled).toBe(false);
    expect(list.find((s) => s.category === "job_reminder")?.enabled).toBe(true);
  });

  it("Given a locked category, when a change is tried, then nothing is sent", () => {
    expect(changeAction(all(), A, "job_offer", false)).toBeNull();
  });

  it("Given a change that fails (any error, also category_locked), when the answer comes, then the switch goes back and a message says it was not saved", () => {
    const before = all();
    const shown = applyChange(before, "job_reminder", false);

    for (const code of ["category_locked", "internal_error", "service_unavailable"]) {
      const outcome = changeAction(before, A, "job_reminder", false)?.answer({
        ok: false,
        error: { code, message: "x" },
      } as never);

      expect(outcome?.settings).toEqual(before);
      expect(outcome?.message).toBe("Not saved. Try again.");
    }
    expect(shown).not.toEqual(before);
  });
});

describe("businessChips and settingsRequest", () => {
  it("Given a person in two businesses, when they pick the second business, then that business's settings load and changes go to it", () => {
    const actions: BusinessActions = { [B]: ["job.accept"], [A]: ["job.accept"] };

    const chips = businessChips(actions);

    expect(chips).toEqual([
      { businessId: A, label: "Business 1" },
      { businessId: B, label: "Business 2" },
    ]);
    expect(settingsRequest(chips[1]?.businessId ?? "")).toEqual({ query: { businessId: B } });
    expect(changeAction(all(), B, "job_reminder", false)?.request.body.businessId).toBe(B);
  });

  it("Given a person in business A and B, when settings show for A, then the request names A only, and the chips list only the person's own businesses", () => {
    const actions: BusinessActions = { [A]: ["job.accept"], [B]: ["job.accept"] };

    expect(settingsRequest(A)).toEqual({ query: { businessId: A } });
    expect(businessChips(actions).map((c) => c.businessId)).toEqual([A, B]);
    expect(businessChips({ [A]: ["job.accept"] })).toEqual([]);
  });
});

describe("settingsState", () => {
  it("Given settings are loading, failed or offline, when the screen shows, then the matching state shows with Try again for failed and offline", () => {
    const base = { hasData: false };

    expect(settingsState({ ...base, isPending: true, errorCode: null })).toEqual({
      state: "loading",
      tryAgain: false,
    });
    expect(settingsState({ ...base, isPending: false, errorCode: "internal_error" })).toEqual({
      state: "failed",
      tryAgain: true,
    });
    expect(settingsState({ ...base, isPending: false, errorCode: "service_unavailable" })).toEqual({
      state: "offline",
      tryAgain: true,
    });
  });
});
