// Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481, B482): the one word and dot of a job's
// status, and the note of a job that needs the owner because of its time.
import { describe, expect, it } from "vitest";
import { type JobStatus, lateNote, statusDot, statusTexts, statusWord } from "./index";

const STATUSES: JobStatus[] = [
  "new",
  "offered",
  "accepted",
  "on_the_way",
  "arrived",
  "done",
  "canceled",
];

describe("one word per job status", () => {
  it("Given each of the seven statuses, when `statusWord` and `statusTexts` are read, then the word is Needs a tech (new, offered), Accepted, On the way, Arrived, Done or Canceled", () => {
    const words = STATUSES.map((status) => statusTexts[`status.${statusWord(status)}`]);

    expect(words).toEqual([
      "Needs a tech",
      "Needs a tech",
      "Accepted",
      "On the way",
      "Arrived",
      "Done",
      "Canceled",
    ]);
    expect(statusTexts["status.on_the_way_for"]).toBe("On the way for {time}");
  });

  it("Given each status, when `statusDot` is read, then the tone is warning, neutral, info, info, success or error, and only On the way is hollow", () => {
    const dots = STATUSES.map((status) => statusDot(status));

    expect(dots.map((dot) => dot.tone)).toEqual([
      "warning",
      "warning",
      "neutral",
      "info",
      "info",
      "success",
      "error",
    ]);
    expect(STATUSES.filter((_, i) => dots[i]?.hollow)).toEqual(["on_the_way"]);
  });
});

describe("not late before the start", () => {
  // The tech left at 9:14 for a job at 15:00; at 14:00 that is 4 h 46 min.
  const left = "2026-12-22T09:14:00.000Z";
  const start = "2026-12-22T15:00:00.000Z";
  const onTheWay = { status: "on_the_way", start, lateSince: left } as const;

  it("Given a job on the way for 4 h 46 min whose start is later, when `lateNote` is read, then it says on the way since the tech left", () => {
    const note = lateNote(onTheWay, new Date("2026-12-22T14:00:00.000Z"));

    expect(note).toEqual({ kind: "on_the_way", since: left });
  });

  it("Given the same job once its start has passed, when `lateNote` is read with the old or a new `lateSince`, then it says late, counted from the start", () => {
    const now = new Date("2026-12-22T15:01:00.000Z");

    const notes = [
      lateNote(onTheWay, now),
      lateNote({ ...onTheWay, lateSince: start }, now),
      lateNote(onTheWay, new Date(start)),
    ];

    const late = { kind: "late", since: start };
    expect(notes).toEqual([late, late, late]);
  });

  it("Given `lateSince` after the start, when `lateNote` is read, then it counts from `lateSince`, the later of the two", () => {
    const later = "2026-12-22T15:20:00.000Z";

    const note = lateNote({ ...onTheWay, lateSince: later }, new Date("2026-12-22T16:30:00.000Z"));

    expect(note).toEqual({ kind: "late", since: later });
  });

  it("Given an accepted job 15 minutes past its start, when `lateNote` is read, then it says late from the start; given `lateSince` null, then nothing", () => {
    const now = new Date("2026-12-22T15:15:00.000Z");
    const accepted = { status: "accepted", start, lateSince: start } as const;

    const late = lateNote(accepted, now);
    const calm = lateNote({ ...accepted, lateSince: null }, now);

    expect(late).toEqual({ kind: "late", since: start });
    expect(calm).toBeNull();
  });
});
