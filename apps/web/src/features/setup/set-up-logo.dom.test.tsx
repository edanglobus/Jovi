// The logo of setup step 2 (B322), and step 2 of a business that is already saved.
// Spec: agent-os/specs/2026-12-23-0044-web-setup-first-steps (Logo, Step 2 with a saved business).
// How to find things on the page: test/setup-pages.fake.tsx.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  atPath,
  atStep2,
  atStep3,
  B,
  BUSY,
  businessOf,
  button,
  callsOf,
  fail,
  field,
  fillBusiness,
  findField,
  hasBusiness,
  hold,
  lines,
  logoPictures,
  main,
  NAME,
  open,
  openStep2,
  PHONE,
  pickLogo,
  png,
  press,
  pressContinue,
  preview,
  savedLogo,
  setUp,
  shows,
  step3,
  tearDown,
  typeIn,
  until,
  words,
  world,
  writes,
} from "../../../test/setup-pages.fake";
// First load is slow: here, not in the first test's time (B362).
import "../../router";

vi.setConfig({ testTimeout: 20_000 });

const MB = 1024 * 1024;
const MAKE = ["createBusiness", "refresh", "updateBusinessDetails"];
const LOGO = ["startBusinessLogo", "PUT", "finishBusinessLogo"];
const NOT_SAVED = "Your logo isn't saved yet. You can add it in Settings.";
const UNSURE = "Your logo may not be saved. Check it in Settings.";
const OLD_LOGO = "0193b6a0-7c00-7000-8000-0000000000d1";

beforeEach(setUp);
afterEach(tearDown);

describe("logo", () => {
  it("Given a PNG is picked, then it shows on the form and the receipt and nothing is sent; when Continue is pressed, then it is sent after the phone", async () => {
    const page = await openStep2();
    await fillBusiness();
    const file = png("bright.png", 2000);

    await pickLogo(file);

    expect(logoPictures(preview())).toHaveLength(1);
    expect(logoPictures(main())).not.toEqual([]);
    expect(world.calls).toEqual([]);
    await pressContinue();
    await atStep3(page);
    expect(writes()).toEqual([...MAKE, ...LOGO]);
    expect(callsOf("startBusinessLogo")[0]?.body).toMatchObject({
      fileName: "bright.png",
      mimeType: "image/png",
      sizeBytes: 2000,
    });
    expect(callsOf("PUT")[0]?.body.file).toBe(file);
    expect(businessOf(String(page.search().businessId)).logo?.fileName).toBe("bright.png");
  });

  it.each([
    ["a wrong type", png("logo.gif", 1000, "image/gif"), "logo.gif is not a PNG or JPG."],
    ["a file over 2 MB", png("big.png", 2 * MB + 1), "big.png is 2.0 MB."],
  ])(
    "Given a wrong type or a file over 2 MB (%s), then its line shows at once and Continue sends no logo",
    async (_case, file, line) => {
      const page = await openStep2();
      await fillBusiness();

      await pickLogo(file);

      await until(() => expect(lines()).toContain(line));
      expect(logoPictures(preview())).toEqual([]);
      await pressContinue();
      await atStep3(page);
      expect(writes()).toEqual(MAKE);
    },
  );

  it.each([
    ["the start", "startBusinessLogo"],
    ["the PUT", "PUT"],
  ])(
    "Given a logo that fails (%s), then step 3 opens and says it can be added in Settings",
    async (_case, route) => {
      const page = await openStep2();
      await fillBusiness();
      await pickLogo(png());
      fail(route, BUSY);

      await pressContinue();

      await atStep3(page);
      await shows(NOT_SAVED);
      expect(callsOf("createBusiness")).toHaveLength(1);
    },
  );

  it("Given a logo that takes over 20 seconds, then step 3 opens and says it can be added in Settings", async () => {
    const page = await openStep2();
    await fillBusiness();
    await pickLogo(png());
    hold("PUT");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

    await pressContinue();
    for (let turn = 0; turn < 100 && callsOf("PUT").length === 0; turn += 1) await pass(1);
    expect(callsOf("PUT")).toHaveLength(1);
    await pass(19_000);
    const early = page.path();
    await pass(1100);
    vi.useRealTimers();

    expect(early).toBe("/setup/business");
    await atStep3(page);
    await shows(NOT_SAVED);
  });

  it("Given the logo's last call takes too long, then step 3 opens and says it may not be saved", async () => {
    const page = await openStep2();
    await fillBusiness();
    await pickLogo(png());
    const release = hold("finishBusinessLogo");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

    await pressContinue();
    for (let turn = 0; turn < 100 && callsOf("finishBusinessLogo").length === 0; turn += 1) {
      await pass(1);
    }
    expect(callsOf("finishBusinessLogo")).toHaveLength(1);
    await pass(20_100);
    vi.useRealTimers();

    await atStep3(page);
    await shows(UNSURE);
    expect(words(main())).not.toContain(NOT_SAVED);
    release();
  });

  it(`Given the logo's last call gets a 5xx, then step 3 says "${UNSURE}"`, async () => {
    const page = await openStep2();
    await fillBusiness();
    await pickLogo(png());
    fail("finishBusinessLogo", BUSY);

    await pressContinue();

    await atStep3(page);
    await shows(UNSURE);
    expect(words(main())).not.toContain(NOT_SAVED);
  });

  it("Given the answer of the logo's last call is lost, then step 3 says it may not be saved", async () => {
    const page = await openStep2();
    await fillBusiness();
    await pickLogo(png());
    fail("finishBusinessLogo", "lost");

    await pressContinue();

    await atStep3(page);
    await shows(UNSURE);
  });

  it("Given a picked logo, when Remove is pressed, then the initials are back and no logo is sent", async () => {
    const page = await openStep2();
    await fillBusiness();
    await pickLogo(png());

    await press("Remove");

    expect(logoPictures(main())).toEqual([]);
    expect(logoPictures(preview())).toEqual([]);
    expect(words(preview())).toContain("BH");
    await pressContinue();
    await atStep3(page);
    expect(writes()).toEqual(MAKE);
  });

  it("Given the session becomes someone else's during the PUT, then the logo is never finished in their name", async () => {
    const page = await openStep2();
    await fillBusiness();
    await pickLogo(png());
    const release = hold("PUT");
    await pressContinue();
    await until(() => expect(callsOf("PUT")).toHaveLength(1));

    world.userId = "user-2";
    await page.logIn();
    await act(async () => release());
    await act(async () => void (await new Promise((done) => setTimeout(done, 100))));

    expect(callsOf("finishBusinessLogo")).toEqual([]);
    expect(world.calls.filter((one) => one.userId === "user-2" && one.id !== "refresh")).toEqual(
      [],
    );
  });
});

describe("step 2 with a saved business", () => {
  /** Step 3 of the saved business, then Back. */
  async function backToStep2() {
    hasBusiness(A);
    businessOf(A).logo = savedLogo(OLD_LOGO, {
      fileName: "old.png",
      mimeType: "image/png",
      sizeBytes: 900,
    });
    const page = await open(step3(A));
    await atStep3(page);
    await press("Back");
    await atStep2(page);
    return page;
  }

  async function openTyped() {
    hasBusiness(A);
    const page = await open(step3(A));
    await atStep3(page);
    await typeIn(field("Toilet repair, from"), "80");
    await press("Back");
    await atStep2(page);
    return page;
  }

  it("Given step 3, when Back is pressed, then step 2 shows the saved name, phone and logo, with Finish later and no Back", async () => {
    const page = await backToStep2();

    await until(() => expect(logoPictures(main())).toHaveLength(1));

    expect(page.search().businessId).toBe(A);
    expect(field("Business name").value).toBe(NAME);
    expect(field("Business phone").value).toBe(PHONE);
    expect(logoPictures(main())[0]).toContain(OLD_LOGO);
    expect(words(preview())).toContain(NAME);
    expect(button("Replace")).toBeDefined();
    expect(button("Remove")).toBeUndefined();
    expect(button("Finish later")).toBeDefined();
    expect(button("Back")).toBeUndefined();
  });

  it("Given nothing changed, when Continue is pressed, then nothing is sent and step 3 opens", async () => {
    const page = await backToStep2();

    await pressContinue();

    await atStep3(page);
    expect(writes()).toEqual([]);
    expect(page.search()).toEqual({ businessId: A });
  });

  it("Given a new name, when Continue is pressed, then only the name is sent", async () => {
    const page = await backToStep2();
    await typeIn(field("Business name"), "Bright Plumbing");

    await pressContinue();

    await atStep3(page);
    expect(writes()).toEqual(["updateBusinessDetails"]);
    expect(callsOf("updateBusinessDetails")[0]?.body).toEqual({ name: "Bright Plumbing" });
  });

  it("Given Finish later on step 2, then Today opens and nothing is sent", async () => {
    const page = await backToStep2();
    await typeIn(field("Business name"), "Bright Plumbing");

    await press("Finish later");

    await atPath(page, "/");
    expect(writes()).toEqual([]);
  });

  it("Given rows typed in step 3, when the owner goes Back and presses Finish later, then the saved rows show when step 3 opens again", async () => {
    const page = await openTyped();

    await press("Finish later");
    await atPath(page, "/");
    await act(async () => void (await page.router.navigate({ href: step3(A) })));

    await atStep3(page);
    expect(field("Toilet repair, from").value).toBe("");
  });

  it("Given the saved business can't be read, then the error state with Try again shows, never empty fields", async () => {
    hasBusiness(A);
    fail("getBusinessDetails", BUSY);
    const page = await open(`/setup/business?businessId=${A}`);

    await until(() => expect(button("Try again")).toBeDefined());

    expect(page.path()).toBe("/setup/business");
    expect(findField("Business name")).toBeUndefined();
    await press("Try again");
    await until(() => expect(findField("Business name")?.value).toBe(NAME));
  });

  it("Given `business.manage` in A and B and `businessId=B`, when steps 2 and 3 save, then only B is read and written", async () => {
    hasBusiness(A);
    hasBusiness(B, { name: "Beta Doors" });
    const page = await open(`/setup/business?businessId=${B}`);
    await until(() => expect(findField("Business name")?.value).toBe("Beta Doors"));
    await typeIn(field("Business name"), "Beta Garage Doors");

    await pressContinue();
    await atStep3(page);
    await typeIn(field("Toilet repair, from"), "80");
    await pressContinue();

    await atPath(page, "/setup/techs");
    expect(page.search()).toEqual({ businessId: B });
    const used = world.calls
      .map((one) => one.params.businessId ?? one.body.businessId ?? one.query.businessId)
      .filter((id) => id !== undefined);
    expect(writes()).toEqual(["updateBusinessDetails", "editJobType"]);
    expect(new Set(used)).toEqual(new Set([B]));
    expect(businessOf(A).details.name).toBe(NAME);
  });
});
