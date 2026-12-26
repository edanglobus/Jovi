// B654, B655: the contract of the pages behind a job's link.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md and b655.md, "Pages")
import { describe, expect, it } from "vitest";
import { dispatchPages, jobLinkDigitsFormSchema, jobLinkTokenSchema } from "./dispatch-pages";
import { pageRoutes } from "./routes";

const TOKEN = `${"aB3_-".repeat(8)}xyz`;

describe("the pages behind a job's link", () => {
  it("Given the six pages, when the pages the API serves are read, then each is in them", () => {
    const served = pageRoutes as readonly unknown[];

    expect(dispatchPages.map((page) => `${page.method} ${page.path}`)).toEqual([
      "get /j/{token}",
      "post /j/{token}/accept",
      "post /j/{token}/decline",
      "post /j/{token}/status",
      "get /j/{token}/give-back",
      "post /j/{token}/give-back",
    ]);
    expect(dispatchPages.filter((page) => !served.includes(page))).toEqual([]);
  });

  it("Given a token of another shape, or a sealed token of an emailed link, when it is read, then it is refused", () => {
    const fits = (token: string) => jobLinkTokenSchema.safeParse(token).success;

    const answers = [TOKEN, TOKEN.slice(1), `${TOKEN}a`, `v1.${TOKEN.slice(3)}`, `${TOKEN}\n`].map(
      fits,
    );

    expect(answers).toEqual([true, false, false, false, false]);
  });

  it("Given digits that are not 4 numbers, or none, when the form is read, then it is refused; a space around them is not", () => {
    const fits = (digits?: string) => jobLinkDigitsFormSchema.safeParse({ digits }).success;

    const answers = ["0163", " 0163 ", "016", "01634", "01a3", "٠١٦٣", "", undefined].map(fits);

    expect(answers).toEqual([true, true, false, false, false, false, false, false]);
  });
});
