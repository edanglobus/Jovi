// Spec: agent-os/specs/2026-12-23-0016-web-close-job (B321): the open job stays when the list drops
// it, a try that may have closed it is remembered, and what a changed job or quote does to the form.
import { getJobMoney } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addPart,
  backLink,
  CLOSER,
  closeAnswers,
  closeButton,
  closed,
  field,
  fill,
  inPanel,
  isOff,
  omar,
  openJob,
  panel,
  pick,
  split,
  startClose,
} from "../../../test/close-job.fake";
import {
  A,
  api,
  auth,
  B,
  detailsOf,
  dialog,
  doneJob,
  failed,
  host,
  job,
  moneyPreview,
  named,
  ok,
  open,
  openButton,
  page,
  press,
  readAgain,
  renderAgain,
  rowOf,
  sections,
  sentTo,
  settle,
  setUp,
  tearDown,
  view,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const CHANGED = "This job changed. Nothing was saved from here.";
const MAYBE = "Your last try may have closed it";

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: CLOSER };
  closeAnswers();
  api.answers.previewJobCorrection = () => ok({ preview: moneyPreview() });
  api.answers.getJobMoney = () =>
    ok(
      getJobMoney.response.schema.parse({
        money: {
          amountCents: 13_000,
          paymentMethod: "cash",
          paidTo: "tech",
          techPercent: 35,
          businessPercent: 65,
          techName: "Dani",
          businessName: "Bright Home",
          partsByTechCents: 0,
          partsByBusinessCents: 0,
          techCutCents: 4_550,
          businessCutCents: 8_450,
          receiptSentAt: null,
        },
      }),
    );
  await open(<p />);
});
afterEach(tearDown);

const linda = () => omar({ customerName: "Linda Park", quotedPriceCents: 32_000 });
/** The form of Omar's arrived job, filled, in the In progress view, which drops done jobs. */
async function filledInView() {
  const row = omar();
  const other = linda();
  await openJob(<JobsPage />, row, {}, [other]);
  await press(view("In progress"));
  await press(openButton(rowOf("Omar Haddad")));
  await startClose();
  await pick("Cash");
  await wait(400);
  const leaves = () => {
    api.table = () => page([other]);
    api.answers.getJobDetail = detailsOf([{ ...row, status: "done" }, other]);
  };
  return { row, leaves };
}
async function filled(...more: ReturnType<typeof omar>[]) {
  const row = await openJob(<JobsPage />, omar(), {}, more);
  await startClose();
  await pick("Cash");
  await wait(400);
  return row;
}
const reopen = async () => {
  await press(openButton(rowOf("Omar Haddad")));
  await startClose();
};
const holdClose = () => {
  let answer: (value: unknown) => void = () => undefined;
  api.answers.closeJob = () => new Promise((resolve) => (answer = resolve));
  return async (value: unknown) => {
    answer(value);
    await settle();
  };
};
const pageBanner = () => words(host.querySelector('[role="alert"]'));

describe("a view that drops done jobs", () => {
  it('Given the In progress view, when the job is closed and leaves the list, then the panel stays with "Job closed" and its saved money', async () => {
    const { leaves } = await filledInView();
    api.answers.closeJob = (input) => {
      leaves();
      return closed(input);
    };

    await press(closeButton());

    expect(words(host)).not.toContain("Omar Haddad");
    expect(panel()).toContain("Job closed");
    expect(panel()).toContain("Omar Haddad");
    expect(panel()).toContain("Done");
    expect(sections()[0]).toBe("Money");
    expect(panel()).toContain("Cash, Dani has it");
    expect(panel()).toContain("$72.55");
  });

  it("Given that view and no right to correct an amount, when the job is closed, then its Money shows the amount the API saved", async () => {
    auth.businesses = { [A]: CLOSER.filter((one) => one !== "job.change_amount_after_close") };
    const { leaves } = await filledInView();
    api.answers.closeJob = (input) => {
      leaves();
      return closed(input);
    };

    await press(closeButton());

    expect(panel()).toContain("$130.00");
    expect(panel()).toContain("Cash");
  });

  it("Given that view and typed values, when the tech closes the job meanwhile, then the form stays with what was typed and says the job changed", async () => {
    const { leaves } = await filledInView();
    await fill("Customer paid", "150.25");
    leaves();

    await readAgain();

    expect(field("Customer paid")?.value).toBe("150.25");
    expect(panel()).toContain(CHANGED);
    expect(isOff(closeButton())).toBe(true);
  });

  it("Given that view, when the panel is closed, then the job is gone; given the list can no longer be read, then so is the open job", async () => {
    const { leaves } = await filledInView();
    leaves();
    await readAgain();
    await press(inPanel("Close"));
    const closedPanel = dialog();
    await press(openButton(rowOf("Linda Park")));
    const other = panel();
    api.table = () => failed("permission_denied");
    await readAgain();

    expect(closedPanel).toBeNull();
    expect(other).toContain("Linda Park");
    expect(dialog()).toBeNull();
  });

  it("Given the form is open, when the job can no longer be read, then it says the job changed, and Back shows none of its details", async () => {
    await filled();
    api.answers.getJobDetail = () => failed("not_found");
    await readAgain();
    const said = { text: panel(), amount: field("Customer paid")?.value };

    await press(inPanel("Back to the job"));

    expect(said.text).toContain(CHANGED);
    // The quote is the job's own amount, so it goes too (B566); a typed one stays (jobs-after-refusal).
    expect(said.amount).toBe("");
    expect(panel()).not.toContain("5 Hill Dr");
  });

  it("Given the open job, when its details answer 403 or 404, then the customer's name leaves the title and the Back label too; given a 5xx, then the name stays", async () => {
    for (const code of ["permission_denied", "no_business", "not_found", "internal_error"]) {
      const row = await openJob(<JobsPage />, omar());
      await startClose();
      api.table = () => page([]);
      api.answers.getJobDetail = () => failed(code);

      await readAgain();
      const form = panel();
      await press(backLink());

      const stays = code === "internal_error";
      expect(form.includes("Omar Haddad"), code).toBe(stays);
      expect(panel().includes("Omar Haddad"), code).toBe(stays);
      expect(panel(), code).toContain(row.jobType.name);
    }
  });
});

describe("a last try that may have closed it", () => {
  it("Given a try with no answer or a 5xx, then the job is read again", async () => {
    for (const code of ["service_unavailable", "internal_error"]) {
      api.answers.closeJob = () => failed(code);
      await filled();
      const reads = sentTo("getJobDetail").length;

      await press(closeButton());

      expect(sentTo("getJobDetail").length, code).toBeGreaterThan(reads);
    }
  });

  it.each([
    ["the panel is closed", () => press(inPanel("Close"))],
    [
      "another job is opened",
      async () => {
        await press(backLink());
        await press(openButton(rowOf("Linda Park")));
      },
    ],
  ])(
    "Given such a try, when %s and the next try finds the job changed, then it says the last try may have closed it",
    async (_name, go) => {
      api.answers.closeJob = () => failed("internal_error");
      await filled(linda());
      await press(closeButton());
      await go();
      api.answers.closeJob = () => failed("illegal_status_change");

      await reopen();
      await pick("Cash");
      await press(closeButton());

      expect(panel()).toContain(MAYBE);
      expect(panel()).not.toContain(CHANGED);
    },
  );

  it("Given a try that failed after its panel closed, when the next one finds the job changed, then it says so too, and another job does not", async () => {
    const answer = holdClose();
    await filled(linda());
    await press(closeButton());
    await press(inPanel("Close"));
    await answer(failed("service_unavailable"));
    api.answers.closeJob = () => failed("illegal_status_change");

    await press(openButton(rowOf("Linda Park")));
    await startClose();
    await pick("Cash");
    await press(closeButton());
    const other = panel();
    await press(inPanel("Back to the job"));
    await reopen();
    await pick("Cash");
    await press(closeButton());

    expect(other).toContain(CHANGED);
    expect(panel()).toContain(MAYBE);
  });

  it("Given such a try and a second one that finds the job changed after its panel closed, then the page says the last try may have closed it", async () => {
    api.answers.closeJob = () => failed("service_unavailable");
    await filled();
    await press(closeButton());
    await fill("Customer paid", "140");
    const answer = holdClose();
    await press(closeButton());
    await press(inPanel("Close"));

    await answer(failed("illegal_status_change"));

    expect(pageBanner()).toContain(MAYBE);
  });

  it("Given such a try, when the job is then closed for sure, then the words are gone", async () => {
    api.answers.closeJob = () => failed("service_unavailable");
    await filled();
    await press(closeButton());
    api.answers.closeJob = closed;
    await press(inPanel("Try again"));
    // Only a fake can bring it back to arrived: the memory of the lost try must not outlive the close.
    await readAgain();
    await startClose();
    await pick("Cash");
    api.answers.closeJob = () => failed("illegal_status_change");

    await press(closeButton());

    expect(panel()).toContain(CHANGED);
    expect(panel()).not.toContain(MAYBE);
  });

  it.each([
    ["service_unavailable", "No answer came back. Open the job to see if it closed."],
    ["internal_error", "Something went wrong. Open the job to see if it closed."],
    ["rate_limited", "Something went wrong. Open the job to close it again."],
    ["permission_denied", "You can't close this job."],
    ["illegal_status_change", CHANGED],
  ])(
    "Given a close that failed after its panel closed (%s), then the page says why in words",
    async (code, reason) => {
      const answer = holdClose();
      const row = await filled();
      await press(closeButton());
      await press(inPanel("Close"));

      await answer(failed(code));

      const title = `Couldn't close ${row.jobType.name} · #${row.number}`;
      expect(pageBanner()).toContain(title);
      expect(pageBanner()).toContain(reason);
    },
  );

  it("Given a business B job after A's lost try, then B's words are its own, and A's come back with A", async () => {
    api.answers.closeJob = () => failed("service_unavailable");
    const row = await filled();
    await press(closeButton());
    const ofB = job({ businessId: B, status: "arrived", customerName: "Linda Park" });
    api.table = () => page([ofB]);
    api.answers.getJobDetail = detailsOf([ofB]);
    auth.businesses = { [B]: CLOSER };
    await renderAgain();
    const inB = panel();
    api.table = () => page([row, doneJob()]);
    api.answers.getJobDetail = detailsOf([row]);
    api.answers.closeJob = () => failed("illegal_status_change");
    auth.businesses = { [A]: CLOSER };
    await renderAgain();
    await reopen();
    await pick("Cash");
    await press(closeButton());

    expect(inB).not.toContain(MAYBE);
    expect(panel()).toContain(MAYBE);
  });
});

describe("the amount and the quote", () => {
  it("Given an amount nobody typed in, when Edit job changes the quote, then the form has the new quote; a typed amount stays", async () => {
    const row = await filled();
    const requote = async (quotedPriceCents: number) => {
      api.answers.getJobDetail = detailsOf([row], { quotedPriceCents });
      await readAgain();
    };
    await press(backLink());
    await requote(15_000);
    await startClose();
    const untouched = { amount: field("Customer paid")?.value, button: words(closeButton()) };
    await fill("Customer paid", "99");
    await press(backLink());
    await requote(17_000);
    await startClose();

    expect(untouched).toEqual({ amount: "150.00", button: "Close job · $150.00" });
    expect(field("Customer paid")?.value).toBe("99");
  });

  it("Given a failed close, when the quote then changes an amount nobody typed in, then the old failure and its Try again are gone", async () => {
    api.answers.closeJob = () => failed("rate_limited");
    const row = await filled();
    await press(closeButton());
    const before = inPanel("Try again");
    api.answers.getJobDetail = detailsOf([row], { quotedPriceCents: 15_000 });

    await readAgain();

    expect(before).toBeDefined();
    expect(inPanel("Try again")).toBeUndefined();
  });
});

// Spec: agent-os/specs/2026-12-23-0951-owner-close-early (B521).
describe("another tech under the form", () => {
  const MIKE = { techId: "0193b6a0-7c00-7000-8000-0000000000b7", techName: "Mike" };
  const readAs = async (row: ReturnType<typeof omar>, parts: Parameters<typeof omar>[0]) => {
    const now = { ...row, ...parts };
    api.table = () => page([now]);
    api.answers.getJobDetail = detailsOf([now]);
    await readAgain();
  };
  const toMike = async (row: ReturnType<typeof omar>) => {
    await readAs(row, MIKE);
    await press(inPanel("Back to the job"));
    api.answers.previewJobClose = () => ok(split({ techPercent: 50 }));
    await startClose();
    await wait(400);
  };

  it("Given the form is open on Dani's job, when it is read as Mike's, also after it was new in between, then it says the job changed, the button is off, and Mike's name is never beside Dani's split", async () => {
    for (const between of [[], [{ status: "new", techId: null, techName: null } as const]]) {
      const row = await filled();
      const before = { off: isOff(closeButton()), said: panel() };
      for (const parts of between) await readAs(row, parts);

      await readAs(row, MIKE);
      await press(closeButton());

      expect(before.off).toBe(false);
      expect(before.said).toContain("Dani keeps");
      expect(panel()).toContain(CHANGED);
      expect(isOff(closeButton())).toBe(true);
      expect(panel()).not.toMatch(/Mike (keeps|gives|gets|has it)/);
      expect(sentTo("closeJob")).toEqual([]);
    }
  });

  it("Given the form is open on Dani's job and it is read as Mike's, when the amount or the method is changed, then no split is asked and none shows", async () => {
    const row = await filled();
    await readAs(row, MIKE);
    api.answers.previewJobClose = () => ok(split({ techPercent: 50 }));
    const asked = sentTo("previewJobClose").length;

    await fill("Customer paid", "150.25");
    await wait(400);
    await pick("Card");
    await wait(400);

    expect(field("Customer paid")?.value).toBe("150.25");
    expect(sentTo("previewJobClose").length).toBe(asked);
    expect(sections()).not.toContain("The split");
    expect(panel()).not.toMatch(/50%|Dani (keeps|gives|gets)/);
    expect(panel()).toContain(CHANGED);
  });

  it("Given a form filled for Dani, who has the money, when it opens again on Mike's job, then the amount and the business's parts stay, and the method and Dani's parts are gone", async () => {
    const row = await filled();
    await fill("Customer paid", "150.25");
    await addPart("Deadbolt", "12.00");
    await addPart("Safe", "20.00", 1, "tech");

    await toMike(row);

    expect(field("Customer paid")?.value).toBe("150.25");
    expect(panel()).toContain("Deadbolt");
    expect(panel()).not.toContain("Safe");
    expect(panel()).not.toContain("has it");
    expect(panel()).not.toContain(CHANGED);
    expect(isOff(closeButton())).toBe(true);
    await pick("Cash");
    await wait(400);
    expect(panel()).toContain("Mike keeps");
    expect(isOff(closeButton())).toBe(false);
  });

  it("Given a form filled for Dani, where the business has the money, when it opens again on Mike's job, then the method stays and the split is asked again", async () => {
    api.answers.previewJobClose = () => ok(split({ paidTo: "business" }));
    const row = await filled();
    await pick("Card");
    await wait(400);
    const asked = sentTo("previewJobClose").length;

    await toMike(row);

    expect(sentTo("previewJobClose").length).toBe(asked + 1);
    expect(panel()).toContain("50%");
    expect(isOff(closeButton())).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-23-2336-close-for-the-seen-tech (B535)
describe("a refusal because the job is another tech's now", () => {
  const MIKE = { techId: "0193b6a0-7c00-7000-8000-0000000000b7", techName: "Mike" };
  const NOBODY_NAMED = /has this job now/;
  /** The web still shows Dani; the next read of the job answers `now`. */
  const refuse = (
    route: "closeJob" | "previewJobClose",
    row: ReturnType<typeof omar>,
    now: Parameters<typeof omar>[0],
  ) => {
    api.answers[route] = () => {
      api.table = () => page([{ ...row, ...now }]);
      api.answers.getJobDetail = detailsOf([{ ...row, ...now }]);
      return failed("job_tech_changed");
    };
  };

  it('Given the web still shows Dani, when the close or the split answers 409 `job_tech_changed`, then the job is read again, the form says the job changed and "Mike has this job now.", what was typed stays and the button is off', async () => {
    const asks = {
      closeJob: () => press(closeButton()),
      previewJobClose: async () => {
        await fill("Customer paid", "150.25");
        await wait(400);
        // The read again starts when `wait` ends: its answer needs one more turn.
        await settle();
      },
    };
    for (const [route, ask] of Object.entries(asks)) {
      api.answers.previewJobClose = () => ok(split());
      const row = await filled();
      await fill("Customer paid", "150.25");
      await wait(400);
      refuse(route as keyof typeof asks, row, MIKE);
      const reads = sentTo("getJobDetail").length;
      if (route === "previewJobClose") await fill("Customer paid", "149");

      await ask();

      expect(sentTo("getJobDetail").length, route).toBeGreaterThan(reads);
      expect(panel(), route).toContain(CHANGED);
      expect(panel(), route).toContain("Mike has this job now.");
      expect(field("Customer paid")?.value, route).toBe("150.25");
      expect(isOff(closeButton()), route).toBe(true);
    }
  });

  it('Given a try with no answer, when the job then reads as Mike\'s and still open, then the form says the job changed and "Mike has this job now.", not that the last try may have closed it', async () => {
    api.answers.closeJob = () => failed("service_unavailable");
    const row = await filled();
    await press(closeButton());
    const now = { ...row, ...MIKE };
    api.table = () => page([now]);
    api.answers.getJobDetail = detailsOf([now]);

    await readAgain();

    expect(panel()).toContain(CHANGED);
    expect(panel()).toContain("Mike has this job now.");
    expect(panel()).not.toContain(MAYBE);
    expect(isOff(closeButton())).toBe(true);
  });

  it('Given the new tech has no name, then it says "Another tech has this job now."; given the job is new or done by then, then it names nobody', async () => {
    const saidAfter = async (now: Parameters<typeof omar>[0]) => {
      const row = await filled();
      refuse("closeJob", row, now);
      await press(closeButton());
      return panel();
    };

    const noName = await saidAfter({ ...MIKE, techName: null });
    const taken = await saidAfter({ status: "new", techId: null, techName: null });
    const done = await saidAfter({ ...MIKE, status: "done" });

    expect(noName).toContain(CHANGED);
    expect(noName).toContain("Another tech has this job now.");
    for (const said of [taken, done]) {
      expect(said).toContain(CHANGED);
      expect(said).not.toMatch(NOBODY_NAMED);
    }
  });

  it("Given that refusal, when the form is opened again and sent, then it sends Mike's id with a new key", async () => {
    const row = await filled();
    refuse("closeJob", row, MIKE);
    await press(closeButton());
    api.answers.closeJob = closed;

    await press(inPanel("Back to the job"));
    await startClose();
    await pick("Cash");
    await wait(400);
    await press(closeButton());

    const [first, second] = sentTo("closeJob").map(
      ({ input }) => input as unknown as { body: unknown; idempotencyKey: string },
    );
    expect(second?.body).toMatchObject({ techId: MIKE.techId });
    expect(second?.idempotencyKey).toEqual(expect.any(String));
    expect(second?.idempotencyKey).not.toBe(first?.idempotencyKey);
  });
});

describe("the parts question", () => {
  it("Given the parts question is open, when the job is read as done, then Close anyway is off and the question says why", async () => {
    const row = await filled();
    await addPart("Safe", "200.00", 1, "tech");
    await press(closeButton());
    const question = () =>
      [...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')].find(
        (one) => words(one).includes("Are you sure?"),
      ) ?? document.body;
    const before = isOff(named(question(), "Close anyway"));
    api.answers.getJobDetail = detailsOf([row], { status: "done" });

    await readAgain();

    expect(before).toBe(false);
    expect(isOff(named(question(), "Close anyway"))).toBe(true);
    expect(words(question())).toContain(CHANGED);
  });

  const YES = { amountCents: 13_000, confirmPartsAboveAmount: true };
  const sent = () => sentTo("closeJob").map(({ input }) => input.body);
  /** Close anyway on its way while the job is read with this quote; it fails, and Try again is pressed. */
  const sendAnyway = async (quotedPriceCents: number) => {
    const row = await filled();
    await addPart("Safe", "200.00", 1, "tech");
    await press(closeButton());
    const answer = holdClose();
    api.sent.length = 0;
    await press(named(document.body, "Close anyway"));
    api.answers.getJobDetail = detailsOf([row], { quotedPriceCents });
    await readAgain();
    await answer(failed("rate_limited"));
    await press(inPanel("Try again"));
  };

  it("Given Close anyway is on its way, when it fails, then Try again sends the same yes", async () => {
    await sendAnyway(13_000);

    expect(sent()).toMatchObject([YES, YES]);
  });

  it("Given Close anyway is on its way and the quote changed the amount meanwhile, when it fails, then Try again asks again and sends nothing", async () => {
    await sendAnyway(15_000);

    expect(sent()).toMatchObject([YES]);
    expect(words(document.body)).toContain("Are you sure?");
  });
});

describe("the split of a job that changed, and offline", () => {
  it("Given the preview answers 404 or 409, then the job is read again and the split says it changed", async () => {
    for (const code of ["illegal_status_change", "not_found"]) {
      api.answers.previewJobClose = () => failed(code);
      await openJob(<JobsPage />, omar());
      await startClose();
      const reads = sentTo("getJobDetail").length;

      await pick("Cash");
      await wait(400);

      expect(panel(), code).toContain(CHANGED);
      expect(panel(), code).not.toContain("The split couldn't load");
      expect(isOff(closeButton()), code).toBe(true);
      expect(sentTo("getJobDetail").length, code).toBe(reads + 1);
    }
  });

  it("Given no connection, then the split says so with Try again, and the job can still be closed", async () => {
    api.answers.previewJobClose = () => failed("service_unavailable");
    await filled();
    const off = isOff(closeButton());
    const said = panel();
    api.answers.previewJobClose = () => ok(split());

    await press(inPanel("Try again"));
    await wait(400);

    expect(said).toContain("No connection, so the split can't show.");
    expect(off).toBe(false);
    expect(panel()).toContain("$53.31");
  });
});

describe("a split below zero", () => {
  it("Given a share below zero, then the words say who pays whom and no line has a minus", async () => {
    const seen: string[] = [];
    const cases = [
      ["Cash", { paidTo: "tech", businessShareCents: -2_000 }],
      ["Cash", { paidTo: "tech", techShareCents: -700, techCutCents: -700, techPartsCents: 0 }],
      ["Card", { paidTo: "business", techShareCents: -700 }],
      ["Card", { paidTo: "business", businessShareCents: -2_000, techCutCents: -2_450 }],
    ] as const;
    await openJob(<JobsPage />, omar());
    await startClose();
    for (const [method, parts] of cases) {
      api.answers.previewJobClose = () => ok(split(parts));
      await fill("Customer paid", String(100 + seen.length));
      await pick(method);
      await wait(400);
      seen.push(panel());
    }

    expect(seen[0]).toMatch(/You give Dani ?\$20\.00/);
    expect(seen[1]).toMatch(/Dani pays on top ?\$7\.00/);
    expect(seen[1]).toContain("Dani pays 35% of the loss: $7.00");
    expect(seen[2]).toMatch(/Dani gives you ?\$7\.00/);
    expect(seen[3]).toMatch(/You pay on top ?\$20\.00/);
    expect(seen[3]).toContain("Dani gets $12.00 back for parts, less 35% of the loss: $24.50");
    expect(seen.join()).not.toMatch(/[-−]\$/);
  });
});

describe("the parts lines", () => {
  it("Given a typed part, then its name takes what the contract takes", async () => {
    await filled();
    await addPart("Deadbolt", "12.00");
    await press(inPanel("Add a part"));

    expect(field("Part name")?.maxLength).toBe(100);
  });
});
