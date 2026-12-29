// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Find on the web, B911)
import type { CustomerSearchPage, JobSearchPage } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { actionsGroup, askOf, customersGroup, foundOf, jobsGroup, pagesGroup, rowId } from "./find";

const NOW = new Date("2026-12-18T15:00:00Z");
const look = { now: NOW, timeZone: "America/Chicago", stepOf: () => "step" };
const job = (number: number, status: string, start: string) => ({
  id: `j${number}`,
  number,
  status,
  start,
  jobType: { name: "Rekey", icon: "key" },
  customerName: "Grace Kim",
  address: "9 Meisel Ave, Springfield, NJ",
});
const jobs = (items: unknown[], count = items.length) =>
  ({ items, nextCursor: null, totals: [{ jobs: count }] }) as unknown as JobSearchPage;

describe("askOf", () => {
  it.each([
    ["g", null],
    [" gr ", "gr"],
    ["(718) 555-0142", "7185550142"],
    ["+1 718 555 0142", "7185550142"],
    ["1042", "1042"],
    [`#${1042}`, `#${1042}`],
    ["12", "12"],
    ["a".repeat(130), "a".repeat(100)],
    ["412 7th Ave", "412 7th Ave"],
  ])("Given %j, then %j is looked for", (typed, asked) => {
    expect(askOf(typed)).toBe(asked);
  });
});

describe("jobsGroup", () => {
  it("Given open and closed jobs, newest first, then the open ones lead, the soonest first, with their day and time", () => {
    const page = jobs([
      job(4, "accepted", "2026-12-19T16:00:00Z"),
      job(3, "new", "2026-12-18T19:00:00Z"),
      job(2, "done", "2026-12-10T19:00:00Z"),
      job(1, "canceled", "2026-12-01T19:00:00Z"),
    ]);
    const { items } = jobsGroup(page, look);

    expect(items.map(({ end }) => end)).toEqual([
      "1:00 PM",
      "Tomorrow, 10:00 AM",
      "Thu, Dec 10, 1:00 PM",
      "Tue, Dec 1, 1:00 PM",
    ]);
    expect(items[0]).toMatchObject({
      title: "Grace Kim",
      line: "Rekey · 9 Meisel Ave · #3",
      endLine: "step",
    });
  });

  it("Given more than show, then five and how many more; no name, then the job's number", () => {
    const page = jobs(
      [1, 2, 3, 4, 5, 6].map((one) => ({
        ...job(one, "new", "2026-12-18T19:00:00Z"),
        customerName: null,
        address: null,
      })),
      9,
    );
    const group = jobsGroup(page, look);

    expect(group.items).toHaveLength(5);
    expect(group.note).toBe("4 more. Keep typing to find them.");
    expect(group.items[0]).toMatchObject({ title: "Job #6", line: "Rekey · #6" });
  });

  it("Given the time zone is not known, or a job from a file, then no time is said", () => {
    const one = job(1, "done", "2026-12-10T19:00:00Z");
    expect(jobsGroup(jobs([one]), { ...look, timeZone: null }).items[0]?.end).toBeUndefined();
    expect(jobsGroup(jobs([{ ...one, imported: true }]), look).items[0]?.end).toBeUndefined();
  });
});

describe("customersGroup and actionsGroup", () => {
  it("Given a customer without a name, then their number stands for it", () => {
    const page = {
      items: [
        {
          id: "c1",
          name: null,
          company: null,
          phone: "+17185550142",
          lastAddress: "412 7th Ave, Brooklyn",
          lastJob: { jobType: "Rekey" },
        },
      ],
      total: 3,
    } as unknown as CustomerSearchPage;

    expect(customersGroup(page)).toMatchObject({
      items: [{ title: "718-555-0142", line: "718-555-0142 · 412 7th Ave · Rekey" }],
      note: "2 more. Keep typing to find them.",
    });
  });

  it("Given a customer, then New job is for them; a person who may not add one has none", () => {
    expect(actionsGroup({ id: "c1", name: "Grace Kim" }, true).items[0]?.title).toBe(
      "New job for Grace Kim",
    );
    expect(actionsGroup(null, true).items[0]?.title).toBe("New job");
    expect(actionsGroup(null, false).items).toEqual([]);
  });
});

describe("pagesGroup and rowId", () => {
  const pages = ["Money", "Job types", "My account"].map((label) => ({
    href: `/${label}`,
    label,
    icon: "home" as const,
  }));

  it("Given nothing typed, then every page; else those with a word that starts with it", () => {
    const titles = (typed: string) => pagesGroup(pages, typed).items.map(({ title }) => title);
    expect(titles("")).toEqual(["Money", "Job types", "My account"]);
    expect(titles("TYP")).toEqual(["Job types"]);
    expect(titles("oney")).toEqual([]);
  });

  it("Given a row's id, then what it is comes back", () => {
    for (const one of [
      { kind: "page", id: "/a:b" },
      { kind: "newJob", id: null },
    ] as const) {
      expect(foundOf(rowId(one))).toEqual(one);
    }
  });
});
