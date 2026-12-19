// Spec: agent-os/specs/2026-12-15-1050-compare-months (This month chips). Design This month: two
// chips beside the month chip. InsightsPanel is the page without hooks, so the chips are plain
// links (`<a href>`) that render without a router.
import type { MonthInsights, MonthNumbers } from "@jovi/shared";
import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { InsightsPanel } from "..";

type PanelProps = ComponentProps<typeof InsightsPanel>;

const numbers = (parts: Partial<MonthNumbers> = {}): MonthNumbers => ({
  revenueCents: 1842000,
  jobsDone: 142,
  jobsCanceled: 6,
  averageCents: 12972,
  cancelRateBasisPoints: 420,
  businessProfitCents: 987000,
  earningsCents: null,
  ...parts,
});

const november: MonthInsights = {
  timeZone: "America/Chicago",
  month: "2026-11",
  scope: "business",
  current: numbers(),
  previous: numbers({ revenueCents: 1644600 }),
  myMonth: null,
};

const props = (overrides: Partial<PanelProps> = {}): PanelProps => ({
  month: november,
  state: "ready",
  choices: [],
  menuOpen: false,
  showExport: false,
  exporting: false,
  canExport: false,
  banner: null,
  onMenu: () => undefined,
  onPick: () => undefined,
  onExport: () => undefined,
  onRetryExport: () => undefined,
  onRetry: () => undefined,
  ...overrides,
});

/** Each link's words and href, from the markup. */
const links = (html: string) =>
  [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/gs)].map(([, attributes = "", inner = ""]) => ({
    words: inner
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
    href: (/\bhref="([^"]*)"/.exec(attributes)?.[1] ?? "").replaceAll("&amp;", "&"),
  }));

describe("this month chips", () => {
  it('Given This month shows November 2026, when the chips show, then "vs Oct" links to `/insights/compare?month=2026-11&with=2026-10` and "Compare…" to `/insights/compare?month=2026-11&with=2025-11`', () => {
    const page = renderToString(<InsightsPanel {...props()} />);

    const found = links(page);

    expect(found).toContainEqual({
      words: "vs Oct",
      href: "/insights/compare?month=2026-11&with=2026-10",
    });
    expect(found).toContainEqual({
      words: "Compare…",
      href: "/insights/compare?month=2026-11&with=2025-11",
    });
  });
});
