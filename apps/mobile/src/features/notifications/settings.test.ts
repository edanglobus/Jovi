// Spec: agent-os/specs/2026-12-14-2140-notification-center (Settings, Permissions)
import type { BusinessActions, NotificationSetting } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  applyChange,
  businessChips,
  changeAction,
  firstBusiness,
  settingRows,
  settingsRequest,
  settingsState,
  visibleSettings,
} from "./settings";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";

const TECH = ["job_offer", "job_reminder", "job_changed", "week_closed"] as const;
const OWNER = [
  "job_taken",
  "job_not_taken",
  "job_closed",
  "job_stuck",
  "job_added",
  "invoice_email_failed",
  "estimate_email_failed",
  "evening_summary",
  "settle_up_day",
] as const;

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
  // B809. Spec: agent-os/specs/2026-12-26-2340-settle-up-day-reminder
  it('Given an owner, when Notification settings show, then "Settle-up day reminder" has a switch that can be turned off; a tech doesn\'t see it', () => {
    const shown = visibleSettings(all(), { [A]: ["job.view_all"] }, A);
    const row = settingRows(shown).find((r) => r.category === "settle_up_day");
    const change = changeAction(shown, A, "settle_up_day", false);

    expect(row).toMatchObject({ title: "Settle-up day reminder", on: true, disabled: false });
    expect(change?.request).toEqual({
      category: "settle_up_day",
      body: { businessId: A, enabled: false },
    });
    expect(cats(visibleSettings(all(), { [A]: ["job.accept"] }, A))).not.toContain("settle_up_day");
  });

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

// B333. Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page (Notices)
describe("estimate answers (B333)", () => {
  const EVERYONE = ["estimate_approved", "estimate_declined"] as const;
  const withEstimates = (): NotificationSetting[] => [
    ...all(),
    ...EVERYONE.map((category) => ({
      category,
      audience: "everyone" as const,
      enabled: true,
      locked: false,
    })),
  ];

  it("Given the settings of an owner and of a tech, when they are read, then both kinds are there with audience `everyone`, and each shows once on the phone", () => {
    const shownTo = (...can: BusinessActions[string]) =>
      cats(visibleSettings(withEstimates(), { [A]: can }, A));

    const shown = {
      tech: shownTo("job.accept"),
      owner: shownTo("job.view_all"),
      both: shownTo("job.accept", "job.view_all"),
    };

    expect(shown).toEqual({
      tech: [...TECH, ...EVERYONE],
      owner: [...OWNER, ...EVERYONE],
      both: [...TECH, ...OWNER, ...EVERYONE],
    });
  });

  it("Given both kinds, when their switches show, then they read Estimate approved and Estimate declined", () => {
    const rows = settingRows(withEstimates().filter((s) => s.audience === "everyone"));

    expect(rows.map((row) => row.title)).toEqual(["Estimate approved", "Estimate declined"]);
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

    for (const code of ["category_locked", "internal_error"]) {
      const outcome = changeAction(before, A, "job_reminder", false)?.answer(
        { ok: false, error: { code, message: "x" } } as never,
        shown,
      );

      expect(outcome?.settings).toEqual(before);
      expect(outcome?.message).toBe("Not saved. Try again.");
    }
    expect(shown).not.toEqual(before);
  });

  // Spec: agent-os/specs/2026-12-25-1831-time-limit-and-offline (B604)
  it("Given a notification switch with no answer, then it goes back and says we can't tell if it worked", () => {
    const outcome = changeAction(all(), A, "job_reminder", false)?.answer(
      { ok: false, error: { code: "service_unavailable", message: "x" } } as never,
      applyChange(all(), "job_reminder", false),
    );

    expect(outcome).toEqual({
      settings: all(),
      message: "We can't tell if this worked. Check your connection and try again.",
    });
  });

  it("Given two quick changes that both fail, when the answers come, then each puts back only its own switch", () => {
    const before = all();
    const reminder = changeAction(before, A, "job_reminder", false);
    let shown = applyChange(before, "job_reminder", false);
    const changed = changeAction(shown, A, "job_changed", false);
    shown = applyChange(shown, "job_changed", false);
    const failed = { ok: false, error: { code: "internal_error", message: "x" } } as never;

    shown = reminder?.answer(failed, shown).settings ?? [];
    expect(shown.find((s) => s.category === "job_reminder")?.enabled).toBe(true);
    expect(shown.find((s) => s.category === "job_changed")?.enabled).toBe(false);

    shown = changed?.answer(failed, shown).settings ?? [];
    expect(shown).toEqual(before);
  });

  it("Given a change that is saved, when the answer comes, then only that switch takes the saved value and other changes stay", () => {
    const before = all();
    const reminder = changeAction(before, A, "job_reminder", false);
    const shown = applyChange(applyChange(before, "job_reminder", false), "job_changed", false);
    const saved = { category: "job_reminder", audience: "tech", enabled: false, locked: false };

    const outcome = reminder?.answer({ ok: true, value: { setting: saved } } as never, shown);

    expect(outcome?.message).toBeNull();
    expect(outcome?.settings.find((s) => s.category === "job_reminder")).toEqual(saved);
    expect(outcome?.settings.find((s) => s.category === "job_changed")?.enabled).toBe(false);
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

  it("Given a business where the person can see no category, when settings show, then it gets no chip and is never the default pick", () => {
    const C = "0193b6a0-7c00-7000-8000-00000000000c";
    const actions: BusinessActions = { [A]: [], [B]: ["job.accept"], [C]: ["job.view_all"] };

    expect(businessChips(actions).map((c) => c.businessId)).toEqual([B, C]);
    expect(firstBusiness(actions)).toBe(B);
    expect(businessChips({ [A]: ["job.close"], [B]: ["job.accept"] })).toEqual([]);
    expect(firstBusiness({ [A]: [] })).toBeNull();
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
