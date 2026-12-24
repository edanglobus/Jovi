// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352, "Shared words"): what Jobs and Today both say
// about a job. Moved out of `features/search`; Jobs' own tests change only their imports.
//
// Assumed door (`./index`), plain .ts: jobTitle({ customerName, jobType, number }); spanText(since, now);
// lateLine({ tech, status, start, lateSince }, now) gives { line, tone } or null; noTechLine(when);
// moneyText(cents); jobRowRoute(item, actions, businessId, me); type Me
import { describe, expect, it } from "vitest";

const load = () => import("./index");

interface Fs {
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const read = (path: string) => fs.readFileSync(new URL(path, import.meta.url), "utf8");

const NOW = new Date("2026-12-22T15:41:00.000Z");

describe("the words of a job", () => {
  it("Given Jobs, then its rows and lines are the same as before, from `job-words`", async () => {
    const { jobTitle, lateLine, moneyText, noTechLine, spanText } = await load();
    const job = { customerName: "Kevin Brooks", jobType: { name: "Car key" }, number: 1042 };
    const late = {
      tech: "Mike",
      status: "accepted",
      start: "2026-12-22T15:00:00.000Z",
      lateSince: "2026-12-22T15:00:00.000Z",
    } as const;
    const driving = {
      ...late,
      status: "on_the_way",
      start: "2026-12-22T16:30:00.000Z",
      lateSince: "2026-12-22T14:36:00.000Z",
    } as const;

    const titles = [jobTitle(job), jobTitle({ ...job, customerName: null })];
    const lines = [late, driving, { ...late, lateSince: null }].map((one) => lateLine(one, NOW));

    expect(titles).toEqual(["Kevin Brooks, Car key", "Car key · #1042"]);
    expect(lines).toEqual([
      { line: "Mike is 41 min late", tone: "error" },
      { line: "Mike, on the way for 1 h 5 min", tone: "warning" },
      null,
    ]);
    expect(noTechLine("3:00 PM")).toBe("3:00 PM, no tech yet");
    expect(spanText("2026-12-22T15:00:00.000Z", NOW)).toBe("41 min");
    expect([moneyText(89500), moneyText(12950)]).toEqual(["$895", "$129.50"]);
  });

  it("Given Jobs and Today, then both take these words from `job-words` and Jobs keeps no copy", () => {
    const search = [read("../search/jobs-tab.ts"), read("../search/search.ts")].join("\n");

    expect(search).toContain('from "../job-words"');
    expect(search).not.toMatch(
      /\bconst (?:titleOf|moneyText)\b|\bfunction (?:spanText|jobRowRoute)\b/,
    );
  });
});
