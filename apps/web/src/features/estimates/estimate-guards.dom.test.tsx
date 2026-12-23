// Spec: agent-os/specs/2026-12-22-2307-estimate-screens (B334 part 1), "Changed meanwhile", "Offline and unsaved changes" and "Permissions".
// The page on a test router with the real AuthGate; markup assumed in test/estimate-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  B,
  button,
  check,
  client,
  estimate,
  estimateUrl,
  failed,
  go,
  goBack,
  goOffline,
  goOnline,
  held,
  host,
  inCheck,
  link,
  newest,
  OWNER,
  ok,
  open,
  path,
  pickWay,
  press,
  readAgain,
  reads,
  SENDING,
  savedByAnother,
  sentTo,
  server,
  settle,
  setUp,
  shown,
  signedIn,
  tearDown,
  type,
  values,
  words,
  writes,
} from "../../../test/estimate-page.fake";
import { JobsPage } from "../jobs";
import { EstimatePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/estimate-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);

beforeEach(setUp);
afterEach(tearDown);

const draft = async () => {
  server.estimates = [estimate()];
  await open(EstimatePage);
};
/** The browser asks before closing when the event's default is prevented. */
const browserAsks = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};
const estimateAsks = () => server.sent.filter((one) => /Estimate/.test(one.id));

describe("changed meanwhile", () => {
  it("Given another person saved the draft after the page read it, when the owner saves or marks it as sent, then nothing is written, a banner says it changed, the typed text stays, and Show the saved one loads it", async () => {
    for (const action of ["Save draft", "Send by email"]) {
      server.sent = [];
      await draft();
      await type("note", "My words");
      savedByAnother();

      await press(button(action));

      expect(writes()).toEqual([]);
      expect(check()).toBeNull();
      expect(shown()).toMatch(/changed since you opened it/i);
      expect(values("note")).toEqual(["My words"]);
      await press(button("Show the saved one"));
      expect(values("text")).toEqual(["Their line"]);
    }
  });

  it("Given 409 total_changed on a decision, when it answers, then the check closes, the estimate is read again and a banner asks to check the new total; nothing is decided by itself", async () => {
    server.estimates = [estimate({ status: "sent" })];
    await open(EstimatePage);
    await press(button("Mark approved"));
    await pickWay("By phone");
    server.estimates = [{ ...newest(), totalCents: 50_000 }];
    const before = reads();

    await press(inCheck("Confirm"));

    expect(check()).toBeNull();
    expect(reads()).toBeGreaterThan(before);
    expect(shown()).toContain("$500.00");
    expect(shown()).toMatch(/check the new total/i);
    expect(sentTo("decideEstimateByHand")).toHaveLength(1);
  });

  it("Given the estimate changed with the same total while the check was open, when the decision is confirmed, then it answers 409 estimate_changed, the check closes, the estimate is read again and a banner says it changed; nothing is decided by itself", async () => {
    for (const action of ["Mark approved", "Mark declined"]) {
      server.sent = [];
      server.estimates = [estimate()];
      await open(EstimatePage);
      await press(button(action));
      await pickWay("By phone");
      const seen = newest();
      savedByAnother([{ text: "Their line", quantity: 1, unitCents: seen.subtotalCents }]);
      expect(newest().totalCents).toBe(seen.totalCents);
      const before = reads();

      await press(inCheck("Confirm"));

      expect(check()).toBeNull();
      expect(reads()).toBeGreaterThan(before);
      expect(values("text")).toEqual(["Their line"]);
      expect(shown()).toMatch(/this estimate changed/i);
      expect(sentTo("decideEstimateByHand")).toHaveLength(1);
      expect(newest().status).toBe("draft");
    }
  });

  it("Given 409 estimate_exists on the first save, when it answers, then the typed text stays with the same banner and Show the saved one", async () => {
    await open(EstimatePage);
    await type("text", "My line");
    await type("quantity", "1");
    await type("price", "10");
    server.answers.createEstimate = () => {
      server.estimates = [estimate()];
      return failed(409, "estimate_exists");
    };

    await press(button("Save draft"));

    expect(shown()).toMatch(/changed since you opened it/i);
    expect(values("text")).toEqual(["My line"]);
    await press(button("Show the saved one"));
    expect(values("text")[0]).toBe("Rekey cylinder");
  });

  it("Given 409 estimate_frozen, estimate_approved, estimate_replaced, already_decided or job_closed, when an action answers it, then the page reads again, shows the estimate as it is now and says in one line why the action didn't happen", async () => {
    const as = (status: "sent" | "approved" | "declined" | "replaced") => () => {
      server.estimates = [{ ...newest(), status }];
    };
    const cases = [
      ["estimate_frozen", "sendEstimate", as("sent"), "Sent"],
      ["estimate_approved", "sendEstimate", as("approved"), "Approved"],
      [
        "estimate_replaced",
        "decideEstimateByHand",
        () => {
          as("replaced")();
          server.estimates.push(estimate({ status: "sent", version: 2 }));
        },
        "Version 2",
      ],
      ["already_decided", "decideEstimateByHand", as("declined"), "Declined"],
      [
        "job_closed",
        "sendEstimate",
        () => {
          server.jobStatus = "done";
        },
        "Draft",
      ],
    ] as const;
    const said = new Set<string>();

    for (const [code, route, meanwhile, now] of cases) {
      server.answers = {};
      server.jobStatus = "accepted";
      await draft();
      server.answers[route] = () => {
        meanwhile();
        return failed(409, code);
      };
      const before = reads();

      if (route === "sendEstimate") {
        await press(button("Send by email"));
      } else {
        await press(button("Mark approved"));
        await pickWay("By phone");
      }
      await press(inCheck("Confirm"));

      expect([code, reads() > before]).toEqual([code, true]);
      expect(shown()).toContain(now);
      expect(button("Save draft")).toBeUndefined();
      const banner = [...host.querySelectorAll('[role="status"], [role="alert"]')]
        .map(words)
        .join(" ");
      expect([code, banner]).not.toEqual([code, ""]);
      said.add(banner);
    }
    // Each refusal has its own words.
    expect(said.size).toBe(cases.length);
  });

  it("Given a done or canceled job with a draft, when the page opens, then the draft shows read only, with its items and total and no action", async () => {
    for (const status of ["done", "canceled"] as const) {
      server.jobStatus = status;

      await draft();

      expect(shown()).toContain("Draft");
      expect(shown()).toContain("Rekey cylinder");
      expect(shown()).toContain("$469.81");
      expect([...values("text"), ...values("note")]).toEqual([]);
      for (const name of [...SENDING, "Make a new version", "Add item"]) {
        expect([name, button(name)]).toEqual([name, undefined]);
      }
    }
  });

  it("Given a form with changes, when the estimate is read again in the background, then the typed text stays", async () => {
    await draft();
    await type("note", "My words");
    savedByAnother();
    const before = reads();

    await readAgain();

    expect(reads()).toBeGreaterThan(before);
    expect(values("note")).toEqual(["My words"]);
    expect(values("text")[0]).toBe("Rekey cylinder");
  });
});

describe("offline and unsaved changes", () => {
  it("Given the browser is offline, when the page shows, then the offline banner is up, typing works, and every button that sends is off; back online they work with the text kept", async () => {
    await draft();

    goOffline();
    await settle();
    await type("note", "Typed offline");

    expect(shown()).toContain("You're offline");
    expect(values("note")).toEqual(["Typed offline"]);
    for (const name of SENDING) expect([name, button(name)?.disabled]).toEqual([name, true]);
    goOnline();
    await settle();
    for (const name of SENDING) expect([name, button(name)?.disabled]).toEqual([name, false]);
    expect(values("note")).toEqual(["Typed offline"]);
    await press(button("Save draft"));
    expect(sentTo("editEstimate")[0]?.body).toMatchObject({ note: "Typed offline" });
  });

  it("Given unsaved changes, when the owner follows a link or goes back, then a check asks Leave without saving or Keep editing; Keep editing keeps page and text", async () => {
    await draft();
    await type("note", "My words");

    await press(link("Jobs"));

    expect(inCheck("Leave without saving")).toBeDefined();
    await press(inCheck("Keep editing"));
    expect(path()).toBe(estimateUrl());
    expect(values("note")).toEqual(["My words"]);
    await goBack();
    await press(inCheck("Keep editing"));
    expect(path()).toBe(estimateUrl());
    expect(values("note")).toEqual(["My words"]);
    await press(link("Jobs"));
    await press(inCheck("Leave without saving"));
    expect(path()).toBe("/jobs");
    expect(writes()).toEqual([]);
  });

  it("Given unsaved changes, when the tab is closed or reloaded, then the browser's own warning asks; with none it doesn't", async () => {
    await draft();
    expect(browserAsks()).toBe(false);

    await type("note", "My words");

    expect(browserAsks()).toBe(true);
    await press(button("Save draft"));
    expect(browserAsks()).toBe(false);
  });

  it("Given unsaved changes, when the person logs out or the session ends, then no check holds it up and the text is gone", async () => {
    await draft();
    await type("note", "Private words");

    signedIn({ page: "log_in", businesses: {}, userId: null });
    await settle();

    expect(check()).toBeNull();
    expect(path()).toBe("/log-in");
    client.clear();
    signedIn({ page: "owner", businesses: { [A]: OWNER }, userId: "owner-1" });
    await go(estimateUrl());
    expect(values("note")).toEqual(["Old locks taken away."]);
    expect(browserAsks()).toBe(false);
  });
});

describe("permissions", () => {
  it('Given a person with no job.view_all, when they open the page\'s URL, then they see the "use the phone app" page and no estimate is asked for', async () => {
    signedIn({ page: "use_phone_app", businesses: { [A]: ["job.close"] } });

    await open(EstimatePage);

    expect(shown()).toMatch(/phone app/i);
    expect(estimateAsks()).toEqual([]);
  });

  it("Given a person with job.view_all but no job.close, when the drawer or the page shows, then there is no card, the page says no access, and no estimate is asked for", async () => {
    server.estimates = [estimate()];
    signedIn({ businesses: { [A]: OWNER.filter((one) => one !== "job.close") } });
    await open(EstimatePage, undefined, JobsPage);
    expect(shown()).toMatch(/no access/i);
    expect(fieldsShown()).toBe(0);

    await go("/jobs");
    const row = [...document.querySelectorAll("tbody tr, li")].find((one) =>
      one.textContent?.includes("Sarah Miller"),
    );
    await press(row?.querySelector("button"));

    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(shown()).not.toMatch(/estimate/i);
    expect(estimateAsks()).toEqual([]);
  });

  it("Given a job id of another business, not a uuid, or one that is gone, when the page opens, then it says the job isn't available and shows no form", async () => {
    server.answers.getJobDetail = () => failed(404, "not_found");
    const other = "0193b6a0-7c00-7000-8000-0000000000ff";

    for (const id of [other, "not-a-uuid"]) {
      server.sent = [];
      await open(EstimatePage, estimateUrl(id));

      expect(shown()).toMatch(/job (isn.t|is no longer) available/i);
      expect(fieldsShown()).toBe(0);
      expect(button("Save draft")).toBeUndefined();
      // The API is asked about the first, and says no; what is no id at all is never sent.
      const asked = server.sent.filter((one) => one.input.params?.jobId === id);
      expect([id, asked.length > 0]).toEqual([id, id === other]);
      expect(writes()).toEqual([]);
    }
  });

  it("Given a 403 or 404 after the page showed an estimate, when it answers, then the held estimate no longer shows", async () => {
    const refusals = [
      ["editEstimate", 404, "not_found"],
      ["editEstimate", 403, "permission_denied"],
      ["getJobEstimate", 403, "permission_denied"],
      ["getJobEstimate", 403, "no_business"],
    ] as const;
    for (const [route, status, code] of refusals) {
      server.answers = {};
      await draft();
      expect(shown()).toContain("E-1007");
      server.answers[route] = () => failed(status, code);
      if (route === "editEstimate") server.answers.getJobDetail = () => failed(status, code);

      if (route === "editEstimate") {
        await type("note", "x");
        await press(button("Save draft"));
      } else {
        await readAgain();
      }

      expect(shown()).not.toContain("E-1007");
      expect(shown()).not.toContain("$469.81");
    }
  });

  it("Given the page's business changes from A to B, when it draws again, then A's estimate, typed text and open check are gone, nothing typed for A is sent to B, and a late answer for A shows nothing on B", async () => {
    await draft();
    await type("note", "Words for A");
    const late = held();
    server.answers.editEstimate = late.answer;
    await press(button("Save draft"));
    server.answers.getJobDetail = () => failed(404, "not_found");
    server.answers.getJobEstimate = () => failed(404, "not_found");

    signedIn({ businesses: { [B]: OWNER } });
    await settle();

    expect(check()).toBeNull();
    expect(shown()).not.toContain("E-1007");
    expect(shown()).not.toContain("Words for A");
    late.release(ok({ estimate: newest() }));
    await settle();
    expect(shown()).not.toContain("E-1007");
    expect(check()).toBeNull();
    const toB = writes().filter((one) => one.input.body?.businessId === B);
    expect(toB).toEqual([]);
  });
});

function fieldsShown() {
  return host.querySelectorAll("input, textarea").length;
}
