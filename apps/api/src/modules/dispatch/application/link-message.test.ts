// B653: the text the owner sends from their own phone. The API writes it, so phone and web say the same.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b653.md, "The link and the message"; b663.md, "Contract")
import { describe, expect, it } from "vitest";
import { linkMessage } from "./link-message";

const url = "https://api.example.com/j/abc";
// Friday, Dec 25 2026, 10:00 in Chicago.
const now = new Date("2026-12-25T16:00:00Z");
const facts = {
  jobType: "Car key",
  city: "Austin" as string | null,
  postalCode: "78702" as string | null,
  startsAt: new Date("2026-12-25T21:00:00Z") as Date | null,
  timeZone: "America/Chicago",
  url,
  taken: false,
};

describe("the message of a link", () => {
  it("Given the message, when it is read, then it has job type, city and ZIP, time and link", () => {
    expect(linkMessage(facts, now)).toBe(
      `Hi, I have a job for you: car key, Austin 78702, today at 3:00 PM.\n\nSee it and accept here:\n${url}`,
    );
  });

  it("Given a taken job, when its new link's message is read, then it says to open it", () => {
    expect(linkMessage({ ...facts, taken: true }, now)).toBe(
      `Hi, here is your new link for the job: car key, Austin 78702, today at 3:00 PM.\n\nOpen it here:\n${url}`,
    );
  });

  it("Given an open link, when its message is read, then it names no person and asks who wants the job", () => {
    expect(linkMessage({ ...facts, isOpen: true }, now)).toBe(
      `Hi, I have an open job: car key, Austin 78702, today at 3:00 PM.\n\nWant it? Ask here:\n${url}`,
    );
  });

  it.each([
    ["2026-12-26T21:00:00Z", "tomorrow at 3:00 PM"],
    ["2026-12-28T21:00:00Z", "on Mon, Dec 28 at 3:00 PM"],
    [null, "now"],
  ])("Given a job at %s, when the message is read, then the time says %s", (at, words) => {
    const message = linkMessage({ ...facts, startsAt: at === null ? null : new Date(at) }, now);

    expect(message.split("\n")[0]).toContain(`, ${words}.`);
  });

  it("Given an address typed by hand, when the message is read, then it has no place", () => {
    const message = linkMessage({ ...facts, city: null, postalCode: null }, now);

    expect(message.split("\n")[0]).toBe("Hi, I have a job for you: car key, today at 3:00 PM.");
  });

  it("Given a job type that starts with two capitals, when the message is read, then it keeps them", () => {
    expect(linkMessage({ ...facts, jobType: "BMW key" }, now)).toContain("job for you: BMW key,");
  });
});
