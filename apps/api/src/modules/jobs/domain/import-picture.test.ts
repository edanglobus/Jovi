// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs. Every name, phone and address is made up.
import type { ImportChoices } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { askedOf, type ImportFacts, importPicture } from "./import-picture";
import type { FileCell, FileSheet } from "./import-values";

type Value = string | number | { day: string } | null;
const cell = (value: Value): FileCell => {
  if (value === null) return { text: "" };
  if (typeof value === "string") return { text: value };
  if (typeof value === "number") return { text: String(value), number: value };
  return { text: value.day, day: value.day };
};
const sheet = (rows: Value[][], name = "Jobs"): FileSheet => ({
  name,
  rows: rows.flatMap((cells, i) =>
    cells.some((one) => one !== null) ? [{ row: i + 1, cells: cells.map(cell) }] : [],
  ),
});

const TYPES = [
  { id: "t-lockout", name: "Lockout" },
  { id: "t-rekey", name: "Rekey" },
  { id: "t-car", name: "Car key made" },
];
const TEAM = [
  { id: "m-dani", name: "Dani Reyes" },
  { id: "m-mike", name: "Mike Tan" },
];
const facts = (more: Partial<ImportFacts> = {}): ImportFacts => ({
  today: "2026-12-27",
  team: TEAM,
  jobTypes: TYPES,
  knownPhones: [],
  saved: [],
  ...more,
});
const run = (rows: Value[][], choices: ImportChoices = {}, more: Partial<ImportFacts> = {}) =>
  importPicture({ fileName: "Jobs.xlsx", sheets: [sheet(rows)], choices, facts: facts(more) });
const kindsOf = (rows: Value[][], choices?: ImportChoices) =>
  Object.fromEntries(run(rows, choices).picture.columns.map((c) => [c.header, c.kind]));

const HEAD = [
  "Date",
  "Client",
  "Tel",
  "Price",
  "Closing price",
  "Parts",
  "Technician payment",
  "Net income",
  "Total",
];
const row = (over: Partial<Record<(typeof HEAD)[number], Value>> = {}): Value[] => {
  const base: Record<string, Value> = {
    Date: "03/14/2025",
    Client: "Maria Lopez",
    Tel: "(305) 555-0142",
    Price: "$150",
    "Closing price": "$240",
    Parts: "$40",
    "Technician payment": "$70",
    "Net income": "$130",
    Total: "$240",
    ...over,
  };
  return HEAD.map((name) => base[name] ?? null);
};
const reasons = (rows: Value[][]) =>
  run([HEAD, ...rows]).picture.leftOut.map((one) => [one.row, one.reason, one.text]);

describe("columns", () => {
  it("Given date, client, phone, price, closing price, parts, technician payment, net income and total, then each goes to its place, price is the quoted one and total is not imported", () => {
    expect(kindsOf([HEAD, row()])).toEqual({
      Date: "date",
      Client: "customer",
      Tel: "phone",
      Price: "quoted",
      "Closing price": "amount",
      Parts: "parts",
      "Technician payment": "tech_pay",
      "Net income": "kept",
      Total: "skip",
    });
  });

  it("Given only a price column, then it is the price charged", () => {
    expect(
      kindsOf([
        ["Date", "Name", "Price"],
        ["3/14/2025", "J. Chen", 220],
      ]).Price,
    ).toBe("amount");
    expect(
      kindsOf([
        ["Date", "Name", "Total"],
        ["3/14/2025", "J. Chen", 220],
      ]).Total,
    ).toBe("amount");
  });

  it.each([
    [
      [
        "Job Date",
        "Customer Name",
        "Phone Number",
        "Service Address",
        "Job Type",
        "Tech Name",
        "Total Charged",
        "Notes",
      ],
      ["date", "customer", "phone", "address", "job_type", "tech", "amount", "notes"],
    ],
    [
      ["when", "Full name", "Cell #", "Where", "Service", "Done by", "Final price", "Comments"],
      ["date", "customer", "phone", "address", "job_type", "tech", "amount", "notes"],
    ],
  ])("Given other words for the headers (%s), then they are matched too", (headers, kinds) => {
    const values = [
      "03/14/2025",
      "Ana Ruiz",
      "305-555-0101",
      "9 River Ln",
      "Rekey",
      "Dani",
      "$185",
      "Gate on the left",
    ];
    expect(Object.values(kindsOf([headers, values]))).toEqual(kinds);
  });

  it("Given a title above the headers, then the headers are still found", () => {
    const { picture } = run([["Bright Home Services 2025"], [null], HEAD, row()]);
    expect(picture.columns[1]?.header).toBe("Client");
    expect(picture.rows).toBe(1);
  });

  it("Given a column matched to a price whose values are addresses, then it is an error and there is no check", () => {
    const { picture } = run(
      [
        ["Date", "Client", "Where", "Closing price"],
        ["03/14/2025", "Maria Lopez", "88 Elm St", "$150"],
      ],
      {
        columns: [
          { index: 0, kind: "date" },
          { index: 1, kind: "customer" },
          { index: 2, kind: "amount" },
        ],
      },
    );
    expect(picture.columns[2]?.finding).toMatchObject({ level: "error", code: "not_prices" });
    expect(picture.columns[3]?.finding).toMatchObject({
      level: "warning",
      code: "looks_like",
      kind: "amount",
    });
    expect(picture.problem).toEqual({ code: "wrong_column", kind: "amount" });
    expect(picture.check).toBeNull();
  });

  it.each([
    ["phone numbers as the price", "Tel", "amount", "not_prices"],
    ["prices as the date", "Price", "date", "not_dates"],
    ["dates as the customer", "Date", "customer", "not_names"],
    ["names as the phone", "Client", "phone", "not_phones"],
  ] as const)("Given %s, then the column is wrong", (_, header, kind, code) => {
    const index = HEAD.indexOf(header);
    const { picture } = run([HEAD, row()], { columns: [{ index, kind }] });
    expect(picture.columns[index]?.finding).toMatchObject({ level: "error", code });
  });

  it("Given a header that says phone over values that are not phones, then it is not matched by itself", () => {
    expect(
      kindsOf([
        ["Date", "Name", "Phone", "Price"],
        ["3/14/2025", "J. Chen", "ask him", 220],
      ]).Phone,
    ).toBe("notes");
  });

  it("Given two columns matched to the same thing, or no column for a needed thing, then the problem says so", () => {
    const at = (...columns: NonNullable<ImportChoices["columns"]>) =>
      run([HEAD, row()], { columns }).picture.problem;
    const date = { index: 0, kind: "date" } as const;
    const client = { index: 1, kind: "customer" } as const;
    expect(at(date, client, { index: 3, kind: "amount" }, { index: 4, kind: "amount" })).toEqual({
      code: "same_kind_twice",
      kind: "amount",
    });
    expect(at(date, client)).toEqual({ code: "missing_column", kind: "amount" });
    expect(at(client, { index: 4, kind: "amount" })).toEqual({
      code: "missing_column",
      kind: "date",
    });
    expect(at(date, { index: 4, kind: "amount" })).toEqual({
      code: "missing_about",
      kind: "customer",
    });
  });

  it("Given a job type column where every row says something else, then it is an error", () => {
    const rows = Array.from({ length: 80 }, (_, i) => [
      "3/14/2025",
      `Client ${"abcdefghij"[i % 10]}`,
      `fixed door ${i} for them`,
      100 + i,
    ]);
    const { picture } = run([["Date", "Name", "Job", "Price"], ...rows]);
    expect(picture.columns[2]?.finding.code).toBe("too_many_kinds");
  });
});

describe("dates", () => {
  const dated = (days: Value[], choices?: ImportChoices) =>
    run([["Date", "Name", "Price"], ...days.map((day, i) => [day, "J. Chen", 100 + i])], choices);

  it("Given dates that can all be read two ways, then the question comes with both readings, and no check until answered", () => {
    const open = dated(["03/04/2026", "05/06/2026"]).picture;
    expect(open.problem).toEqual({ code: "date_order", kind: "date" });
    expect(open.dateQuestion).toEqual({
      text: "03/04/2026",
      monthFirst: "2026-03-04",
      dayFirst: "2026-04-03",
    });
    expect(open.check).toBeNull();
    expect(dated(["03/04/2026"], { dateOrder: "day_first" }).jobs[0]?.day).toBe("2026-04-03");
    expect(dated(["03/04/2026"], { dateOrder: "month_first" }).jobs[0]?.day).toBe("2026-03-04");
  });

  it("Given dates written both ways, then the most of them prove nothing: it asks, and the answer wins", () => {
    const days = ["13/02/2025", "02/15/2025", "02/16/2025", "03/04/2025"];
    expect(dated(days).picture.problem?.code).toBe("date_order");
    const answered = dated(days, { dateOrder: "day_first" });
    expect(answered.jobs.map((j) => j.day)).toEqual(["2025-02-13", "2025-04-03"]);
    expect(answered.picture.leftOut.map((one) => one.reason)).toEqual(["bad_date", "bad_date"]);
  });

  it("Given an Excel that turned some dates around and left the rest as text, then it asks, and the answer sets them right", () => {
    // 03/04/2025 (April 3) became March 4; 13/04/2025 stayed text.
    const days = [{ day: "2025-03-04" }, "13/04/2025"];
    expect(dated(days).picture.dateQuestion).toEqual({
      text: "3/4/2025",
      monthFirst: "2025-03-04",
      dayFirst: "2025-04-03",
    });
    expect(dated(days, { dateOrder: "day_first" }).jobs.map((j) => j.day)).toEqual([
      "2025-04-03",
      "2025-04-13",
    ]);
    // A real date with a day after the 12th: nothing was turned.
    expect(dated([...days, { day: "2025-03-20" }]).picture.dateQuestion).toBeNull();
  });

  it("Given a date with a day after the 12th, then nothing is asked", () => {
    const month = dated(["03/04/2026", "03/14/2026"]);
    expect([month.picture.dateQuestion, month.jobs.map((j) => j.day)]).toEqual([
      null,
      ["2026-03-04", "2026-03-14"],
    ]);
    expect(dated(["14/03/2026", "04/03/2026"]).jobs.map((j) => j.day)).toEqual([
      "2026-03-14",
      "2026-03-04",
    ]);
    expect(dated(["14/03/2026", "04/04/2026"]).jobs).toHaveLength(2);
    expect(dated(["03/03/2026"]).jobs[0]?.day).toBe("2026-03-03");
  });

  it.each([
    [{ day: "2025-03-14" }, "2025-03-14"],
    ["2025-03-14", "2025-03-14"],
    ["Mar 14, 2025", "2025-03-14"],
    ["Friday, March 14 2025", "2025-03-14"],
    ["14 Mar 2025", "2025-03-14"],
    ["14-Mar-25", "2025-03-14"],
    ["3/14/25", "2025-03-14"],
    ["3/14/2025 10:30 AM", "2025-03-14"],
    [45_730, "2025-03-14"],
  ] as [Value, string][])("Given %j, then it is that day", (value, day) => {
    expect(dated([value]).jobs[0]?.day).toBe(day);
  });
});

describe("sheets", () => {
  const spring = [
    ["Date", "Name", "Price"],
    ["3/14/2025", "J. Chen", 220],
  ] as Value[][];
  const april = [
    ["Date", "Name", "Price"],
    ["4/15/2025", "Ana Ruiz", 150],
  ] as Value[][];
  const stock = [
    ["Item", "Left"],
    ["Deadbolt", 4],
  ] as Value[][];
  const book = (choices: ImportChoices = {}) =>
    importPicture({
      fileName: "x.xlsx",
      sheets: [sheet(stock, "Stock"), sheet(spring, "March"), sheet(april, "April")],
      choices,
      facts: facts(),
    });

  it("Given sheets with the same columns, then all are read; one with other columns is left out until picked", () => {
    expect(book().picture.sheets).toEqual([
      { name: "Stock", rows: 1, hidden: false, sameColumns: false, picked: false },
      { name: "March", rows: 1, hidden: false, sameColumns: true, picked: true },
      { name: "April", rows: 1, hidden: false, sameColumns: true, picked: true },
    ]);
    expect(book().jobs).toHaveLength(2);
    expect(book({ sheets: ["April"] }).jobs.map((j) => j.day)).toEqual(["2025-04-15"]);
    expect(book({ sheets: ["Stock"] }).picture.columns[0]?.header).toBe("Item");
  });
});

describe("rows", () => {
  it("Given total rows, repeated header rows and empty rows, then none becomes a job", () => {
    const { picture, jobs } = run([
      HEAD,
      row(),
      [null],
      HEAD,
      ["January"],
      row({ Client: "J. Chen", Tel: null }),
      ["Total", null, null, 300, 480, 80, 140, 260, 480],
      [null, null, null, 300, 480, 80, 140, 260, 480],
      [null, "TOTAL:", null, null, 480],
    ]);
    expect(jobs).toHaveLength(2);
    expect(picture.leftOut.map((one) => [one.row, one.reason, one.needsFix])).toEqual([
      [5, "not_a_job", false],
      [7, "total", false],
      [8, "total", false],
      [9, "total", false],
    ]);
  });

  it("Given a row with no date, a word for a date, today or a later day, no price, a word for a price, nothing about the job or a bad phone, then it stays out with that reason and its row number", () => {
    const good = Array.from({ length: 9 }, (_, i) =>
      row({ Client: `Good ${"abcdefghi"[i]}`, Tel: null }),
    );
    const out = reasons([
      ...good,
      row({ Date: null }),
      row({ Date: "last week" }),
      row({ Date: "12/27/2026" }),
      row({ "Closing price": null }),
      row({ "Closing price": "ask Dani" }),
      row({ Parts: "two locks" }),
      row({ Client: null, Tel: null }),
      row({ Tel: "555-01" }),
      row({ Client: "x".repeat(81) }),
    ]);
    expect(out).toEqual([
      [11, "no_date", null],
      [12, "bad_date", "last week"],
      [13, "future_date", "12/27/2026"],
      [14, "no_amount", null],
      [15, "bad_amount", "ask Dani"],
      [16, "bad_amount", "two locks"],
      [17, "nothing_about_it", null],
      [18, "bad_phone", "555-01"],
      [19, "too_long", `${"x".repeat(60)}...`],
    ]);
  });

  it("Given a canceled row, then it stays out", () => {
    const { picture } = run([
      [...HEAD, "Status"],
      [...row(), "done"],
      [...row({ Client: "J. Chen" }), "Cancelled"],
    ]);
    expect(picture.leftOut.map((one) => one.reason)).toEqual(["canceled"]);
  });

  it("Given the same day, customer and price twice, then the second is the same as the first's row; given it is saved already, then it says so", () => {
    const { picture } = run(
      [HEAD, row(), row({ Client: "Maria L." }), row({ Date: "03/15/2025" })],
      {},
      {
        saved: [
          {
            day: "2025-03-15",
            amountCents: 24_000,
            phone: "+13055550142",
            customer: null,
            address: null,
          },
        ],
      },
    );
    expect(picture.leftOut.map((one) => [one.row, one.reason, one.sameAsRow])).toEqual([
      [3, "same_as_row", 2],
      [4, "already_saved", null],
    ]);
  });
});

describe("holes", () => {
  const head = ["Date", "Price", "Job", "Address"];
  it("Given rows with only a date, a price and what the job was, then they come in, and what is missing stays empty", () => {
    const { picture, jobs } = run([
      head,
      ["3/14/2025", 150, "Rekey", null],
      ["3/14/2025", 150, "Rekey", null],
      ["3/15/2025", 90, null, "88 Elm St"],
      ["3/16/2025", 90, null, null],
    ]);
    expect(jobs).toHaveLength(3);
    expect(jobs[0]).toMatchObject({
      customer: null,
      phone: null,
      address: null,
      tech: "",
      keptCents: null,
      techShareCents: null,
      notes: null,
    });
    expect(picture.leftOut.map((one) => [one.row, one.reason])).toEqual([[5, "nothing_about_it"]]);
    expect(picture.check).toMatchObject({ keptCents: null, keptUnknownJobs: 3, customers: 0 });
  });

  it("Given one customer with two jobs on a day for the same price, when the address or the job differs, then both come in; a city added to the address is the same visit", () => {
    const head = ["Date", "Name", "Phone", "Address", "Job", "Price"];
    const visit = (address: string | null, job: string | null, name = "Pat Property") => [
      "03/14/2025",
      name,
      "305-555-0142",
      address,
      job,
      "$90",
    ];
    const { picture, jobs } = run([
      head,
      visit("88 Elm St", "Rekey"),
      visit("90 Elm St", "Rekey"),
      visit("88 Elm St", "Lockout"),
      visit("88 Elm St, Miami, FL", "Rekey", "Pat"),
    ]);
    expect(jobs.map((job) => job.row)).toEqual([2, 3, 4]);
    expect(picture.leftOut.map((one) => [one.row, one.reason, one.sameAsRow])).toEqual([
      [5, "same_as_row", 2],
    ]);
  });

  it("Given a row with no name that is saved already, then as many as are saved stay out", () => {
    const saved = [
      { day: "2025-03-14", amountCents: 15_000, phone: null, customer: null, address: null },
    ];
    const rows = [head, ["3/14/2025", 150, "Rekey", null], ["3/14/2025", 150, "Rekey", null]];
    expect(run(rows, {}, { saved }).jobs.map((job) => job.row)).toEqual([3]);
  });
});

describe("nothing is lost in silence", () => {
  it("Given a column we don't know, then it goes into the note with its header, and row numbers don't", () => {
    const { picture, jobs } = run([
      ["#", "Date", "Name", "Price", "Payment method", "Notes", "Email"],
      [1, "3/14/2025", "J. Chen", 150, "Zelle", "Gate on the left", null],
    ]);
    expect(picture.columns.map((one) => one.kind)).toEqual([
      "skip",
      "date",
      "customer",
      "amount",
      "notes",
      "notes",
      "skip",
    ]);
    expect(jobs[0]?.notes).toBe("Payment method: Zelle\nGate on the left");
  });

  it("Given a date written once a day, then the rows under it are counted, and take it when the person says so", () => {
    const rows = [
      HEAD,
      row(),
      row({ Date: null, Client: "J. Chen", Tel: null }),
      ["Total", null, null, 300, 480],
      row({ Date: "03/15/2025" }),
      row({ Date: null, Client: "Lee Park", Tel: null }),
    ];
    const before = run(rows);
    expect([before.picture.rowsWithDateAbove, before.jobs.length]).toEqual([2, 2]);
    const after = run(rows, { dateFromAbove: true });
    expect(after.jobs.map((job) => [job.row, job.day])).toEqual([
      [2, "2025-03-14"],
      [3, "2025-03-14"],
      [5, "2025-03-15"],
      [6, "2025-03-15"],
    ]);
    expect(after.picture.leftOut.map((one) => one.reason)).toEqual(["total"]);
  });

  it("Given a row left out under a date above it, then the row handed back has that date", () => {
    const { picture } = run(
      [HEAD, row({ Date: "3/14/2025" }), row({ Date: null, "Net income": "$1" })],
      { dateFromAbove: true },
    );
    expect(picture.leftOut.map((one) => [one.row, one.cells[0]])).toEqual([[3, "3/14/2025"]]);
  });

  it("Given prices with a decimal comma, as Excel writes them in some countries, then they are read, and 1.250,50 is not guessed", () => {
    const { jobs, picture } = run([
      ["Date", "Job", "Closing price"],
      ["3/14/2025", "Rekey", "$100,50"],
      ["3/15/2025", "Rekey", "1.250,50"],
      ["3/16/2025", "Rekey", "1,250"],
    ]);
    expect(jobs.map((job) => job.amountCents)).toEqual([10_050, 125_000]);
    expect(picture.leftOut.map((one) => one.reason)).toEqual(["bad_amount"]);
  });

  it("Given a first job with only a phone, then the check shows it the way people write it", () => {
    const { picture } = run([HEAD, row({ Client: null, Tel: "3055550154" })]);
    expect(picture.check?.firstJobs[0]?.customer).toBe("305-555-0154");
  });

  it("Given a hidden sheet, then it is told and left out until picked", () => {
    const rows: Value[][] = [
      ["Date", "Name", "Price"],
      ["3/14/2025", "J. Chen", 220],
    ];
    const sheets = [{ ...sheet(rows, "Old"), hidden: true }, sheet(rows, "New")];
    const read = (choices: ImportChoices) =>
      importPicture({ fileName: "x", sheets, choices, facts: facts() });
    expect(read({}).picture.sheets.map((s) => [s.name, s.hidden, s.picked])).toEqual([
      ["Old", true, false],
      ["New", false, true],
    ]);
    expect(read({ sheets: ["Old"] }).picture.sheets.map((s) => s.picked)).toEqual([true, false]);
  });

  it("Given the same customer and day is in Servlex with another price, then the check says so", () => {
    const saved = [
      {
        day: "2025-03-14",
        amountCents: 15_000,
        phone: "+13055550142",
        customer: null,
        address: null,
      },
    ];
    expect(run([HEAD, row()], {}, { saved }).picture.check?.maybeTwice).toEqual([
      {
        row: 2,
        day: "2025-03-14",
        customer: "Maria Lopez",
        amountCents: 24_000,
        savedAmountCents: 15_000,
      },
    ]);
  });

  it("Given any file, then every row is a job or in the list of rows that stay out", () => {
    const { picture } = run([
      HEAD,
      row(),
      row(),
      row({ Date: null }),
      ["Total", null, null, null, 480],
      row({ Client: "Bo", Tel: null }),
    ]);
    expect((picture.check?.jobs ?? 0) + picture.leftOut.length).toBe(picture.rows);
  });
});

describe("rows that are no job", () => {
  it.each(["Total", "Monthly total", "TOTAL March 2025", "Grand total:"])(
    "Given %s beside a date, then it is a total",
    (name) => {
      expect(reasons([row({ Client: name })])).toEqual([[2, "total", null]]);
    },
  );

  it.each(["Total Car Care", "Totally Rad Motors"])(
    "Given a customer called %s, then it is a job",
    (name) => {
      expect(reasons([row({ Client: name })])).toEqual([]);
    },
  );

  it.each(["Canceled", "Cancelled by client", "canceled - no show", "Job cancelled"])(
    "Given %s, then the row stays out as canceled",
    (word) => {
      expect(reasons([row({ "Net income": word })])).toEqual([[2, "canceled", null]]);
    },
  );
});

describe("money", () => {
  const split = (over: Parameters<typeof row>[0]) => {
    const { jobs, picture } = run([HEAD, row(over)]);
    const job = jobs[0];
    return job
      ? [job.techShareCents, job.partsCents, job.partsBy, job.keptCents]
      : picture.leftOut[0]?.text;
  };

  it("Given charged 240, parts 40, tech 70 and kept 130, then it adds up; kept 150 stays out as doesn't add up", () => {
    expect(split({})).toEqual([7_000, 4_000, "business", 13_000]);
    expect(split({ "Net income": "$150" })).toBe("$240 − $40 − $70 isn’t $150");
    expect(split({ "Net income": 130.4 })).toEqual([7_000, 4_000, "business", 13_000]);
  });

  it("Given no parts in the row, then the parts are unknown, not $0", () => {
    expect(split({ Parts: null, "Net income": null })).toEqual([7_000, null, "business", 17_000]);
    expect(split({ Parts: "$0", "Net income": null })).toEqual([7_000, 0, "business", 17_000]);
  });

  it("Given parts and tech's pay above the price and no kept, then the row stays out", () => {
    expect(split({ "Technician payment": "$2,400", "Net income": null })).toBe(
      "$40 + $2400 is more than $240",
    );
  });

  it("Given three digits after a dot, then it may be thousands, so the row stays out", () => {
    expect(reasons([row(), row({ "Closing price": "1.250" })])).toEqual([
      [3, "bad_amount", "1.250"],
    ]);
  });

  it("Given a percent column, then it is never read as dollars", () => {
    const { columns } = run([
      ["Date", "Client", "Price", "Commission %", "Tech % share"],
      ["03/14/2025", "Ana", "$200", 35, 35],
    ]).picture;
    const money = ["tech_pay", "kept", "parts", "price_told", "price_charged"];
    expect(columns.slice(3).filter((one) => money.includes(one.kind))).toEqual([]);
  });

  it("Given one price over merged rows, then only the first row has it and the other says it has no price", () => {
    const copy: FileCell = { text: "200", number: 200, copied: true };
    const { picture } = importPicture({
      fileName: "x",
      sheets: [
        {
          name: "Jobs",
          rows: [
            { row: 1, cells: ["Date", "Client", "Price"].map(cell) },
            { row: 2, cells: ["03/14/2025", "Ana", 200].map(cell) },
            { row: 3, cells: [cell("03/15/2025"), cell("Ben"), copy] },
          ],
        },
      ],
      choices: {},
      facts: facts(),
    });
    expect(picture.check?.jobs).toBe(1);
    expect(picture.leftOut.map((one) => [one.row, one.reason, one.cells[2]])).toEqual([
      [3, "no_amount", ""],
    ]);
  });

  it("Given kept equals charged less tech's pay, then the parts are the tech's", () => {
    expect(split({ "Net income": "$170" })).toEqual([7_000, 4_000, "tech", 17_000]);
  });

  it("Given no tech's pay but a kept, then the tech's pay is worked out; given neither, then kept is unknown", () => {
    expect(split({ "Technician payment": null })).toEqual([7_000, 4_000, "business", 13_000]);
    expect(split({ "Technician payment": null, "Net income": null })).toEqual([
      null,
      4_000,
      "business",
      null,
    ]);
    expect(split({ "Net income": null })).toEqual([7_000, 4_000, "business", 13_000]);
  });

  it("Given costs written below zero or in brackets, then they are costs", () => {
    expect(split({ Parts: "(40.00)", "Technician payment": -70 })).toEqual([
      7_000,
      4_000,
      "business",
      13_000,
    ]);
  });

  it("Given a tech paid more than the price, then the business lost money and it still adds up", () => {
    expect(split({ "Technician payment": 250, "Net income": -50 })).toEqual([
      25_000,
      4_000,
      "business",
      -5_000,
    ]);
  });
});

describe("names", () => {
  const head = ["Date", "Name", "Price", "Job", "Tech"];
  const named = (choices?: ImportChoices) =>
    run(
      [
        head,
        ["3/14/2025", "J. Chen", 100, "lock out", "Dani"],
        ["3/15/2025", "J. Chen", 100, "Lock-out", "dani reyes"],
        ["3/16/2025", "J. Chen", 100, "car key", "Sam"],
        ["3/17/2025", "J. Chen", 100, "mailbox", null],
        ["3/18/2025", "J. Chen", 100, null, null],
      ],
      choices,
    );

  it("Given tech names and job types of the file, then each is matched to the business's own when the words agree, else kept as a name or added", () => {
    const { picture, jobs } = named();
    expect(picture.techs).toEqual([
      { name: "Dani", jobs: 1, techId: "m-dani" },
      { name: "dani reyes", jobs: 1, techId: "m-dani" },
      { name: "Sam", jobs: 1, techId: null },
    ]);
    expect(picture.jobTypes.map((one) => [one.name, one.jobs, one.jobTypeId, one.newName])).toEqual(
      [
        ["lock out", 2, "t-lockout", "Lock out"],
        ["", 1, null, "Past job"],
        ["car key", 1, "t-car", "Car key"],
        ["mailbox", 1, null, "Mailbox"],
      ],
    );
    expect(jobs.map((job) => [job.jobTypeId, job.newTypeName, job.techName])).toEqual([
      ["t-lockout", null, "Dani Reyes"],
      ["t-lockout", null, "Dani Reyes"],
      ["t-car", null, "Sam"],
      [null, "Mailbox", null],
      [null, "Past job", null],
    ]);
  });

  it("Given the person picks other ones, then those count, and an id of another business does not", () => {
    const { jobs } = named({
      techs: [
        { name: "Sam", techId: "m-mike" },
        { name: "Dani", techId: null },
      ],
      jobTypes: [
        { name: "mailbox", jobTypeId: "t-rekey" },
        { name: "lock out", jobTypeId: "t-of-others" },
      ],
    });
    expect(jobs.map((job) => [job.jobTypeId, job.techName])).toEqual([
      [null, "Dani"],
      [null, "Dani Reyes"],
      ["t-car", "Mike Tan"],
      ["t-rekey", null],
      [null, null],
    ]);
  });
});

describe("check", () => {
  it("Given a file with no problem, then the check has jobs, charged, kept, customers, jobs by month and the first jobs", () => {
    const { picture } = run(
      [
        HEAD,
        row({ Date: "04/02/2026" }),
        row(),
        row({ Client: "J. Chen", Tel: "305-555-0177", Date: "03/20/2025" }),
        row({ Client: "Lee Park", Tel: null, "Net income": null, "Technician payment": null }),
      ],
      {},
      { knownPhones: ["+13055550142"] },
    );
    expect(picture.problem).toBeNull();
    expect(picture.check).toMatchObject({
      jobs: 4,
      chargedCents: 96_000,
      keptCents: 39_000,
      keptUnknownJobs: 1,
      firstDay: "2025-03-14",
      lastDay: "2026-04-02",
      customers: 2,
      knownCustomers: 1,
      jobsWithoutPhone: 1,
      newJobTypes: ["Past job"],
      months: [
        { month: "2025-03", jobs: 3, chargedCents: 72_000 },
        { month: "2026-04", jobs: 1, chargedCents: 24_000 },
      ],
    });
    expect(picture.check?.firstJobs[0]).toEqual({
      day: "2026-04-02",
      customer: "Maria Lopez",
      jobType: "Past job",
      address: null,
      tech: null,
      amountCents: 24_000,
    });
  });

  it("Given a file where no row can come in, then the problem is no_jobs and the rows are still told", () => {
    const { picture } = run([HEAD, row({ "Net income": "$1" })]);
    expect([picture.problem?.code, picture.leftOut.length]).toEqual(["no_jobs", 1]);
  });

  it("Given a file, when the database is asked about it, then with its phones and first and last day", () => {
    expect(
      askedOf({ sheets: [sheet([HEAD, row(), row({ Date: "05/02/2025" })])], choices: {} }),
    ).toEqual({
      phones: ["+13055550142"],
      firstDay: "2025-03-14",
      lastDay: "2025-05-02",
    });
  });
});

describe("a big file", () => {
  it("Given 5,000 rows with 5,000 names, then it is read in a moment", () => {
    const rows = Array.from({ length: 5_000 }, (_, i) => [
      "03/14/2025",
      `C ${i}`,
      100,
      `Tech ${i}`,
    ]);
    const started = performance.now();
    const { picture } = run([["Date", "Client", "Price", "Technician"], ...rows], {
      columns: [{ index: 3, kind: "tech" }],
    });
    expect(performance.now() - started).toBeLessThan(3_000);
    expect(picture.columns[3]?.finding.code).toBe("too_many_kinds");
  });
});
