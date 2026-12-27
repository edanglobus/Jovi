// B654 to B656, B663: the contract of the pages behind a job's link.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md, b655.md, b656.md and b663.md)
import { describe, expect, it } from "vitest";
import {
  dispatchPages,
  jobLinkAskFormSchema,
  jobLinkCloseFormSchema,
  jobLinkDigitsFormSchema,
  jobLinkSeenFormSchema,
  jobLinkTokenSchema,
} from "./dispatch-pages";
import { pageRoutes } from "./routes";

const TOKEN = `${"aB3_-".repeat(8)}xyz`;

describe("the pages behind a job's link", () => {
  it("Given the twelve pages, when the pages the API serves are read, then each is in them", () => {
    const served = pageRoutes as readonly unknown[];

    expect(dispatchPages.map((page) => `${page.method} ${page.path}`)).toEqual([
      "get /j/{token}",
      "post /j/{token}/accept",
      "post /j/{token}/decline",
      "post /j/{token}/status",
      "get /j/{token}/give-back",
      "post /j/{token}/give-back",
      "get /j/{token}/close",
      "get /j/{token}/close/check",
      "post /j/{token}/close/check",
      "post /j/{token}/close",
      "post /j/{token}/ask",
      "post /j/{token}/withdraw",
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

  it("Given amounts as a person types them, when the close form is read, then they are cents; no parts count as $0.00", () => {
    const typed = { amount: "$1,150.5", method: "zelle", paid_to: "business", parts: "" };

    const form = jobLinkCloseFormSchema.parse({ ...typed, tax: "8.25%", start_tax: "825" });
    const free = jobLinkCloseFormSchema.parse({ ...typed, amount: "0", tax: "", start_tax: "x" });

    expect(form).toEqual({
      amount: 115_050,
      method: "zelle",
      paid_to: "business",
      parts: 0,
      tax: 825,
      start_tax: 825,
    });
    expect(free).toMatchObject({ amount: 0, tax: null, start_tax: null });
  });

  it.each([
    ["amount", ["", "words", "$12,50", "-5", "100000.01"]],
    ["method", ["", "other"]],
    ["paid_to", ["", "customer"]],
    ["parts", ["words", "-1", "100000.01"]],
    ["tax", ["words", "101", "-1", "8.255"]],
  ])(
    "Given a field of the close form that is missing or bad, when the form is read, then the error is at its field (%s)",
    (field, values) => {
      const good = {
        amount: "150",
        method: "cash",
        paid_to: "tech",
        parts: "",
        tax: "",
        start_tax: "",
      };

      const paths = values.map((value) =>
        jobLinkCloseFormSchema
          .safeParse({ ...good, [field]: value })
          .error?.issues.map(({ path }) => path.join(".")),
      );

      expect(paths).toEqual(values.map(() => [field]));
    },
  );

  it("Given no name, over 60 characters, a web address in it, or a bad phone, when the ask form is read, then the error is at its field", () => {
    const good = { name: "Sam O. St. John", phone: "512-555-0134" };
    const wrongAt = (change: object) =>
      jobLinkAskFormSchema
        .safeParse({ ...good, ...change })
        .error?.issues.map(({ path }) => path.join("."));

    const names = ["  ", "a".repeat(61), "www.keys", "a/b", "key.com", "tab\there"];
    const phones = ["", "555-0134", "words"];

    expect(jobLinkAskFormSchema.parse(good)).toEqual({ ...good, phone: "+15125550134" });
    expect(names.map((name) => [name, wrongAt({ name })?.[0]])).toEqual(
      names.map((name) => [name, "name"]),
    );
    expect(phones.map((phone) => wrongAt({ phone }))).toEqual(phones.map(() => ["phone"]));
  });

  it("Given hidden numbers that are missing or made up, when they are read, then they are refused; below zero is a number", () => {
    const good = { seen_percent: "50", seen_total: "15000", seen_keep: "8100", seen_move: "-6900" };
    const fits = (change: object) =>
      jobLinkSeenFormSchema.safeParse({ ...good, ...change }).success;

    const answers = [{}, { seen_move: undefined }, { seen_keep: "1e3" }, { seen_total: "" }].map(
      fits,
    );

    expect(answers).toEqual([true, false, false, false]);
  });
});
