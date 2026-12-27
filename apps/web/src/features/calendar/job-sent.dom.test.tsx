// Spec: agent-os/specs/2026-12-27-0140-web-getting-around (After Assign): "Kevin Brooks sent to Mike"
// with Change, from the calendar's Assign and from a job's panel. The API and the signed in person are
// fakes (test/calendar-page.fake.tsx, test/jobs-page.fake.tsx).
import { act, type ComponentType } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { blockButton, openCalendar, setUpCalendar, world } from "../../../test/calendar-page.fake";
import {
  A,
  api,
  assignTo,
  auth,
  B,
  DANI,
  failed,
  freeTechs,
  later,
  MIKE,
  named,
  OWNER,
  ok,
  openFresh,
  press,
  readAgain,
  renderAgain,
  rowOf,
  sentTo,
  settle,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from "../jobs";
import { loadMessagePlace, Messages } from "../ui";
import { CalendarPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const place = () => document.querySelector('[aria-label="Messages"]');
const message = () => words(place());
const change = () => named(place() as Element, "Change");
const panel = () => document.querySelector<HTMLElement>(".w-\\[560px\\]");
const pickTech = (id: string) => press(panel()?.querySelector<HTMLElement>(`[data-tech="${id}"]`));
const inPanel = (name: string) => named(panel() as Element, name);
/** Makes its page anew on each draw, so `renderAgain` reaches it. */
const Shell = ({ Page }: { Page: ComponentType }) => (
  <Messages>
    <Page />
  </Messages>
);

// The place loads with the first message: here it is ready before the clock is a fake.
beforeAll(loadMessagePlace);

let day: ReturnType<typeof setUpCalendar>;
/** Kevin's job waits for a tech again. */
const setUpAgain = () => {
  day.kevin.row = { ...day.kevin.row, status: "new", techId: null, techName: null };
  world.jobs = Object.values(day);
  return day;
};
/** The API gives the job to the tech, and answers it from then on. */
const takes = (id: string, name: string) => () => {
  day.kevin.row = { ...day.kevin.row, status: "accepted", techId: id, techName: name };
  world.jobs = Object.values(day);
  return ok({ job: {}, techNotified: true });
};
beforeEach(() => {
  day = setUpCalendar();
  api.answers.getFreeTechs = freeTechs;
  api.answers.assignJob = takes(MIKE, "Mike Tan");
});
afterEach(tearDown);

async function assignOnCalendar() {
  await openCalendar(<Shell Page={CalendarPage} />);
  await press(blockButton(day.kevin, "Assign tech"));
  await pickTech(MIKE);
  await press(inPanel("Assign to Mike"));
}

describe("the message after an assign on the calendar", () => {
  it("Given a job was given to Mike, then it says who got it, and Change opens the list to move that job", async () => {
    await assignOnCalendar();
    const said = message();
    const closed = panel();

    await press(change());

    expect(said).toContain("Kevin Brooks sent to Mike");
    expect(closed).toBeNull();
    expect(message()).not.toContain("Kevin Brooks sent");
    expect(words(panel())).toContain("Mike Tan");
    await pickTech(DANI);
    expect(inPanel("Move to Dani")).toBeDefined();
  });

  it("Given the assign failed, then no message says it was sent", async () => {
    api.answers.assignJob = () => failed("internal");

    await assignOnCalendar();

    expect(sentTo("assignJob")).toHaveLength(1);
    expect(message()).not.toContain("sent to");
  });

  it("Given the business changes, then the message goes; an answer that comes after the change says nothing", async () => {
    await assignOnCalendar();
    const said = message();
    auth.businesses = { [B]: [...OWNER] };
    await renderAgain();
    const changed = message();

    auth.businesses = { [A]: [...OWNER] };
    day = setUpAgain();
    const answer = later();
    api.answers.assignJob = () => answer.promise;
    await assignOnCalendar();
    auth.businesses = { [B]: [...OWNER] };
    await renderAgain();
    await act(async () => answer.answer(ok({ job: {}, techNotified: true })));
    await settle();

    expect(said).toContain("Kevin Brooks sent to Mike");
    expect(changed).not.toContain("Kevin Brooks");
    expect(sentTo("assignJob")).toHaveLength(2);
    expect(message()).not.toContain("Kevin Brooks");
  });

  it("Given the calendar is refused, then the message, which names a job, goes", async () => {
    await assignOnCalendar();
    api.answers.getCalendar = () => failed("not_found");

    await readAgain();

    expect(message()).not.toContain("Kevin Brooks");
  });
});

describe("the message after an assign in a job's panel", () => {
  const openPanel = async () => {
    await openFresh(<Shell Page={JobsPage} />);
    await press(named(rowOf("Kevin Brooks"), "Assign tech to Kevin Brooks"));
  };

  it("Given a job was given to Mike, then it says so, and Change opens the list in the panel", async () => {
    await openPanel();
    await press(assignTo("Mike"));
    const said = message();
    const list = assignTo("Dani");

    await press(change());

    expect(said).toContain("Kevin Brooks sent to Mike");
    expect(list).toBeUndefined();
    expect(words(panel())).toContain("Dani");
    expect(message()).not.toContain("Kevin Brooks sent");
  });

  it("Given the job is taken back while the message shows, then the message goes", async () => {
    api.answers.takeBackJob = () => ok({ job: {}, techNotified: true });
    await openPanel();
    await press(assignTo("Mike"));
    const said = message();
    await press(inPanel("Change tech"));
    await press(inPanel("Take back, no tech yet"));
    await press([...document.querySelectorAll<HTMLElement>('[role="alertdialog"] button')].at(-1));

    expect(said).toContain("Kevin Brooks sent to Mike");
    expect(sentTo("takeBackJob")).toHaveLength(1);
    expect(message()).not.toContain("Kevin Brooks");
  });

  it("Given the panel closed before the answer, then the message has no Change", async () => {
    const answer = later();
    api.answers.assignJob = () => answer.promise;
    await openPanel();
    await press(assignTo("Mike"));
    await press(inPanel("Close"));

    await act(async () => answer.answer(takes(MIKE, "Mike Tan")()));
    await press(document.body);

    expect(message()).toContain("Kevin Brooks sent to Mike");
    expect(change()).toBeUndefined();
  });

  it("Given another job's panel opens, then the message goes with Change", async () => {
    await openPanel();
    await press(assignTo("Mike"));
    const said = message();

    await press(rowOf("Omar Haddad").querySelector("button"));

    expect(said).toContain("Kevin Brooks sent to Mike");
    expect(message()).not.toContain("Kevin Brooks");
  });
});
