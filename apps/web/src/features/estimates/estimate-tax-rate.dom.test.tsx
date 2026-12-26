// A new estimate starts with the business's saved tax rate (B487).
// Spec: agent-os/specs/2026-12-24-0350-saved-tax-rate. Markup assumed in test/estimate-page.fake.tsx.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  button,
  client,
  estimate,
  failed,
  field,
  fields,
  fillItem,
  held,
  inCheck,
  link,
  OWNER,
  ok,
  open,
  path,
  press,
  sentTo,
  server,
  settle,
  setUp,
  shown,
  signedIn,
  tearDown,
  type,
  values,
} from "../../../test/estimate-page.fake";
import { EstimatePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/estimate-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);

const answerRate = (taxBasisPoints: number | null = null) => {
  server.answers.getBusinessTaxRate = () => ok({ taxBasisPoints });
};
const asks = () => sentTo("getBusinessTaxRate").length;
const created = () => sentTo("createEstimate").map((one) => one.body?.taxBasisPoints);
const saveIsOff = () => button("Save draft")?.disabled;
const readEverything = async () => {
  await act(async () => {
    await client.invalidateQueries();
  });
  await settle();
};

beforeEach(() => {
  setUp();
  signedIn({ businesses: { [A]: [...OWNER, "business.manage"] } });
  answerRate(825);
});
afterEach(tearDown);

describe("a new estimate starts with the saved tax rate (B487)", () => {
  it('Given a rate of 825 and an open job with no estimate, when the page opens, then Tax reads "8.25%", Save draft is off, and following a link asks nothing', async () => {
    await open(EstimatePage);

    expect(values("taxPercent")).toEqual(["8.25%"]);
    expect(saveIsOff()).toBe(true);
    await press(link("Jobs"));
    expect(inCheck("Leave without saving")).toBeUndefined();
    expect(path()).toBe("/jobs");
  });

  it("Given the filled in rate, when an item is typed and Save draft is pressed, then `createEstimate` is sent with `taxBasisPoints` 825 and the page shows the API's totals", async () => {
    await open(EstimatePage);
    await fillItem("Rekey cylinder", "2", "45");

    await press(button("Save draft"));

    expect(created()).toEqual([825]);
    expect(shown()).toContain("$97.43");
  });

  it('Given the filled in rate, when Tax is changed to "5" or emptied, then the create sends 500 or 0', async () => {
    for (const [typed, points] of [
      ["5", 500],
      ["", 0],
    ] as const) {
      server.estimates = [];
      server.sent = [];
      await open(EstimatePage);
      expect(values("taxPercent")).toEqual(["8.25%"]);
      await fillItem("Rekey cylinder", "2", "45");
      await type("taxPercent", typed);

      await press(button("Save draft"));

      expect(created()).toEqual([points]);
    }
  });

  it("Given something typed and then put back to how the form started, then nothing is unsaved", async () => {
    await open(EstimatePage);
    await type("taxPercent", "5");
    await type("note", "x");
    expect(saveIsOff()).toBe(false);

    await type("note", "");
    await type("taxPercent", "8.25%");

    expect(saveIsOff()).toBe(true);
    await press(link("Jobs"));
    expect(inCheck("Leave without saving")).toBeUndefined();
    expect(path()).toBe("/jobs");
  });

  it("Given no rate, when the page opens, then Tax is empty and a save sends 0, as before", async () => {
    answerRate();
    await open(EstimatePage);
    expect(asks()).toBe(1);
    expect(values("taxPercent")).toEqual([""]);
    await fillItem("Rekey cylinder", "2", "45");

    await press(button("Save draft"));

    expect(created()).toEqual([0]);
  });

  it("Given a rate of 825 and a draft with 0 or 700, when the page opens, then Tax reads the draft's own rate and the business isn't asked for its rate; the same for a new version", async () => {
    for (const [points, text] of [
      [0, "0%"],
      [700, "7%"],
    ] as const) {
      server.estimates = [estimate({ taxBasisPoints: points })];
      await open(EstimatePage);
      expect(values("taxPercent")).toEqual([text]);
    }
    server.estimates = [estimate({ status: "sent", taxBasisPoints: 700 })];
    await open(EstimatePage);
    await press(button("Make a new version"));
    expect(values("taxPercent")).toEqual(["7%"]);
    expect(asks()).toBe(0);

    // A new one does ask, so the page does read the rate.
    server.estimates = [];
    await open(EstimatePage);

    expect(asks()).toBe(1);
  });

  it("Given a job with its own rate, also 0, when the page opens, then a new estimate starts with it and the business isn't asked (B719)", async () => {
    for (const [points, text] of [
      [500, "5%"],
      [0, "0%"],
    ] as const) {
      server.jobTaxBasisPoints = points;
      await open(EstimatePage);
      expect(values("taxPercent")).toEqual([text]);
    }
    expect(asks()).toBe(0);
  });

  it("Given a done or canceled job with no estimate, when the page opens, then the business isn't asked for its rate", async () => {
    for (const status of ["done", "canceled"] as const) {
      server.jobStatus = status;
      await open(EstimatePage);
    }
    expect(asks()).toBe(0);

    // An open one does ask.
    server.jobStatus = "accepted";
    await open(EstimatePage);

    expect(asks()).toBe(1);
  });

  it("Given the rate is still loading, when the page opens, then it shows loading and no form", async () => {
    const rate = held();
    server.answers.getBusinessTaxRate = rate.answer;

    await open(EstimatePage);

    expect(shown()).toContain("Loading the estimate");
    expect(fields("taxPercent")).toEqual([]);
    rate.release(ok({ taxBasisPoints: 825 }));
    await settle();
    expect(values("taxPercent")).toEqual(["8.25%"]);
  });

  it("Given the rate can't be read, when the page opens, then it says the estimate couldn't load, and Try again reads the rate again and shows the form with it", async () => {
    server.answers.getBusinessTaxRate = () => failed(503, "database_busy");
    await open(EstimatePage);
    expect(shown()).toContain("Couldn't load the estimate");
    expect(fields("taxPercent")).toEqual([]);
    answerRate(825);

    await press(button("Try again"));

    expect(asks()).toBe(2);
    expect(values("taxPercent")).toEqual(["8.25%"]);
  });

  it("Given typed text, when the rate is read again and is another one, or that read fails, then the typed text and Tax stay", async () => {
    await open(EstimatePage);
    await type("text", "My line");

    for (const answer of [() => ok({ taxBasisPoints: 700 }), () => failed(503, "database_busy")]) {
      server.answers.getBusinessTaxRate = answer;
      const before = asks();

      await readEverything();

      expect(asks()).toBeGreaterThan(before);
      expect(values("text")).toEqual(["My line"]);
      expect(field("taxPercent").value).toBe("8.25%");
    }
  });

  it("Given a typed note, when another rate is read and the note is taken out again, then Tax reads the new rate and nothing is unsaved", async () => {
    await open(EstimatePage);
    await type("note", "x");
    answerRate(700);
    await readEverything();
    expect(values("taxPercent")).toEqual(["8.25%"]);

    await type("note", "");

    expect(values("taxPercent")).toEqual(["7%"]);
    expect(saveIsOff()).toBe(true);
  });

  it("Given a person without `business.manage` who may build estimates, or a 403 on the read, when a new estimate opens, then Tax is empty and the form works; without the right the rate isn't asked for", async () => {
    const buildOne = async () => {
      server.estimates = [];
      server.sent = [];
      await open(EstimatePage);
      expect(values("taxPercent")).toEqual([""]);
      await fillItem("Rekey cylinder", "2", "45");
      await press(button("Save draft"));
      expect(created()).toEqual([0]);
    };
    signedIn({ businesses: { [A]: OWNER } });
    await buildOne();
    expect(asks()).toBe(0);

    signedIn({ businesses: { [A]: [...OWNER, "business.manage"] } });
    server.answers.getBusinessTaxRate = () => failed(403, "permission_denied");
    await buildOne();

    expect(asks()).toBe(1);
  });
});
