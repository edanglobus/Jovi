// Spec: agent-os/specs/2026-12-23-0017-web-new-job-short (The short form, Customer and address,
// Job type, fields, price and length). Markup assumed: see test/new-job.fake.ts.

import { Drawer } from "@jovi/ui/web";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  acType,
  api,
  asked,
  bodyOf,
  button,
  buttonIn,
  choices,
  chooseLength,
  clean,
  client,
  drainType,
  errorOf,
  failed,
  field,
  fields,
  fillJob,
  input,
  keepDraft,
  lengthList,
  maria,
  never,
  OWNER,
  ok,
  open,
  openMore,
  openNewJob,
  panel,
  pick,
  picked,
  press,
  pressButton,
  pressMain,
  render,
  settle,
  setUp,
  shownIn,
  tearDown,
  text,
  type,
  typeNamed,
} from "../../../test/new-job.fake";

import { loadNewJob } from "./index";

vi.mock("../../api", async () => (await import("../../../test/new-job-api.fake")).apiModule);
vi.mock("../auth", async () => (await import("../../../test/new-job-api.fake")).authModule);

// The form is a file of its own; the shell has asked for it by the time a person presses.
beforeAll(loadNewJob);
beforeEach(setUp);
afterEach(() => {
  tearDown();
  vi.unstubAllGlobals();
});

const SHORT = ["phone", "customerName", "address", "jobTypeId", "notes", "when", "who"];
const MORE = [
  "quotedPriceCents",
  "taxBasisPoints",
  "durationMinutes",
  "aptNote",
  "customerEmail",
  "leadSource",
  "urgent",
];
const isOpen = () => fields().includes("quotedPriceCents");
const pause = () => settle(100);
const urgent = () =>
  field("urgent")?.querySelector<HTMLElement>('[role="checkbox"], input[type="checkbox"]');

describe("The short form", () => {
  it('Given a new job, when the panel opens, then Phone, Name, Address, Job type, Description, When and Who gets it show in that order, and the rest is under "Add price, email or source"', async () => {
    await open();

    const shown = fields();

    expect(shown).toEqual(SHORT);
    expect(button("Add price, email or source")).toBeDefined();
  });

  it('Given the link, when it is pressed, then "Price, email and source" shows Price, Length, Apt or gate, Email, "Where did they find you?" and Urgent in that order, with the focus in the first field', async () => {
    await open();
    await pick("jobTypeId", "Drain cleaning");

    await pressButton("Add price, email or source");

    expect(text()).toContain("Price, email and source");
    expect(fields().slice(SHORT.length)).toEqual(MORE);
    for (const word of ["Price", "Length", "Apt or gate", "Email"]) {
      expect(text()).toContain(word);
    }
    expect(text()).toContain("Where did they find you?");
    expect(text()).toContain("Urgent");
    expect(document.activeElement).toBe(input("price"));
  });

  it('Given Hide is pressed after a price was typed, then the part closes, the focus is on "Show price, email and source", and the price is still sent', async () => {
    await open();
    await fillJob();
    await openMore();
    await type("price", "150");

    await pressButton("Hide");
    const closed = !isOpen();
    const focused = clean(document.activeElement);
    await pressMain();

    expect(closed).toBe(true);
    expect(focused).toBe("Show price, email and source");
    expect(bodyOf("createJob")).toMatchObject({ quotedPriceCents: 15000 });
  });

  it("Given a draft with a value in a hidden field, then that part opens by itself; given only the job type's own length, then it stays closed", async () => {
    keepDraft({ aptNote: "Gate 4" });
    await open();
    const withApt = isOpen();
    await pressButton("Cancel");
    keepDraft();

    await openNewJob();

    expect(withApt).toBe(true);
    expect(isOpen()).toBe(false);
    expect(button("Add price, email or source")).toBeDefined();
  });

  it("Given a problem on a hidden field, from the form or the API, then that part opens and shows it", async () => {
    await open();
    await fillJob();
    await openMore();
    await type("price", "abc");
    await pressButton("Hide");
    await pressMain();
    const fromForm = errorOf("quotedPriceCents");
    await type("price", "");
    await pressButton("Hide");
    api.answers.createJob = () =>
      failed("validation_failed", [{ path: "customerEmail", message: "Not an email" }]);

    await pressMain();

    expect(fromForm).toBe("Enter an amount like 150 or 150.50.");
    expect(isOpen()).toBe(true);
    expect(errorOf("customerEmail")).toBe("Not an email");
  });

  it("Given typed text, when the dimmed page is clicked, then the form stays open with the text", async () => {
    await open();
    await type("address", "412 7th Ave");
    const dimmed = document.querySelector<HTMLElement>('[role="presentation"][data-open]');

    for (const event of ["pointerdown", "mousedown", "mouseup", "click"]) {
      await act(async () => {
        dimmed?.dispatchEvent(new MouseEvent(event, { bubbles: true }));
      });
    }
    await settle();

    expect(dimmed).not.toBeNull();
    expect(shownIn("address")).toBe("412 7th Ave");
  });

  it("Given X, Escape or Cancel, then the panel closes, and opening it again shows the draft", async () => {
    await open();
    await type("address", "412 7th Ave");
    const modal = panel()?.getAttribute("aria-modal");
    const seen: unknown[] = [];
    const escapeKey = async () => {
      await act(async () => {
        panel()?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
        );
      });
      await settle();
    };

    for (const close of [() => pressButton("Close"), escapeKey, () => pressButton("Cancel")]) {
      await close();
      seen.push(panel());
      await openNewJob();
      seen.push(shownIn("address"));
    }

    expect(modal).toBe("true");
    expect(seen).toEqual([null, "412 7th Ave", null, "412 7th Ave", null, "412 7th Ave"]);
    expect(button("Add price, email or source")).toBeDefined();
  });

  it('Given a saved draft, then the footer reads "Draft saved"; given the tab refused it, then "We couldn\'t save the draft in this tab."', async () => {
    await open();
    await type("address", "412 7th Ave");
    const saved = text();
    vi.stubGlobal("sessionStorage", {
      getItem: () => null,
      setItem: () => {
        throw new Error("full");
      },
    });

    await type("address", "412 7th Ave, Brooklyn");

    expect(saved).toContain("Draft saved");
    expect(text()).toContain("We couldn't save the draft in this tab.");
    expect(text()).not.toContain("Draft saved");
  });

  it("Given a job open in the panel behind New job, when Escape is pressed, then only New job closes", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) =>
        ({
          matches: query.includes("min-width"),
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    const onOpenChange = vi.fn();
    await render(
      { [A]: OWNER },
      <Drawer open modal={false} title="Kevin Brooks" closeLabel="Close" {...{ onOpenChange }} />,
    );
    await openNewJob();
    const link = button("Add price, email or source");

    await act(async () => {
      panel()?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
    });
    await settle();

    expect(link).toBeDefined();
    expect(panel()).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(clean(document.querySelector('[role="region"] h2'))).toBe("Kevin Brooks");
  });
});

describe("Customer and address", () => {
  const known = () => {
    api.answers.lookupCustomer = () => ok({ customer: maria });
  };

  it('Given a known phone number, then the customer\'s name and last address fill in, with "4 past jobs, last $185.00" and "Same as last time"', async () => {
    known();
    await open();

    await type("phone", "7185550142");

    expect(shownIn("customerName")).toBe("Maria Lopez");
    expect(shownIn("address")).toBe(maria.lastAddress);
    expect(text()).toContain("4 past jobs, last $185.00");
    expect(text()).toContain("Same as last time");
    await pause();
    expect(asked("suggestAddresses")).toHaveLength(0);
  });

  it('Given a known customer with no done job, then the line has only the count; with no job, it reads "New customer"', async () => {
    api.answers.lookupCustomer = (input) =>
      ok({
        customer: {
          ...maria,
          pastJobCount: input.body?.phone === "+17185550142" ? 2 : 0,
          lastJobAmountCents: null,
        },
      });
    await open();
    await type("phone", "7185550142");
    const some = text();

    await type("phone", "7185550199");

    expect(some).toContain("2 past jobs");
    expect(some).not.toContain("2 past jobs, last");
    expect(text()).toContain("New customer");
  });

  it("Given a phone number nobody has used, then the name can be typed beside it and is sent as `customerName`", async () => {
    await open();
    await fillJob();

    await type("customerName", "Sam Cole");
    const shown = fields();
    await pressMain();

    expect(shown.slice(0, 2)).toEqual(["phone", "customerName"]);
    expect(bodyOf("createJob")).toMatchObject({ customerName: "Sam Cole" });
  });

  it("Given a name was typed first, when the number is known, then the typed name stays", async () => {
    known();
    await open();
    await type("customerName", "Sam Cole");

    await type("phone", "7185550142");

    expect(shownIn("customerName")).toBe("Sam Cole");
    expect(text()).toContain("4 past jobs, last $185.00");
  });

  it("Given 3 or more typed characters, then suggestions show; a picked one sends its `placeId`, and typing over it sends none", async () => {
    api.answers.createJob = () => failed("service_unavailable");
    await open();
    await type("phone", "7185550142");
    await pick("jobTypeId", "Drain cleaning");
    await type("address", "52");
    await pause();
    const short = panel()?.querySelectorAll("[data-place]").length;

    await type("address", "5200 McK");
    await pause();
    await press(panel()?.querySelector<HTMLElement>('[data-place="place_1"]'));
    await pressMain();
    await type("address", "5200 McKinney Ave · Gate 2");
    await pressMain();

    expect(short).toBe(0);
    expect(bodyOf("createJob", 0)).toMatchObject({ placeId: "place_1" });
    expect(bodyOf("createJob", 1)).not.toHaveProperty("placeId");
  });

  it("Given an apt note, then it is sent after the address, as today", async () => {
    await open();
    await fillJob();
    await openMore();

    await type("aptNote", "Apt 4B");
    await pressMain();

    expect(bodyOf("createJob")).toMatchObject({ address: "412 7th Ave · Apt 4B" });
  });
});

// Spec: agent-os/specs/2026-12-25-2050-iphone-screens (B640)
describe("Hints under Phone and Address", () => {
  const PHONE = "This isn't a US number. Check it, like 718-555-0142.";
  const ADDRESS = "Add the street and number, so the tech finds it.";

  it("Given ten digits that are no US number, then a hint says what one is; a good or a half number has none", async () => {
    await open();
    await type("phone", "132456");
    const half = text().includes(PHONE);
    await type("phone", "1324569865");
    const odd = text().includes(PHONE);

    await type("phone", "7185550142");

    expect([half, odd, text().includes(PHONE)]).toEqual([false, true, false]);
  });

  it("Given a town alone, when Address is left, then a hint asks for the street, and the job is still sent", async () => {
    await open();
    await fillJob();
    act(() => input("address")?.focus());
    await type("address", "Holly Hill, SC 29059, USA");
    const typing = text().includes(ADDRESS);
    act(() => input("address")?.blur());
    const left = text().includes(ADDRESS);

    await pressMain();

    expect([typing, left]).toEqual([false, true]);
    expect(bodyOf("createJob")).toMatchObject({ address: "Holly Hill, SC 29059, USA" });
  });

  it("Given a suggestion, when the mouse goes down on it, then the field keeps the focus, so no hint moves the list", async () => {
    await open();
    await type("address", "McKinney Ave");
    await pause();
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });

    act(() => void panel()?.querySelector('[data-place="place_1"]')?.dispatchEvent(down));

    expect(down.defaultPrevented).toBe(true);
  });
});

describe("Job type, fields, price and length", () => {
  const NAMES = ["Lockout", "Rekey", "Car key", "Lock change", "Safe", "Install", "Repair"];
  const types = (count: number) => {
    api.answers.listJobTypes = () =>
      ok({ jobTypes: NAMES.slice(0, count).map((name, n) => typeNamed(name, n)) });
  };
  const chips = () => choices("jobTypeId").map(clean);
  const more = () => buttonIn(field("jobTypeId"), "More");

  it("Given 7 job types, then the first 4 and More show; More shows them all; given 5, then all show with no More", async () => {
    types(7);
    await open();
    const first = [chips(), more() !== undefined];
    await press(more());
    const all = chips();
    await pressButton("Cancel");
    types(5);
    client.clear();

    await openNewJob();

    expect(first).toEqual([NAMES.slice(0, 4), true]);
    expect(all).toEqual(NAMES);
    expect(chips()).toEqual(NAMES.slice(0, 5));
    expect(more()).toBeUndefined();
  });

  it("Given a draft with the sixth type picked, then that type shows as picked", async () => {
    types(7);
    keepDraft({ jobTypeId: typeNamed("Install", 5).id });

    await open();

    expect(picked("jobTypeId")).toEqual(["Install"]);
  });

  it("Given a picked type, then all its questions show under Job type, then the description, and none in the open part", async () => {
    api.answers.listJobTypes = () =>
      ok({
        jobTypes: [
          {
            ...acType,
            fields: [
              ...acType.fields,
              { key: "color", label: "Color", type: "text", required: false },
            ],
          },
        ],
      });
    await open();

    await pick("jobTypeId", "AC service call");
    const labels = [text().includes("Color (optional)"), text().includes("Unit (optional)")];
    const isPartOpen = isOpen();
    const named = panel()?.querySelectorAll<HTMLInputElement>("input[name], textarea[name]");
    const names = [...(named ?? [])].map((one) => one.name);

    expect(isPartOpen).toBe(false);
    // "Given an optional question, then its label says so; given a required one, then it does not"
    expect(labels).toEqual([true, false]);
    expect(names.indexOf("customFields.unit")).toBeGreaterThan(names.indexOf("address"));
    expect(names.indexOf("customFields.unit")).toBeLessThan(names.indexOf("customFields.color"));
    expect(names.indexOf("customFields.color")).toBeLessThan(names.indexOf("notes"));
  });

  it("Given optional questions left empty, when the job is sent, then it is made without them", async () => {
    const fields = [{ key: "color", label: "Color", type: "text" as const, required: false }];
    api.answers.listJobTypes = () => ok({ jobTypes: [{ ...acType, fields }] });
    await open();
    await type("phone", "7185550142");
    await type("address", "412 7th Ave");
    await pick("jobTypeId", "AC service call");

    await pressMain();

    expect(bodyOf("createJob")).toMatchObject({ customFields: {} });
  });

  it("Given a problem on the description, then it shows beside it and the open part stays closed", async () => {
    await open();
    await fillJob();
    api.answers.createJob = () =>
      failed("validation_failed", [{ path: "notes", message: "Description too long" }]);

    await pressMain();

    expect(errorOf("notes")).toBe("Description too long");
    expect(isOpen()).toBe(false);
  });

  it('Given a required field left empty, when the main button is pressed, then "Required" shows and nothing is sent', async () => {
    await open();
    await fillJob();
    await pick("jobTypeId", "AC service call");

    await pressMain();

    expect(errorOf("customFields.unit")).toBe("Required");
    expect(asked("createJob")).toHaveLength(0);
  });

  it("Given job types are loading, failed or none, then that line shows in place of the chips; failed has Try again", async () => {
    api.answers.listJobTypes = never;
    await open();
    const loading = [clean(field("jobTypeId")), choices("jobTypeId").length];
    await pressButton("Cancel");
    client.clear();
    api.answers.listJobTypes = () => failed("service_unavailable");
    await openNewJob();
    const broken = [clean(field("jobTypeId")), buttonIn(field("jobTypeId"), "Try again")] as const;
    api.answers.listJobTypes = () => ok({ jobTypes: [] });

    await press(broken[1]);

    expect(loading).toEqual([expect.stringContaining("Loading job types"), 0]);
    expect(broken[0]).toContain("We couldn't load your job types.");
    expect(clean(field("jobTypeId"))).toContain("No job types yet.");
    expect(fields()).toEqual(SHORT);
    expect(button("Add price, email or source")).toBeDefined();
  });

  it.each([
    ["$180.00", 18000],
    ["1,250.50", 125050],
    ["0", 0],
    ["", undefined],
  ])(
    'Given "$180.00", "1,250.50" or "0", then `quotedPriceCents` is 18000, 125050 or 0; blank sends none (%s)',
    async (typed, cents) => {
      await open();
      await fillJob();
      await openMore();

      await type("price", typed);
      await pressMain();

      expect(asked("createJob")).toHaveLength(1);
      expect(bodyOf("createJob")?.quotedPriceCents).toBe(cents);
    },
  );

  it.each(["12,50", "12.345"])(
    'Given "12,50" or "12.345", then "Enter an amount like 150 or 150.50." shows and nothing is sent (%s)',
    async (typed) => {
      await open();
      await fillJob();
      await openMore();

      await type("price", typed);
      await pressMain();

      expect(errorOf("quotedPriceCents")).toBe("Enter an amount like 150 or 150.50.");
      expect(asked("createJob")).toHaveLength(0);
    },
  );

  it('Given a type with a price range, then "Usually $120 to $220" is under Price; without one there is no line', async () => {
    await open();
    await pick("jobTypeId", "AC service call");
    await openMore();
    const ranged = clean(field("quotedPriceCents"));

    await pick("jobTypeId", drainType.name);

    expect(ranged).toContain("Usually $120 to $220");
    expect(clean(field("quotedPriceCents"))).not.toContain("Usually");
  });

  it("Given a 45 minute type, then Length shows 45 min and it is sent; Other with 150 sends 150; another type starts from its own length", async () => {
    api.answers.listJobTypes = () =>
      ok({ jobTypes: [typeNamed("Riser", 1, 45), typeNamed("Safe", 2, 90)] });
    api.answers.createJob = () => failed("service_unavailable");
    await open();
    await type("phone", "7185550142");
    await type("address", "412 7th Ave");
    await pick("jobTypeId", "Riser");
    await openMore();
    const shown = () => clean(lengthList()?.selectedOptions[0]);
    const own = shown();
    await pressMain();
    await chooseLength("Other");
    await type("durationMinutes", "150");
    await pressMain();

    await pick("jobTypeId", "Safe");

    expect(own).toBe("45 min");
    expect(bodyOf("createJob", 0)).toMatchObject({ durationMinutes: 45 });
    expect(bodyOf("createJob", 1)).toMatchObject({ durationMinutes: 150 });
    expect(shown()).toBe("1 h 30 min");
  });

  it('Given `team.manage`, then the open part says "Tech share 35% (business default)"; without it, or when that read fails, there is no line', async () => {
    const withTeam = { [A]: [...OWNER, "team.manage"] };
    const line = "Tech share 35% (business default)";
    await open(withTeam);
    await openMore();
    const allowed = text();
    await pressButton("Cancel");
    await render();
    await openNewJob();
    await openMore();
    const notAllowed = text();
    await pressButton("Cancel");
    client.clear();
    api.answers.getBusinessSplit = () => failed("service_unavailable");
    await render(withTeam);

    await openNewJob();
    await openMore();

    expect(allowed).toContain(line);
    expect(notAllowed).not.toContain("tech share");
    expect(notAllowed).not.toContain("Tech share");
    expect(text()).not.toContain("Tech share");
    expect(isOpen()).toBe(true);
    expect(urgent()).not.toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-24-0911-odd-characters-last (B595).
describe("odd characters in the address search (B595)", () => {
  it("Given a business or address search with an odd character, when it is asked, then the text sent is clean; under 3 characters once clean, an emoji counting as one, nothing is asked", async () => {
    await open();
    const sent = () => asked("suggestAddresses").map((one) => one.input.body?.text);

    await type("address", "a😀");
    await settle(400);
    await type("address", "9\u0007\u0001");
    await settle(400);
    const short = sent();
    await type("address", "12\u0007Oak");
    await settle(400);

    expect(short).toEqual([]);
    expect(sent()).toEqual(["12 Oak"]);
  });
});
