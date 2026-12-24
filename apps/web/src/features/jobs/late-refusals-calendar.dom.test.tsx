// Spec: agent-os/specs/2026-12-24-0733-web-late-refusals (B587): a cancel or a Resend refused late, for a job
// opened from Calendar. The page with its hooks; the API is a fake (test/calendar-page.fake.tsx).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { jobOf, openCalendar, openJob, setUpCalendar } from "../../../test/calendar-page.fake";
import {
  A,
  api,
  auth,
  dialog,
  freeTechs,
  later,
  settle,
  tearDown,
} from "../../../test/jobs-page.fake";
import {
  bothCalls,
  closePanel,
  detailsWithOffers,
  EDITOR,
  pageLine,
  refusalOf,
} from "../../../test/late-refusals.fake";
import { CalendarPage } from "../calendar";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

beforeEach(() => {
  setUpCalendar();
  auth.businesses = { [A]: EDITOR };
  api.answers.getFreeTechs = freeTechs;
});
afterEach(tearDown);

it.each(bothCalls)(
  "Given a job opened from Calendar, when its %s is refused after the panel closed, then that page shows the line",
  async (_name, call) => {
    const held = jobOf(call.row());
    const sent = later();
    api.answers.getJobDetail = detailsWithOffers([held.row]);
    api.answers[call.route] = () => sent.promise;
    await openCalendar(<CalendarPage />, [held]);
    await openJob(held);
    await call.send();
    await closePanel(call);

    sent.answer(refusalOf(call));
    await settle();

    expect(dialog()).toBeNull();
    expect(pageLine()).toContain(call.line(held.row));
    expect(pageLine()).toContain(call.refusal.reason);
  },
);
