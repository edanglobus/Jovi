// Spec: agent-os/specs/2026-12-23-1645-phone-tech-job-page (B378): the rows' icons, the button's words and how the
// page is wired. Screens don't load in node, so they are read from disk; the steps and the head
// line are in job-page.test.ts, the looks in packages/ui.
import type { Job, JobWork } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { jobDetailRows } from "./job-details";
import { screenState } from "./screen-state";
import { jobButtons, nextStep } from "./work";

// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
/** The file's code without comments; a file that is not there yet is empty. */
const read = (path: string) => {
  const url = new URL(path, import.meta.url);
  if (!fs.existsSync(url)) return "";
  return fs.readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
};
const screen = () => read("screens/JobScreen.tsx");
const part = (name: "JobHead" | "JobDetails" | "JobWhere" | "JobActions") =>
  read(`components/${name}.tsx`);
/** The screen and its parts: which of them holds a piece is the builder's choice. */
const page = () =>
  [screen(), part("JobHead"), part("JobDetails"), part("JobWhere"), part("JobActions")].join("\n");

const zone = { locale: "en-US", timeZone: "America/New_York" };
const now = new Date("2026-12-23T14:00:00.000Z");
const job: Job = {
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "accepted",
  techId: "0193b6a0-7c00-7000-8000-0000000000a1",
  address: "12 Oak St, Austin, TX 78701",
  scheduledAt: "2026-12-23T15:30:00.000Z",
  urgent: false,
  quotedPriceCents: 18500,
  leadSource: null,
  notes: "Dog in the yard",
  customFields: {},
  createdAt: "2026-12-14T03:00:00.000Z",
  number: 1042,
  stuck: false,
  durationMinutes: 60,
};
const work: JobWork = {
  job,
  jobType: { name: "Lockout", icon: "lock" },
  customFieldList: [{ key: "lock", label: "Lock", value: "Deadbolt" }],
  customer: { name: "Sarah Miller", phone: "+15555550100", email: null },
};

describe("the one main button", () => {
  it('Given accepted, on the way and arrived, then the one main button reads "On my way", "I\'ve arrived" and "Close the job"', () => {
    const labels = (["accepted", "on_the_way", "arrived"] as const).map((status) => {
      const step = nextStep(status);
      return step && t(step.label);
    });

    expect(labels).toEqual(["On my way", "I've arrived", "Close the job"]);
  });

  it("Given a move saved offline, then the screen gives the saved status to the steps and the button", () => {
    expect(screen()).toMatch(/pending\?\.status \?\? (\w+\.)*status/);
    expect(page()).toMatch(/jobSteps\(status\)/);
    expect(page()).toMatch(/jobButtons\(\s*status,/);
  });

  it("Given a close saved on this phone, then there is no main button and the page says the close is saved", () => {
    const { step } = jobButtons("arrived", true, true);

    expect(step).toBeNull();
    expect(screen()).toMatch(/<DetailPage\b[\s\S]*\bfooter=/);
    expect(page()).toContain('t("techJob.closeSaved")');
  });
});

describe("what to know", () => {
  it("Given notes, custom fields and a price, then there is one row each, in that order, with an icon, its label and its value", () => {
    const rows = jobDetailRows(work, zone, now);

    expect(rows.map(({ key: _key, ...shown }) => shown)).toEqual([
      { icon: "message", label: "Note from the office", value: "Dog in the yard" },
      { icon: "briefcase", label: "Lock", value: "Deadbolt" },
      { icon: "wallet", label: "Price told on the phone", value: "$185.00" },
    ]);
  });

  it("Given a field with no value, then its row is hidden; given no rows, then there is no card", () => {
    const empty = { ...job, notes: null, quotedPriceCents: null };

    // The time is in the head line, so a job with only a time has no card.
    const rows = jobDetailRows({ ...work, job: empty, customFieldList: [] }, zone, now);

    expect(rows).toEqual([]);
    expect(part("JobDetails")).toMatch(/rows\.length === 0\) return null/);
    expect(part("JobDetails")).toMatch(/<InfoRow\b/);
  });

  it("Given a job, then Where shows its address", () => {
    const where = part("JobWhere");

    expect(where).toMatch(/<GroupCard\b/);
    expect(where).toMatch(/<InfoRow\b/);
    expect(where).toContain('icon="map"');
    expect(where).toMatch(/\baddress\b/);
    expect(screen()).toMatch(/<JobWhere\b/);
  });
});

describe("links", () => {
  it("Given Directions, Call and Text, then each opens the phone's own maps, dialer or Messages for this job", () => {
    const code = page();

    expect(code).toMatch(/directionsUrl\([\w.]*address, \w+\)/);
    expect(code).toMatch(/callUrl\([\w.]*phone\)/);
    // Nothing typed: Jovi sends no SMS (B30).
    expect(code).toMatch(/smsUrl\([\w.]*phone, ""\)/);
    expect(code).toMatch(/icon: "directions"[\s\S]*icon: "phone"[\s\S]*icon: "message"/);
    expect(code).toContain("Linking.openURL(");
  });

  it("Given the phone has no app for the link, then the page says so", () => {
    const code = page();

    expect(code).toMatch(/openURL\(\w+\)\.catch\(/);
    expect(code).toContain('t("techJob.linkFailed")');
    // The shared error line, read aloud (today's is a plain Text).
    expect(code).toMatch(/<FormNote\b[^>]*tone="error"/);
  });

  it("Given Back, then the screen before shows; with none behind, Today", () => {
    expect(screen()).toMatch(/<DetailPage\b[\s\S]*\bonBack=/);
    expect(screen()).toMatch(/\bbackLabel=\{t\("common\.back"\)\}/);
    expect(screen()).toMatch(
      /router\.canGoBack\(\)\s*\?\s*router\.back\(\)\s*:\s*router\.replace\("\/today"\)/,
    );
  });
});

describe("permissions", () => {
  it("Given no `job.close`, then an arrived job has no main button and no Customer canceled", () => {
    const buttons = jobButtons("arrived", false);

    expect(buttons).toMatchObject({ step: null, customerCanceled: false });
    expect(screen()).toContain("mayClose(");
    expect(part("JobActions")).toMatch(/customerCanceled \?/);
  });

  it("Given arrived, or a move that waits, then there is no Give job back", () => {
    const arrived = jobButtons("arrived", true);
    const waiting = jobButtons("on_the_way", true, false, true);

    expect([arrived.handBack, waiting.handBack]).toEqual([false, false]);
    expect(part("JobActions")).toMatch(/handBack \?/);
  });

  it("Given a job that is no longer the tech's (404), then no customer, address, row or button shows, even with held data", () => {
    const state = screenState({ isPending: false, hasData: true, errorCode: "not_found" });
    const gone = screen().indexOf('if (state === "gone") return');
    const drawn = ["<DetailPage", "<JobHead", "<JobDetails", "<JobWhere", "<JobActions"].map(
      (name) => screen().indexOf(name),
    );

    expect(state).toBe("gone");
    expect(gone).toBeGreaterThan(-1);
    for (const at of drawn) expect(at).toBeGreaterThan(gone);
  });
});
