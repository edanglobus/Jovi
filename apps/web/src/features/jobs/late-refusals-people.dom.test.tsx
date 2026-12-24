// Spec: agent-os/specs/2026-12-24-0733-web-late-refusals (B587): a cancel or a Resend refused late, for a job
// opened from a customer or a tech. The pages in the shell; the API is a fake (test/people-api.fake.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, detailOf, inDialog, ok, settle } from "../../../test/jobs-page.fake";
import { bothCalls, OFFER, pageLine, refusalOf } from "../../../test/late-refusals.fake";
import {
  calm,
  hold,
  numbered,
  openPage,
  openSarahJob,
  panels,
  press,
  pressJob,
  pressRow,
  setUp,
  tearDown,
  world,
} from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

beforeEach(setUp);
afterEach(tearDown);

describe.each([
  ["Customers", "/customers", "Sarah Miller", "Jobs"],
  ["Team", "/team", "Dani Reyes", "Today"],
])("a job opened from %s", (from, path, person, part) => {
  it.each(bothCalls)(
    `Given a job opened from ${from}, when its %s is refused after the panel closed, then that page shows the line`,
    async (_name, call) => {
      const row = openSarahJob({ status: "accepted" });
      world.jobs = [row];
      if (call.route === "sendOffers") {
        // The list still has it as Dani's: he gave it back since, and it was offered again.
        const offered = { ...row, status: "offered", techId: null, techName: null } as const;
        api.answers.getJobDetail = () => ok({ job: detailOf(offered, OFFER) });
      }
      await openPage(path);
      await pressRow(person);
      await pressJob(part, numbered(row.number));
      const answer = hold(call.route);
      await call.send();
      await call.leave();
      await press(inDialog("Close"));

      answer(refusalOf(call));
      await settle();
      await calm();

      expect(panels()).toEqual([]);
      expect(pageLine()).toContain(call.line(row));
      expect(pageLine()).toContain(call.refusal.reason);
    },
  );
});
