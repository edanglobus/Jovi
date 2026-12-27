// Spec: agent-os/specs/2026-12-23-1720-web-rest-in-side-panel (B470): Jobs. Filters, Edit job and
// Resend in the shared side panel. The whole page with its hooks in happy-dom; the API and the signed
// in person are fakes (test/jobs-page.fake.tsx). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  button,
  checkOf,
  DANI,
  detailsOf,
  dialog,
  dimmed,
  escapeIn,
  freeTechs,
  inDialog,
  isShared,
  job,
  kevin,
  later,
  OWNER,
  ok,
  open,
  openButton,
  page,
  press,
  pressDimmed,
  rowOf,
  sentTo,
  settle,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const title = () => words(dialog()?.querySelector("h2"));
/** The one panel on screen. */
const look = () => ({ title: title(), shared: isShared(dialog()), dimmed: dimmed() !== null });
const filters = () => checkOf("Filter jobs");
const startTime = () => dialog()?.querySelector<HTMLSelectElement>('select[name="startTime"]');

async function openJob(row: ReturnType<typeof job>, parts: Parameters<typeof detailsOf>[1] = {}) {
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row], parts);
  await open(<JobsPage />);
  await press(openButton(rowOf(row.customerName ?? row.jobType.name)));
}

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: [...OWNER, "job.create"] };
  api.answers.getFreeTechs = freeTechs;
});
afterEach(tearDown);

describe("filters in the shared panel", () => {
  it("Given Jobs, when Filters is pressed, then the filters are in the shared panel and the page is dimmed", async () => {
    await open(<JobsPage />);

    await press(button("Filters"));

    expect(look()).toEqual({ title: "Filter jobs", shared: true, dimmed: true });
  });

  it("Given the filters, when the dimmed page is pressed, then they stay open; Show N jobs closes them and the focus is back on Filters", async () => {
    await open(<JobsPage />);
    button("Filters")?.focus();
    await press(button("Filters"));
    const wasDimmed = dimmed() !== null;

    await pressDimmed();
    const stays = title();
    await press(inDialog("Show 1 job"));
    await settle();

    expect(wasDimmed).toBe(true);
    expect(stays).toBe("Filter jobs");
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(button("Filters"));
  });

  it("Given a job open beside the list, when Filters is opened and Escape is pressed, then only the filters close", async () => {
    await openJob(job());
    await press(button("Filters"));
    const shared = isShared(filters() ?? null);

    await escapeIn(filters());
    await settle();

    expect(shared).toBe(true);
    expect(filters()).toBeUndefined();
    expect(title()).toBe("Omar Haddad");
  });
});

describe("forms in the job's place", () => {
  it("Given a job, when Edit is pressed, then the form is in the shared panel in the job's place, dimmed; Cancel goes back to the job and sends nothing", async () => {
    const row = job();
    await openJob(row);

    await press(inDialog("Edit job"));
    const form = look();
    const panels = document.querySelectorAll("h2[id]").length;
    await press(inDialog("Cancel"));

    expect(form).toEqual({
      title: expect.stringContaining("Edit job"),
      shared: true,
      dimmed: true,
    });
    expect(panels).toBe(1);
    expect(look()).toEqual({ title: "Omar Haddad", shared: true, dimmed: false });
    expect(sentTo("editJob")).toEqual([]);
  });

  it("Given Edit job and a busy tech, when Escape is pressed in the check, then only the check closes and what was picked stays", async () => {
    api.answers.editJob = () => ({
      ok: false,
      status: 409,
      error: { code: "tech_busy", message: "Refused", details: [] },
    });
    await openJob(job());
    await press(inDialog("Edit job"));
    const shared = isShared(dialog());
    const select = startTime();
    const five = [...(select?.options ?? [])].find((one) => words(one) === "5:00 PM");
    act(() => {
      if (select && five) select.value = five.value;
      select?.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await settle();
    await press(inDialog("Save changes"));

    await escapeIn(checkOf("busy then"));

    expect(shared).toBe(true);
    expect(sentTo("editJob")).toHaveLength(1);
    expect(checkOf("busy then")).toBeUndefined();
    expect(title()).toContain("Edit job");
    expect(startTime()?.value).toBe(five?.value);
  });

  it("Given Edit job was closed while it saved, when a busy tech is answered, then no check opens over the job", async () => {
    let answer: (result: unknown) => void = () => undefined;
    api.answers.editJob = () => new Promise((resolve) => (answer = resolve)) as never;
    await openJob(job());
    await press(inDialog("Edit job"));
    const select = startTime();
    act(() => {
      if (select) select.value = select.options[30]?.value ?? "";
      select?.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await press(inDialog("Save changes"));
    await press(inDialog("Cancel"));

    answer({ ok: false, status: 409, error: { code: "tech_busy", message: "x", details: [] } });
    await settle();

    expect(sentTo("editJob")).toHaveLength(1);
    expect(checkOf("busy then")).toBeUndefined();
    expect(title()).toBe("Omar Haddad");
  });

  it.each([
    [
      "a busy tech",
      { ok: false, status: 409, error: { code: "tech_busy", message: "x", details: [] } },
    ],
    ["a refusal", { ok: false, status: 404, error: { code: "not_found", message: "x" } }],
    ["saved", ok({ job: {}, techNotified: true })],
  ])(
    "Given Edit job was closed while it saved, when it is opened again and the old answer comes (%s), then the new form stays as it is",
    async (_case, result) => {
      const save = later();
      api.answers.editJob = () => save.promise;
      await openJob(job());
      await press(inDialog("Edit job"));
      const select = startTime();
      act(() => {
        if (select) select.value = select.options[30]?.value ?? "";
        select?.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await press(inDialog("Save changes"));
      await press(inDialog("Cancel"));
      await press(inDialog("Edit job"));
      // The old save ends, and with it the word on the button.
      const fresh = words(dialog()).replace("Saving", "Save changes");

      save.answer(result);
      await settle();

      expect(checkOf("busy then")).toBeUndefined();
      expect(title()).toContain("Edit job");
      expect(words(dialog())).toBe(fresh);
    },
  );

  it("Given a busy answer came after Edit job was closed, when Edit is pressed again, then no check shows", async () => {
    const save = later();
    api.answers.editJob = () => save.promise;
    await openJob(job());
    await press(inDialog("Edit job"));
    const select = startTime();
    act(() => {
      if (select) select.value = select.options[30]?.value ?? "";
      select?.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await press(inDialog("Save changes"));
    await press(inDialog("Cancel"));
    save.answer({
      ok: false,
      status: 409,
      error: { code: "tech_busy", message: "x", details: [] },
    });
    await settle();

    await press(inDialog("Edit job"));

    expect(title()).toContain("Edit job");
    expect(checkOf("busy then")).toBeUndefined();
  });

  it("Given an offered job, when Resend is pressed, then the list is in the shared panel in the job's place, dimmed; Cancel goes back to the job and sends nothing", async () => {
    await openJob(kevin({ status: "offered" }), {
      openOffers: [{ techId: DANI, techName: "Dani", sentAt: "2026-12-22T20:00:00.000Z" }],
    });

    await press(inDialog("Resend"));
    const list = { ...look(), words: words(dialog()) };
    await press(inDialog("Cancel"));

    expect(list).toMatchObject({ shared: true, dimmed: true });
    expect(list.words).toContain("Resend to");
    expect(look()).toEqual({ title: "Kevin Brooks", shared: true, dimmed: false });
    expect(sentTo("sendOffers")).toEqual([]);
  });
});
