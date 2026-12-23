// Spec: agent-os/specs/2026-12-23-1646-phone-jobs-v4 (B505): an iPhone can't open a sheet while another
// closes. Moved here from `board`, now also for filters to Saved sets.
import { describe, expect, it } from "vitest";
import { sheetHandoff } from "./sheet-handoff";

describe("from the filter sheet to Saved sets", () => {
  it("Given an iPhone, when Saved sets is pressed in the filter sheet, then it opens only after that sheet is gone, once", () => {
    const opened: string[] = [];
    const handoff = sheetHandoff<string>("ios");

    handoff.hand("sets", (sheet) => opened.push(sheet));
    expect(opened).toEqual([]);
    handoff.dismissed((sheet) => opened.push(sheet));
    handoff.dismissed((sheet) => opened.push(sheet));

    expect(opened).toEqual(["sets"]);
  });

  it("Given Android, when Saved sets is pressed in the filter sheet, then it opens right away", () => {
    const opened: string[] = [];
    const handoff = sheetHandoff<string>("android");

    handoff.hand("sets", (sheet) => opened.push(sheet));

    expect(opened).toEqual(["sets"]);
  });
});

// Moved from board/cancel.test.ts, spec: agent-os/specs/2026-12-15-1805-cancel-taken-job-app (B220).
describe("from Job actions to the cancel reason", () => {
  it("Given iOS, when Cancel job is tapped, then the reason sheet opens only after Job actions has gone (onDismiss)", () => {
    const opened: string[] = [];
    const handoff = sheetHandoff<string>("ios");

    handoff.hand("job-1", (job) => opened.push(job));
    expect(opened).toEqual([]);
    handoff.dismissed((job) => opened.push(job));
    handoff.dismissed((job) => opened.push(job));

    expect(opened).toEqual(["job-1"]);
  });

  it("Given Android (no onDismiss), when Cancel job is tapped, then the reason sheet opens right away", () => {
    const opened: string[] = [];
    const handoff = sheetHandoff<string>("android");

    handoff.hand("job-1", (job) => opened.push(job));
    handoff.dismissed((job) => opened.push(job));

    expect(opened).toEqual(["job-1"]);
  });

  it("Given iOS, when Job actions closes without Cancel job, then no reason sheet opens", () => {
    const opened: string[] = [];
    const handoff = sheetHandoff<string>("ios");

    handoff.dismissed((job) => opened.push(job));

    expect(opened).toEqual([]);
  });
});
