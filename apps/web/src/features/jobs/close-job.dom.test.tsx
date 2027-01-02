// Spec: agent-os/specs/2026-12-23-0016-web-close-job (B321): opening the form, amount, method, parts
// and the split. The whole page in happy-dom; markup assumptions are in test/close-job.fake.tsx.
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addPart,
  backLink,
  CLOSER,
  COST,
  closeAnswers,
  closeButton,
  field,
  fill,
  inPanel,
  isOff,
  lastNamed,
  omar,
  openJob,
  openParts,
  PARTS_ROW,
  panel,
  pick,
  picked,
  radio,
  radioNames,
  rowButton,
  split,
  startClose,
  typeInto,
} from "../../../test/close-job.fake";
import {
  A,
  api,
  auth,
  B,
  detailsOf,
  dialog,
  footerButtons,
  job,
  ok,
  open,
  openButton,
  openOnce,
  page,
  press,
  renderAgain,
  rowOf,
  sentTo,
  setUp,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

beforeAll(() => openOnce(<JobsPage />));
beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: CLOSER };
  closeAnswers();
  await open(<p />);
});
afterEach(tearDown);

/** Opens Omar's arrived job and its close form. */
async function openForm(parts: Parameters<typeof omar>[0] = {}) {
  const row = await openJob(<JobsPage />, omar(parts));
  await startClose();
  return row;
}
const amount = () => field("Price")?.value;
const previews = () => sentTo("previewJobClose").map(({ input }) => input.body ?? {});
const lastPreview = () => previews().at(-1);
describe("opening the form", () => {
  it("Given an `arrived` job and `job.close`, then the main button is Close the job, with Edit job and Cancel job", async () => {
    await openJob(<JobsPage />, omar());

    expect(footerButtons()).toEqual(["Cancel job", "Edit job", "Close the job"]);
  });

  // Spec: agent-os/specs/2026-12-23-0951-owner-close-early (B521).
  it.each(["accepted", "on_the_way"] as const)(
    "Given an accepted or on the way job, `job.close` and `job.view_all`, then Close the job shows and opens the form with its split (%s)",
    async (status) => {
      await openJob(<JobsPage />, omar({ status }));
      const buttons = footerButtons();
      await startClose();
      await pick("Cash");
      await wait(400);

      expect(buttons).toEqual(["Cancel job", "Edit job", "Close the job"]);
      expect(panel()).toContain("Dani keeps");
      expect(isOff(closeButton())).toBe(false);
    },
  );

  it("Given Close the job is pressed, then the form opens in the same panel, dimmed, with a Back link to the job, and nothing is sent but the preview", async () => {
    const row = await openJob(<JobsPage />, omar());
    api.sent.length = 0;

    await startClose();
    await pick("Cash");
    await wait(400);

    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(dialog()?.getAttribute("aria-modal")).toBe("true");
    expect(words(dialog()?.querySelector("h2"))).toBe("Close the job");
    expect(words(backLink())).toBe(`Omar Haddad #${row.number}`);
    const writes = api.sent.filter(({ method }) => method !== "get").map(({ id }) => id);
    expect(writes).toEqual(["previewJobClose"]);
  });

  it.each<[string, () => Promise<unknown>]>([
    ["Back", () => press(backLink())],
    ["Cancel", () => press(inPanel("Cancel"))],
  ])(
    "Given typed values, when %s is pressed and the form opens again, then they are all still there",
    async (_way, leave) => {
      await openForm();
      await fill("Price", "150.25");
      await pick("Zelle");
      await pick("Bright Home has it");
      await addPart("Deadbolt", "12.00", 1, "tech");

      await leave();
      await startClose();

      expect(amount()).toBe("150.25");
      expect(picked().filter((name) => /Zelle|has it/.test(name))).toEqual([
        "Zelle",
        "Bright Home has it",
      ]);
      expect(panel()).toContain("1 part, $12.00");
    },
  );

  it("Given typed values, when the dimmed page is clicked, then the form and the values stay", async () => {
    await openForm();
    await fill("Price", "150.25");
    await pick("Card");
    const dimmed = document.querySelector<HTMLElement>('[class*="bg-text-primary/40"]');

    act(() => {
      for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
        dimmed?.dispatchEvent(new MouseEvent(type, { bubbles: true }));
      }
    });
    await wait(400);

    expect(dimmed).not.toBeNull();
    expect(amount()).toBe("150.25");
    expect(picked()).toContain("Card");
  });

  it("Given typed values, when another job is opened, then its form starts clean, and so does the first one's after it", async () => {
    const linda = omar({ customerName: "Linda Park", quotedPriceCents: 32_000 });
    await openJob(<JobsPage />, omar(), {}, [linda]);
    await startClose();
    await fill("Price", "99");
    await pick("Cash");

    await press(backLink());
    await press(openButton(rowOf("Linda Park")));
    await startClose();
    const other = { amount: amount(), picked: picked() };
    await press(backLink());
    await press(openButton(rowOf("Omar Haddad")));
    await startClose();

    expect(other).toEqual({ amount: "320.00", picked: [] });
    expect({ amount: amount(), picked: picked() }).toEqual({ amount: "130.00", picked: [] });
  });

  it("Given typed values, when another business is opened, then its form starts clean", async () => {
    await openJob(<JobsPage />, omar());
    await startClose();
    await fill("Price", "99");
    const ofB = omar({ businessId: B, quotedPriceCents: 4_000 });
    api.table = () => page([ofB]);
    api.answers.getJobDetail = detailsOf([ofB]);
    auth.businesses = { [B]: CLOSER };

    await renderAgain();
    await press(openButton(rowOf("Omar Haddad")));
    await startClose();

    expect({ amount: amount(), picked: picked() }).toEqual({ amount: "40.00", picked: [] });
  });
});

describe("amount, method and who has the money", () => {
  it('Given a quote of $130.00, then Price starts at 130.00 with "Same as the quote", and the hint goes once it differs', async () => {
    await openForm();
    const start = { amount: amount(), hint: panel().includes("Same as the quote") };

    await fill("Price", "131");

    expect(start).toEqual({ amount: "130.00", hint: true });
    expect(panel()).not.toContain("Same as the quote");
  });

  it("Given no quote, then Price is empty and the main button is off", async () => {
    await openForm({ quotedPriceCents: null });

    await pick("Cash");

    expect(amount()).toBe("");
    expect(isOff(closeButton())).toBe(true);
  });

  it('Given "1,250.50", then 125050 cents are sent; given text that is not money or is over the limit, then the field says so and the button is off', async () => {
    await openForm();
    await pick("Cash");
    const seen = [];
    for (const text of ["12,50", "abc", "1.234", "100000.01", ""]) {
      await fill("Price", text);
      seen.push({
        invalid: field("Price")?.getAttribute("aria-invalid") === "true",
        off: isOff(closeButton()),
      });
    }

    await fill("Price", "1,250.50");
    await wait(400);
    const preview = lastPreview()?.amountCents;
    await press(closeButton());

    const bad = { invalid: true, off: true };
    expect(seen.slice(0, 4)).toEqual([bad, bad, bad, bad]);
    expect(seen[4]?.off).toBe(true);
    expect(preview).toBe(125_050);
    expect(sentTo("closeJob")[0]?.input.body?.amountCents).toBe(125_050);
  });

  it("Given $0, then the job can be closed", async () => {
    await openForm();
    await fill("Price", "0");
    await pick("Cash");

    await press(closeButton());

    expect(sentTo("closeJob")[0]?.input.body?.amountCents).toBe(0);
  });

  it("Given no method, then the button is off and Who has the money is not shown", async () => {
    await openForm();

    expect(picked()).toEqual([]);
    expect(isOff(closeButton())).toBe(true);
    expect(panel()).not.toContain("Who has the money?");
    expect(radio("Dani has it")).toBeUndefined();
  });

  // One test per method: each draws the whole page (B516).
  it.each([
    ["Cash", "the tech", "Dani has it"],
    ["Check", "the tech", "Dani has it"],
    ["Zelle", "the tech", "Dani has it"],
    ["Venmo", "the tech", "Dani has it"],
    ["Card", "the business", "Bright Home has it"],
  ])("Given %s, then the money starts on %s", async (method, _who, has) => {
    await openForm();
    await pick(method);

    expect(picked().find((name) => name.endsWith("has it"))).toBe(has);
  });

  it("Given who has the money was picked by hand, when the method changes, then the pick stays", async () => {
    await openForm();
    await pick("Cash");
    await pick("Bright Home has it");

    await pick("Zelle");

    expect(picked()).toContain("Bright Home has it");
    expect(picked()).not.toContain("Dani has it");
  });

  it("Given the ways to pay, then all six show at once in the phone's order, with no Other", async () => {
    await openForm();
    expect(radioNames()).toEqual(["Cash", "Card", "Zelle", "Venmo", "Check", "Not paid yet"]);
  });
});

describe("parts", () => {
  it("Given a part with a name, a price for one, a count and who paid, when it is added, then the row counts it, and the preview and the close send its whole line cost", async () => {
    await openForm();
    await pick("Cash");

    await addPart("Deadbolt", "6.40", 3, "tech");
    await wait(400);
    const row = panel();
    await press(closeButton());

    const line = { name: "Deadbolt", quantity: 3, costCents: 1_920, paidBy: "tech" };
    expect(row).toContain("1 part, $19.20");
    expect(lastPreview()?.parts).toEqual([line]);
    expect(sentTo("closeJob")[0]?.input.body?.parts).toEqual([line]);
  });

  it("Given parts, when a count changes or a part is removed, then the total and the split follow", async () => {
    await openForm();
    await pick("Cash");
    await addPart("Deadbolt", "6.40");
    await addPart("Strike plate", "2.00");
    const costs = () =>
      ((lastPreview()?.parts ?? []) as { costCents: number }[]).map((part) => part.costCents);

    await press(lastNamed("One more"));
    await wait(400);
    const more = { text: panel().includes("2 parts, $10.40"), costs: costs() };
    await press(lastNamed("Remove"));
    await wait(400);

    expect(more).toEqual({ text: true, costs: [640, 400] });
    expect(panel()).toContain("1 part, $6.40");
    expect(costs()).toEqual([640]);
  });

  it('Given only parts Dani paid for, then the row reads "Parts Dani paid for"; given a part the business paid, then "Parts"', async () => {
    await openForm();
    await addPart("Deadbolt", "6.40", 1, "tech");
    const onlyTech = panel();

    await addPart("Strike plate", "2.00", 1, "business");

    expect(onlyTech).toContain("Parts Dani paid for");
    expect(panel()).not.toContain("Parts Dani paid for");
    expect(rowButton(PARTS_ROW)).toBeDefined();
  });

  it("Given a part with no name, no price or a line over the limit, then it is not added", async () => {
    await openForm();
    await pick("Cash");
    await openParts();
    await press(inPanel("Add a part"));
    const tries = [
      ["  ", "6.40"],
      ["Deadbolt", ""],
      ["Deadbolt", "0"],
      ["Safe", "100000.01"],
    ] as const;

    for (const [name, price] of tries) {
      await fill("Part name", name);
      await fill(COST, price);
      await press(inPanel("Add to this job"));
    }
    await wait(400);

    expect(panel()).not.toMatch(/\d parts? ·/);
    expect(lastPreview()?.parts ?? []).toEqual([]);
  });
});

// Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices (B1011)
describe("a service fee and a part's price for the customer", () => {
  it("Given both are typed, then the customer's lines show, the split asks with all of it, and the cost is in none of the lines", async () => {
    await openForm();
    await fill("Price", "135");
    await fill("Service fee (optional)", "49");
    await pick("Card");
    await openParts();
    await press(inPanel("Add a part"));
    await fill("Part name", "Deadbolt");
    await fill(COST, "40");
    await fill("Omar pays for one", "75");
    const seen = panel();
    await press(inPanel("Add to this job"));
    await wait(400);

    expect(seen).toContain("Omar sees only the $75.");
    expect(lastPreview()).toMatchObject({
      amountCents: 25900,
      parts: [{ name: "Deadbolt", costCents: 4000, customerCents: 7500 }],
    });
    expect(panel()).toMatch(/Service fee\s*\$49\.00\s*Deadbolt\s*\$75\.00/);
    expect(panel()).toContain("The customer never sees this.");
    await press(closeButton());
    expect(sentTo("closeJob")[0]?.input.body).toMatchObject({
      amountCents: 25900,
      serviceFeeCents: 4900,
    });
  });

  it("Given a customer's price that is no price, then the part is not added and it says why", async () => {
    await openForm();
    await openParts();
    await press(inPanel("Add a part"));
    await fill("Part name", "Deadbolt");
    await fill(COST, "40");
    await fill("Omar pays for one", "0");
    await press(inPanel("Add to this job"));

    expect(panel()).toContain("Type a price like 75.00, or leave it empty");
    expect(inPanel("Add to this job")).toBeDefined();
  });
});

describe("a part typed but not added", () => {
  it("Given a part typed but not added, when Close job is pressed, then nothing is sent and the form says to add or clear it", async () => {
    await openForm();
    await pick("Cash");
    await openParts();
    await press(inPanel("Add a part"));
    await press(inPanel("Add to this job"));
    await fill("Part name", "Deadbolt");
    await fill(COST, "12");
    const typed = panel();
    // What one cost, and what the customer pays for it, are two fields (B1007, B1011).
    expect(typed).toContain("Omar never sees the cost.");

    await press(closeButton());
    const said = { text: panel(), sent: sentTo("closeJob").length };
    await press(inPanel("Clear"));
    await press(closeButton());

    // The words about what is missing went once something was typed.
    expect(typed).not.toMatch(/Type the part's name|Type a price|most parts/);
    expect(said.text).toContain("A part isn't added yet");
    expect(said.sent).toBe(0);
    expect(sentTo("closeJob")[0]?.input.body?.parts).toEqual([]);
  });
});

describe("the split", () => {
  const value = (label: string) =>
    [...(dialog()?.querySelectorAll("li, div, p, dt") ?? [])]
      .filter((one) => words(one).startsWith(label) && words(one).includes("$"))
      .at(-1);
  const isGreen = (label: string) => value(label)?.outerHTML.includes("money-positive") === true;

  it("Given an amount and a method, then the split is asked 300 ms after the last change and shows the API's numbers", async () => {
    const row = await openForm();
    await pick("Cash");
    await wait(400);
    api.sent.length = 0;

    typeInto("Price", "140");
    await wait(200);
    typeInto("Price", "150");
    await wait(299);
    const early = previews().length;
    await wait(1);
    await wait(50);

    expect(early).toBe(0);
    expect(previews()).toEqual([
      {
        businessId: A,
        amountCents: 15_000,
        parts: [],
        paymentMethod: "cash",
        paidTo: "tech",
        taxBasisPoints: null,
        techId: row.techId,
      },
    ]);
    expect(panel()).toContain("$53.31");
    expect(panel()).toContain("$76.11");
  });

  it('Given the tech has the money, then it reads "Dani keeps" and "Dani owes you"; given the business, "You owe Dani" and "You keep"', async () => {
    api.answers.previewJobClose = () => ok(split({ techPartsCents: 0, partsCents: 0 }));
    await openForm();
    await pick("Cash");
    await wait(400);
    const tech = panel();

    api.answers.previewJobClose = () =>
      ok(split({ paidTo: "business", techPartsCents: 0, partsCents: 0 }));
    await pick("Card");
    await wait(400);

    expect(tech).toContain("Dani keeps");
    expect(tech).toContain("Dani owes you");
    expect(tech).not.toContain("You keep");
    expect(panel()).toContain("You owe Dani");
    expect(panel()).toContain("You keep");
    expect(panel()).not.toContain("Dani keeps");
  });

  // Spec: agent-os/specs/2026-12-25-2300-owner-no-split (B641)
  it("Given an owner's own job, then one line says it all goes to the business, and no line is between them and the business", async () => {
    api.answers.previewJobClose = () =>
      ok(
        split({
          paidTo: "business",
          partsCents: 1_900,
          techPartsCents: 0,
          techPercent: 0,
          techCutCents: 0,
          techShareCents: 0,
          businessShareCents: 14_000,
          balanceChangeCents: 0,
        }),
      );
    await openForm();
    await pick("Cash");
    await wait(400);

    expect(panel()).toMatch(/Goes to your business\s?\$140\.00/);
    expect(panel()).toContain("No split: all of it goes to the business.");
    expect(panel()).not.toMatch(/You (give|keep)|Dani (keeps|gives|gets)/);
  });

  // Spec: agent-os/specs/2026-12-27-1800-qa-round (B889)
  it("Given an owner's own job, then nobody is asked who has the money or who paid for a part; on a tech's job both are asked", async () => {
    const row = await openForm();
    await pick("Cash");
    await openParts();
    await press(inPanel("Add a part"));
    const asked = panel();
    auth.userId = row.techId;
    await press(backLink());
    await startClose();

    expect(asked).toContain("Who has the money");
    expect(asked).toContain("Who paid for it");
    expect(panel()).toContain("How");
    expect(panel()).not.toMatch(/Who has the money|Who paid for it/);
  });

  it('Given the business has the money and paid for a part, then the last line is "Your share with your parts back", not "You keep"', async () => {
    api.answers.previewJobClose = () =>
      ok(split({ paidTo: "business", partsCents: 1_900, techPartsCents: 0 }));
    await openForm();
    await pick("Card");

    await addPart("Strike plate", "19.00", 1, "business");
    await wait(400);

    expect(panel()).toContain("Your share with your parts back");
    expect(panel()).toContain("$76.11");
    expect(panel()).not.toContain("You keep");
  });

  it("Given a change after a split showed, then the old numbers go at once, and a late answer for the old values is dropped", async () => {
    await openForm();
    await pick("Cash");
    await wait(400);
    const shownFirst = panel().includes("$53.31");
    const answers: ((value: unknown) => void)[] = [];
    api.answers.previewJobClose = () => new Promise((resolve) => answers.push(resolve));

    typeInto("Price", "140");
    const atOnce = panel();
    await wait(400);
    typeInto("Price", "150");
    await wait(400);
    answers[1]?.(ok(split({ techShareCents: 6_222 })));
    answers[0]?.(ok(split({ techShareCents: 5_999 })));
    await wait(50);

    expect(shownFirst).toBe(true);
    expect(atOnce).not.toContain("$53.31");
    expect(panel()).toContain("$62.22");
    expect(panel()).not.toContain("$59.99");
  });

  it("Given the business loses money on the job, then its line is not green", async () => {
    await openForm();
    await pick("Cash");
    await wait(400);
    const gain = isGreen("Dani owes you");

    api.answers.previewJobClose = () => ok(split({ businessShareCents: -2_000 }));
    await fill("Price", "5");
    await wait(400);

    expect(gain).toBe(true);
    expect(value("You owe Dani")).toBeDefined();
    expect(isGreen("You owe Dani")).toBe(false);
  });

  it("Given the preview fails, then the split says so with Try again, and the job can still be closed", async () => {
    api.answers.previewJobClose = () => ({ ok: false, error: { code: "internal_error" } });
    await openForm();
    await pick("Cash");
    await wait(400);
    const failed = { text: panel(), retry: inPanel("Try again"), off: isOff(closeButton()) };
    api.answers.previewJobClose = () => ok(split());

    await press(inPanel("Try again"));
    await wait(400);

    expect(failed.retry).toBeDefined();
    expect(failed.text).toMatch(/split/i);
    expect(failed.off).toBe(false);
    expect(panel()).toContain("$53.31");
  });
});

describe("permissions", () => {
  it("Given no `job.close`, then there is no Close the job", async () => {
    await openJob(<JobsPage />, omar());
    const withIt = footerButtons();
    auth.businesses = { [A]: CLOSER.filter((one) => one !== "job.close") };

    await openJob(<JobsPage />, omar());

    expect(withIt).toContain("Close the job");
    expect(footerButtons()).toEqual(["Cancel job", "Edit job"]);
  });

  it("Given business A's job with the form open, when the business changes to B, then the form is gone and nothing of A is sent", async () => {
    await openForm();
    await fill("Price", "99");
    await pick("Cash");
    api.table = () => page([job({ businessId: B, customerName: "Linda Park" })]);
    auth.businesses = { [B]: CLOSER };
    api.sent.length = 0;

    await renderAgain();
    await wait(400);

    expect(dialog()).toBeNull();
    expect(api.sent.filter(({ input }) => JSON.stringify(input).includes(A))).toEqual([]);
  });
});
