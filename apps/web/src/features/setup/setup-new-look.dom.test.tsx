// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B959): the job types of the set-up in the new look.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  openStep3,
  pictureTypes,
  press,
  prices,
  row,
  setUp,
  tearDown,
  typePrice,
} from "../../../test/setup-pages.fake";
import { en } from "../../i18n/en";
// First load is slow: here, not in the test's time (B362).
import "../../router";

vi.mock("../new-look", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../new-look")>()),
  useIsNewLook: () => true,
}));
vi.setConfig({ testTimeout: 20_000 });

beforeEach(setUp);
afterEach(tearDown);

const DRAIN = "Drain cleaning";
const fields = () => row(DRAIN).querySelectorAll('input[inputmode="decimal"]');
const addPrice = en["setUpJobTypes.addPriceOf"].replace("{name}", DRAIN);

it("Given a job type with no price, then its two fields come with Add price", async () => {
  await openStep3(
    pictureTypes().map((one) => ({ ...one, priceMinCents: null, priceMaxCents: null })),
  );
  expect(fields()).toHaveLength(0);

  await press(addPrice);

  expect(fields()).toHaveLength(2);
  await typePrice(DRAIN, "from", "90");
  expect(prices(DRAIN)).toEqual(["90", ""]);
});

it("Given a price is cleared, then its fields stay, ready for another one", async () => {
  await openStep3();
  await typePrice(DRAIN, "from", "");
  await typePrice(DRAIN, "to", "");

  expect(prices(DRAIN)).toEqual(["", ""]);
  expect(fields()).toHaveLength(2);
});
