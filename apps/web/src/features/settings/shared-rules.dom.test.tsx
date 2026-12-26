// Spec: agent-os/specs/2026-12-24-1015-web-settings-rules (B583), Red: Settings, Business asks
// `@jovi/shared` for its rules. The mock gives a rule or constant another answer, so a copy here would
// show. A file of its own: no other test sees the mock. Assumed markup: test/settings-page.fake.tsx.
import {
  addressBody,
  isBusinessName,
  isBusinessPhone,
  missingAddressFields,
  placeCards,
  placeSearchText,
  shareFacts,
  shareOf,
  stepShare,
  zoneOptions,
} from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  callsOf,
  edit,
  field,
  inRow,
  list,
  open,
  press,
  row,
  save,
  says,
  setUp,
  tearDown,
  tech,
  type,
  wait,
  words,
  writes,
} from "../../../test/settings-page.fake";
import * as pages from ".";
import { checkAddress, checkName, checkPhone } from "./business-details";

vi.mock("../../api", async () => (await import("../../../test/settings-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/settings-page.fake")).fakeAuth);
vi.mock("../../config", async () => (await import("../../../test/settings-page.fake")).fakeConfig);
vi.mock("@jovi/shared", async (importOriginal) => {
  const real = await importOriginal<typeof import("@jovi/shared")>();
  return {
    ...real,
    // None of these is the real one: 80, 300 ms and the seven US zones.
    BUSINESS_NAME_MAX_LENGTH: 12,
    PLACE_SEARCH_WAIT_MS: 700,
    US_ZONES: { "America/Chicago": "pacific", "Europe/London": "hawaii" },
    addressBody: vi.fn(real.addressBody),
    isBusinessName: vi.fn(real.isBusinessName),
    isBusinessPhone: vi.fn(real.isBusinessPhone),
    missingAddressFields: vi.fn(real.missingAddressFields),
    placeCards: vi.fn(real.placeCards),
    placeSearchText: vi.fn(real.placeSearchText),
    shareFacts: vi.fn(real.shareFacts),
    shareOf: vi.fn(real.shareOf),
    stepShare: vi.fn(real.stepShare),
    zoneOptions: vi.fn(real.zoneOptions),
  };
});

const ADDRESS = {
  street: "12 Oak St",
  unit: "",
  city: "Austin",
  region: "TX",
  postalCode: "78701",
};
const typeShare = (text: string) => type(field("Tech share"), text);

beforeEach(setUp);
afterEach(() => {
  tearDown();
  // Back to the real rule.
  for (const rule of [
    addressBody,
    isBusinessName,
    isBusinessPhone,
    missingAddressFields,
    placeCards,
    placeSearchText,
    shareFacts,
    shareOf,
    stepShare,
    zoneOptions,
  ]) {
    vi.mocked(rule as () => unknown).mockReset();
  }
});

describe("name, phone and address", () => {
  it("Given the shared `isBusinessName` refuses a name, then Settings' `checkName` has its line", () => {
    vi.mocked(isBusinessName).mockReturnValue(false);

    const errors = checkName("Key Pro");

    expect(errors).toEqual({ name: "settings.name.wrong" });
  });

  it("Given the shared `BUSINESS_NAME_MAX_LENGTH` is another number, then the Name field of Settings takes that many characters", async () => {
    await open(pages);

    await edit("Name");

    expect(field("Name").getAttribute("maxlength")).toBe("12");
  });

  it("Given the shared `isBusinessPhone` answers something else, then `checkPhone` follows it", () => {
    vi.mocked(isBusinessPhone).mockImplementation((phone) => phone === "12");

    const errors = ["12", "512-555-0142"].map(checkPhone);

    expect(errors).toEqual([{}, { phone: "settings.phone.wrong" }]);
  });

  it("Given the shared `missingAddressFields` answers something else, then `checkAddress` follows it", () => {
    vi.mocked(missingAddressFields).mockReturnValue(["city", "postalCode"]);

    const errors = checkAddress(ADDRESS);

    expect(errors).toEqual({
      city: "settings.address.cityMissing",
      postalCode: "settings.address.zipMissing",
    });
  });

  it("Given the shared `addressBody` answers something else, when an address is saved, then that is sent", async () => {
    const address = { ...ADDRESS, unit: "Suite 9", country: "CA" };
    vi.mocked(addressBody).mockReturnValue(address);
    await open(pages);
    await edit("Address");
    await type(field("Address", "Street"), "88 Oak Lawn Ave");

    await save("Address");

    expect(callsOf("updateBusinessDetails")).toEqual([
      { params: { businessId: A }, body: { address } },
    ]);
  });
});

describe("the Google row", () => {
  it("Given the shared `placeSearchText`, `PLACE_SEARCH_WAIT_MS` and `placeCards` answer something else, then the Google row asks for that text after that wait and shows those cards", async () => {
    // "Br" is too short for the real rule.
    vi.mocked(placeSearchText).mockImplementation((text) =>
      text === "Br" ? "Bright in Dallas" : undefined,
    );
    vi.mocked(placeCards).mockReturnValue([
      { placeId: "ChIJother_1", name: "Other Locks", address: null },
    ]);
    const askedTexts = () => callsOf("suggestBusinessPlaces").map((one) => one.body?.text);
    await open(pages);
    await edit("Google reviews");

    // Typing itself takes 50 ms of the fake clock.
    await type(field("Google reviews"), "Br");
    await wait(600);
    const early = askedTexts();
    await wait(100);
    const cards = [...row("Google reviews").querySelectorAll("label")]
      .filter((one) => one.querySelector('input[type="radio"]'))
      .map(words);

    expect({ early, asked: askedTexts(), cards }).toEqual({
      early: [],
      asked: ["Bright in Dallas"],
      cards: ["Other Locks"],
    });
  });
});

describe("the Time zone row", () => {
  it("Given the shared `zoneOptions` and `US_ZONES` hold something else, then the Time zone list shows those zones by those names", async () => {
    vi.mocked(zoneOptions).mockReturnValue(["Europe/London", "America/Chicago"]);
    await open(pages);

    await edit("Time zone");

    const options = [...list("Time zone").options].map((one) => [one.value, words(one)]);
    expect(options).toEqual([
      ["Europe/London", "Hawaii Time, London"],
      ["America/Chicago", "Pacific Time, Chicago"],
    ]);
  });
});

describe("the Tech share row", () => {
  it("Given the shared `shareFacts` answers something else, then the closed and the open Tech share row name those techs and say who the default counts for", async () => {
    // The team read has Carlos on 40% and two techs on the default.
    vi.mocked(shareFacts).mockReturnValue({
      setShares: [{ ...tech("Zoe"), techPercent: 12 }],
      everyTechSet: true,
      ownerFollows: true,
    });
    await open(pages);
    const closed = says("Tech share");

    await edit("Tech share");

    const opened = says("Tech share");
    expect(closed).toContain("Zoe has a set share, 12%");
    expect(opened).toContain("this counts for new invites only.");
    expect(opened).not.toContain("jobs the owner does");
    expect(opened).toContain("Zoe has a set share and stays on 12%.");
    expect(`${closed} ${opened}`).not.toContain("Carlos");
  });

  it("Given the shared `shareOf` reads a typed share another way, then Settings sends that percent", async () => {
    // The real rule refuses a word.
    vi.mocked(shareOf).mockImplementation((typed) => (typed === "half" ? 50 : 35));
    await open(pages);
    await edit("Tech share");
    await typeShare("half");

    await save("Tech share");

    expect(writes()).toEqual([
      {
        id: "setBusinessSplit",
        input: { params: { businessId: A }, body: { defaultTechPercent: 50 } },
      },
    ]);
  });

  it("Given the shared `stepShare` answers something else, when − or + is pressed, then the share field shows that percent", async () => {
    // By 7, not by 5.
    vi.mocked(stepShare).mockImplementation((percent, by) => percent + by * 7);
    await open(pages);
    await edit("Tech share");

    await press(inRow("Tech share", "Raise share"));
    const raised = field("Tech share").value;
    await typeShare("50");
    await press(inRow("Tech share", "Lower share"));
    const lowered = field("Tech share").value;

    expect([raised, lowered]).toEqual(["42", "43"]);
  });
});
