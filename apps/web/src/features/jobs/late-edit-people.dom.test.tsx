// Spec: agent-os/specs/2026-12-24-0140-web-panel-checks (B550): an edit refused late, for a job opened from
// a customer or a tech. The pages in the shell; the API is a fake (test/people-api.fake.ts). The
// calendar's is in calendar/calendar-panel.dom.test.tsx.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { host, inDialog, settle, words } from "../../../test/jobs-page.fake";
import { couldntChange, refused, saveNewTime } from "../../../test/late-edit.fake";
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

it.each([
  ["Customers", "/customers", "Sarah Miller", "Jobs"],
  ["Team", "/team", "Dani Reyes", "Today"],
])(
  "Given a job opened from %s, when its edit is refused after the panel closed, then that page shows the line",
  async (_page, path, person, part) => {
    const row = openSarahJob();
    world.jobs = [row];
    await openPage(path);
    await pressRow(person);
    await pressJob(part, numbered(row.number));
    const answer = hold("editJob");
    await saveNewTime();
    await press(inDialog("Close"));

    answer(refused(409, "tech_busy"));
    await settle();
    await calm();

    expect(panels()).toEqual([]);
    expect(words(host)).toContain(couldntChange(row));
    expect(words(host)).toContain("The tech has another job then.");
  },
);
