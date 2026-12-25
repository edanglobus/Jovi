// Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566): Insights holds a refusal as an answer
// (hooks/use-read.ts, B465), the app's query client drops a refused read. Here both at once: the pages on
// the app's own client, which also tries a 500 three more times. The API and the person are fakes.
import type { QueryClient } from "@tanstack/react-query";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  endPage,
  failed,
  freshPage,
  OWNER,
  openPage,
  sentTo,
  shown,
  signIn,
  startPage,
} from "../../../test/insights-page.fake";
import { createQueryClient } from "../../query-client";
import { LinkProvider } from "../ui";
import { ArchivePage, ComparePage, InsightsPage, ReturningCustomersPage, TechPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/insights-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/insights-page.fake")).fakeAuth);

const REFUSALS = ["permission_denied", "not_found", "no_business"];
const LIST = ["getReturningCustomers", "listCallAgain"];
const CARDS = ["listCallAgain", "getMoneyToActOn", "getTechPay"];
const asks = (ids: string[]) => ids.map((id) => sentTo(id).length);
const since = (before: number[], after: number[]) => after.map((n, at) => n - (before[at] ?? 0));
/** In the reload, and once more for the other read's refusal, which found it held (B465). */
const twice = (reads: number) => Array.from({ length: reads }, () => 2);
const answerAll = (ids: string[], code: string) => {
  for (const id of ids) api.answers[id] = () => failed(code);
};
const open = (at: string) =>
  openPage(
    {
      month: InsightsPage,
      history: ArchivePage,
      compare: ComparePage,
      tech: TechPage,
      customers: ReturningCustomersPage,
      LinkProvider,
    },
    at,
  );
let client: QueryClient;
/** Every read is asked again, and waited for longer than the 3 more tries of a 500 (1, 2 and 4 s). */
async function reloadAll() {
  act(() => void client.invalidateQueries());
  await longWait();
}
async function longWait() {
  for (let i = 0; i < 9; i += 1) {
    await act(() => vi.advanceTimersByTimeAsync(1_000));
  }
}

beforeEach(() => {
  startPage();
  client = createQueryClient();
  freshPage(client);
  signIn({ [A]: [...OWNER, "customer.view"] });
});
afterEach(endPage);

describe("Insights on the app's query client", () => {
  it.each(REFUSALS)(
    "Given customers who come back are refused (%s), then nothing is asked in a loop, and a 500 after it brings no name back",
    async (code) => {
      await open("/insights/customers");
      const held = shown().includes("Nina Alvarez");
      const before = asks(LIST);
      answerAll(LIST, code);

      await reloadAll();
      const refused = { page: shown(), asks: asks(LIST) };
      await longWait();
      const later = asks(LIST);
      answerAll(LIST, "internal_error");
      await reloadAll();

      expect(held).toBe(true);
      expect(since(before, refused.asks)).toEqual(twice(2));
      expect(later).toEqual(refused.asks);
      expect(refused.page).toContain("Reports couldn't load");
      expect(refused.page).not.toContain("Nina Alvarez");
      expect(shown()).toContain("Reports couldn't load");
      expect(shown()).not.toMatch(/Nina Alvarez|Hill Country Rentals/);
    },
  );

  it.each(REFUSALS)(
    "Given some cards of Insights stay refused (%s), then the month shows, their names don't, and nothing is asked in a loop",
    async (code) => {
      await open("/insights");
      const held = shown().includes("Nina Alvarez");
      const before = asks(CARDS);
      answerAll(CARDS, code);

      await reloadAll();
      const first = asks(CARDS);
      await longWait();

      expect(held).toBe(true);
      expect(since(before, first)).toEqual(twice(3));
      expect(asks(CARDS)).toEqual(first);
      expect(shown()).toContain("Where the money went");
      expect(shown()).not.toContain("Nina Alvarez");
    },
  );
});
