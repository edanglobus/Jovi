// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B856), "Web". The page with its hooks in
// happy-dom; the API and the signed in person are fakes. What the API reads in a file is its own test.
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  column,
  leftOut,
  picture as pictureOf,
  savedImport,
} from "../../../test/import-picture.fake";
import {
  A,
  api,
  auth,
  button,
  failed,
  later,
  named,
  OWNER,
  ok,
  open,
  openFresh,
  openOnce,
  press,
  sentTo,
  settle,
  setUp,
  shown,
  tearDown,
} from "../../../test/jobs-page.fake";
import { pictureOf as objectOn } from "../../../test/object-picture";
import { ImportPage } from ".";
import { leftOutCsv } from "./left-out-file";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const look = vi.hoisted(() => ({ isNew: false }));
vi.mock("../new-look", async (load) => ({
  ...(await load<object>()),
  useIsNewLook: () => look.isNew,
}));

const url = vi.hoisted(() => ({ search: {} as Record<string, unknown> }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSearch: () => url.search,
}));

beforeAll(() => openOnce(<ImportPage />));
beforeEach(() => {
  setUp();
  url.search = {};
  look.isNew = false;
  auth.businesses = { [A]: [...OWNER, "import.run"] };
  api.answers = {
    listJobImports: () => ok({ imports: [] }),
    checkJobImport: () => ok({ picture: pictureOf() }),
    importJobs: () => ok({ import: savedImport() }),
  };
});
afterEach(tearDown);

async function pickFile(name = "old jobs.xlsx", bytes = 4) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("No file input");
  Object.defineProperty(input, "files", {
    configurable: true,
    value: [new File([new Uint8Array(bytes).fill(65)], name)],
  });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}

async function choose(label: string, value: string) {
  const select = [...document.querySelectorAll("select")].find(
    (one) => one.getAttribute("aria-label") === label || one.labels?.[0]?.textContent === label,
  );
  if (!select) throw new Error(`No select ${label}`);
  await act(async () => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}

const isOff = (name: string) => {
  const found = button(name);
  if (!found) throw new Error(`No ${name}`);
  return found.hasAttribute("disabled") || found.getAttribute("aria-disabled") === "true";
};
const lastBody = (id: string) => sentTo(id).at(-1)?.input.body;
const toCheck = async () => {
  await open(<ImportPage />);
  await pickFile();
  await press(button("Next"));
};

describe("who can import", () => {
  it("Given someone without import.run, when the page opens, then it says only an owner can, and asks the API nothing", async () => {
    auth.businesses = { [A]: OWNER };

    await open(<ImportPage />);

    expect(shown()).toContain("Only an owner can import jobs");
    expect(api.sent).toEqual([]);
  });
});

describe("the file", () => {
  it("Given the page opens, then what is promised stands once, by the button, and nothing looks already checked", async () => {
    await open(<ImportPage />);

    const drop = document.querySelector('section[aria-label="Drop your file here"]');
    expect(drop?.textContent).toContain("Customers get no emails");
    expect(shown().split("Customers get no emails")).toHaveLength(2);
    expect(document.querySelectorAll("li svg")).toHaveLength(0);
  });

  it("Given a file is picked, then its columns show with where each goes and what was found", async () => {
    await open(<ImportPage />);

    await pickFile();

    expect(lastBody("checkJobImport")).toEqual({
      businessId: A,
      file: { name: "old jobs.xlsx", base64: "QUFBQQ==" },
      choices: {},
    });
    expect(shown()).toContain("old jobs.xlsx, 4 rows");
    expect(shown()).toContain("All look like prices");
    expect(isOff("Next")).toBe(false);
  });

  it.each([
    ["password", "It has a password."],
    ["not_supported", "We read Excel (.xlsx) and CSV files."],
    ["too_many_rows", "It has over 5,000 rows."],
  ])(
    "Given a file refused as %s, then the page says why and another can be picked",
    async (why, says) => {
      api.answers.checkJobImport = () => ({
        ok: false,
        error: { code: "import_unreadable", details: [{ path: "file", message: why }] },
      });
      await open(<ImportPage />);

      await pickFile("locked.xlsx");

      expect(shown()).toContain("We couldn't open locked.xlsx");
      expect(shown()).toContain(says);
      expect(shown()).toContain("Nothing was imported.");
      expect(button("Choose a file")).toBeDefined();
    },
  );

  it("Given a file over 3 MB, then it is refused before it is sent", async () => {
    await open(<ImportPage />);

    await pickFile("big.xlsx", 3 * 1024 * 1024 + 1);

    expect(shown()).toContain("It's too big.");
    expect(sentTo("checkJobImport")).toEqual([]);
  });
});

describe("the columns", () => {
  const wrong = () =>
    pictureOf({
      columns: [
        column(0, "Date", "date"),
        column(1, "Client", "customer"),
        column(2, "Street", "amount", { level: "error", code: "not_prices" }),
      ],
      problem: { code: "wrong_column", kind: "amount" },
      check: null,
    });

  it("Given a wrong column, then Next is off and says which; when another place is picked, the file is read again with it", async () => {
    api.answers.checkJobImport = () => ok({ picture: wrong() });
    await open(<ImportPage />);
    await pickFile();

    expect(isOff("Next")).toBe(true);
    expect(shown()).toContain("Pick another column for: Price charged.");
    expect(shown()).toContain("These don't look like prices");

    api.answers.checkJobImport = () => ok({ picture: pictureOf() });
    await choose("Street goes to", "address");

    expect(lastBody("checkJobImport")?.choices).toEqual({
      columns: [
        { index: 0, kind: "date" },
        { index: 1, kind: "customer" },
        { index: 2, kind: "address" },
      ],
    });
    expect(isOff("Next")).toBe(false);
  });

  it("Given two changes, when the answer to the first comes last, then the second one's stays", async () => {
    await open(<ImportPage />);
    await pickFile();
    const [first, second] = [later(), later()];
    api.answers.checkJobImport = () => first.promise;
    await choose("Price goes to", "quoted");
    api.answers.checkJobImport = () => second.promise;
    await choose("Price goes to", "parts");

    await act(async () => second.answer(ok({ picture: pictureOf({ fileName: "second.xlsx" }) })));
    await act(async () => first.answer(ok({ picture: pictureOf({ fileName: "first.xlsx" }) })));
    await settle();

    expect(shown()).toContain("second.xlsx");
    expect(shown()).not.toContain("first.xlsx");
  });

  it("Given dates that can be read two ways and rows with no date, then both are asked and the answers are sent", async () => {
    api.answers.checkJobImport = () =>
      ok({
        picture: pictureOf({
          dateQuestion: { text: "3/4/2026", monthFirst: "2026-03-04", dayFirst: "2026-04-03" },
          rowsWithDateAbove: 2,
          problem: { code: "date_order", kind: null },
          check: null,
        }),
      });
    await open(<ImportPage />);
    await pickFile();
    expect(shown()).toContain("What date is 3/4/2026?");
    expect(isOff("Next")).toBe(true);
    const tile = (text: string) =>
      [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((one) =>
        (
          one.getAttribute("aria-label") ??
          one.closest("label")?.textContent ??
          one.textContent
        )?.includes(text),
      );

    await press(tile("April 3, 2026"));
    await press(tile("Use the date above"));

    expect(lastBody("checkJobImport")?.choices).toEqual({
      dateOrder: "day_first",
      dateFromAbove: true,
    });
  });

  it("Given no row can come in, then the rows and their reasons can be seen, and nothing can be imported", async () => {
    api.answers.checkJobImport = () =>
      ok({ picture: pictureOf({ problem: { code: "no_jobs", kind: null }, check: null }) });
    await open(<ImportPage />);
    await pickFile();

    await press(button("See these rows"));

    expect(shown()).toContain("“ask Dani” isn't a price");
    expect(button("Download these rows")).toBeDefined();
    expect(button("Back to check")).toBeUndefined();
  });
});

describe("the check", () => {
  it("Given the check, then every row is counted, what is not known is said, and the button says how many jobs go in", async () => {
    await toCheck();

    expect(shown()).toContain("4 rows in your file: 2 jobs, 2 stay out");
    expect(shown()).toContain("1 with a price we can't read");
    expect(shown()).toContain("Based on 1 of 2 jobs");
    expect(shown()).toContain("Nothing is saved yet.");
    expect(button("Import 2 jobs")).toBeDefined();
    expect(sentTo("importJobs")).toEqual([]);
  });

  it("Given a file that never says what was kept, then it reads Not known, never $0", async () => {
    const { check } = pictureOf();
    if (!check) throw new Error("No check");
    api.answers.checkJobImport = () =>
      ok({ picture: pictureOf({ check: { ...check, keptCents: null, keptUnknownJobs: 2 } }) });

    await toCheck();

    expect(shown()).toContain("Not known");
    expect(shown()).not.toContain("$0");
  });

  it("Given a job is saved already with another price, then the check shows both prices", async () => {
    const { check } = pictureOf();
    if (!check) throw new Error("No check");
    const twice = {
      row: 3,
      day: "2025-03-14",
      customer: "Rosa Diaz",
      amountCents: 24_000,
      savedAmountCents: 25_000,
    };
    api.answers.checkJobImport = () =>
      ok({ picture: pictureOf({ check: { ...check, maybeTwice: [twice] } }) });

    await toCheck();

    expect(shown()).toContain("1 job may be in twice");
    expect(shown()).toContain("$240 in your file, $250 in your jobs");
  });

  it("Given a yes, then what was seen is sent and the page says where the jobs are; History and the rest are read again", async () => {
    await toCheck();
    const readsBefore = sentTo("listJobImports").length;

    await press(button("Import 2 jobs"));

    expect(lastBody("importJobs")).toMatchObject({
      businessId: A,
      seen: { jobs: 2, chargedCents: 40_000 },
      choices: {},
    });
    expect(shown()).toContain("2 jobs are in your history");
    expect(shown()).toContain("November 2024 to March 2025, each in its own month.");
    expect(shown()).toContain("2 rows didn't go in");
    expect(objectOn(document)).toBeUndefined();
    expect(sentTo("listJobImports").length).toBeGreaterThan(readsBefore);
  });

  // B921, spec 2026-12-28-1400-servlex-look
  it("Given the new look, when the import is done, then a cup of coffee stands beside the same words and buttons, read aloud", async () => {
    look.isNew = true;
    await toCheck();
    await press(button("Import 2 jobs"));

    expect(objectOn(document)).toBe("done");
    expect(shown()).toContain("November 2024 to March 2025, each in its own month.");
    expect(shown()).toContain("See them in History");
    expect(
      [...document.querySelectorAll('[role="status"]')].some((one) =>
        one.textContent?.includes("2 jobs are in your history"),
      ),
    ).toBe(true);
  });

  it("Given it was opened from setup, then Done goes back to setup's last step; else to Jobs", async () => {
    const done = () =>
      [...document.querySelectorAll("a")]
        .find((one) => one.textContent === "Done")
        ?.getAttribute("href");
    await toCheck();
    await press(button("Import 2 jobs"));
    expect(done()).toBe("/jobs");
    url.search = { from: "setup", businessId: A };

    await openFresh(<ImportPage />);
    await pickFile();
    await press(button("Next"));
    await press(button("Import 2 jobs"));

    expect(done()).toBe(`/setup/ready?businessId=${A}`);
  });

  it("Given the answer got lost, when Import is pressed again, then the same id is sent, so nothing goes in twice", async () => {
    api.answers.importJobs = () => failed("network");
    await toCheck();
    await press(button("Import 2 jobs"));
    expect(shown()).toContain("The import didn't finish");
    api.answers.importJobs = () => ok({ import: savedImport() });

    await press(button("Import 2 jobs"));

    const ids = sentTo("importJobs").map((one) => one.input.body?.id);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
  });

  it("Given jobs changed since the check, then it is read again, says so, and the next yes is a new one", async () => {
    api.answers.importJobs = () => failed("import_changed");
    await toCheck();
    const checks = sentTo("checkJobImport").length;

    await press(button("Import 2 jobs"));
    expect(shown()).toContain("Something changed since you looked");
    expect(sentTo("checkJobImport")).toHaveLength(checks + 1);
    await press(button("Import 2 jobs"));

    const ids = sentTo("importJobs").map((one) => one.input.body?.id);
    expect(ids[0]).not.toBe(ids[1]);
  });
});

describe("the rows that stay out, as a file", () => {
  const csvOf = (cells: string[]) =>
    leftOutCsv(pictureOf({ leftOut: [leftOut({ cells })] })).split("\r\n")[1];

  it("Given a cell with ; or a tab, then it is quoted, as some Excels cut a line there", () => {
    expect(csvOf(["a;=1+1", "b\tc", "d"])).toMatch(/^"a;=1\+1","b\tc",d,/);
  });

  it("Given cells that a sheet would run as a formula, then they are kept as text, and amounts stay amounts", () => {
    expect(csvOf(["=1+1", "@home", "-40.50"])).toBe("'=1+1,'@home,-40.50,“ask Dani” isn't a price");
    expect(csvOf(["+15551110001", '5 "Oak", rear', "+cmd|x"])).toMatch(
      /^'\+15551110001,"5 ""Oak"", rear",'\+cmd\|x,/,
    );
  });

  it("Given rows to fix and rows that stay out for good, then the ones to fix are first, under the file's own columns", () => {
    const all = pictureOf();
    const text = leftOutCsv({ ...all, leftOut: [...all.leftOut].reverse() });

    expect(text.split("\r\n")).toEqual([
      "\uFEFFDate,Client,Price,Why it stayed out",
      "3/14/2025,Rosa Diaz,ask Dani,“ask Dani” isn't a price",
      ',Total,400,"A total, not a job"',
      "",
    ]);
  });
});

describe("undo", () => {
  it("Given an import, when Undo is pressed, then it asks first, and only a yes takes it back", async () => {
    api.answers.listJobImports = () => ok({ imports: [savedImport()] });
    api.answers.undoJobImport = () => ok({ jobs: 2, customers: 1 });
    await open(<ImportPage />);
    await settle();
    expect(shown()).toContain("2 jobs, $400.");

    await press(button("Undo import of old jobs.xlsx"));
    const ask = document.querySelector('[role="alertdialog"]');
    expect(ask?.textContent).toContain("This removes the 2 jobs and the 1 customer");
    expect(sentTo("undoJobImport")).toEqual([]);
    api.answers.listJobImports = () => ok({ imports: [] });
    await press(ask ? named(ask, "Undo import") : null);

    expect(sentTo("undoJobImport")).toHaveLength(1);
    expect(shown()).toContain("The import is undone");
  });
});
