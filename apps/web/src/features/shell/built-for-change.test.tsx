// Spec: agent-os/specs/2026-12-14-2230-web-layout (Built for change). Covers features/shell and
// features/ui: words from t(), colors from tokens.css variables, start/end only.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BusinessActions } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { sourcesUnder, wordsOn } from "../../../test/react-tree";
import { en } from "../../i18n/en";
import { ErrorState, LoadingState, OfflineBanner } from "../ui";
import { AppShell, ComingSoonPage, NAV_SECTIONS, NotFoundPage } from ".";

/** The page's hook reads the browser. */
const look = vi.hoisted(() => ({ isNew: false }));
vi.mock("../appearance", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../appearance")>()),
  useIsNewLook: () => look.isNew,
}));

const featuresRoot = fileURLToPath(new URL("..", import.meta.url));
const sliceSources = () =>
  ["shell", "ui"]
    .flatMap((feature) => sourcesUnder(`${featuresRoot}${feature}`))
    .map((file) => ({ file, code: readFileSync(file, "utf8") }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const OWNER_ALL = {
  [A]: [
    "job.view_all",
    "customer.view",
    "balance.view_all",
    "analytics.view_all",
    "team.manage",
    "business.manage",
  ],
} as const satisfies BusinessActions;

/** The shell reads its business card and footer with TanStack Query (B344). */
const withQueries = (node: ReactNode) => (
  <QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>
);

describe("built for change", () => {
  it("Given the shell, components and pages of this slice, then every word comes from t() and every color from a tokens.css variable (no raw hex)", () => {
    const allTexts = new Set(
      Object.values(en).flatMap((entry) =>
        typeof entry === "string" ? [entry] : Object.values(entry),
      ),
    );
    const pages = [
      ...NAV_SECTIONS.map((section) =>
        renderToString(
          withQueries(
            <AppShell pathname={section.path} businesses={OWNER_ALL}>
              <ComingSoonPage section={section.key} />
            </AppShell>,
          ),
        ),
      ),
      renderToString(
        withQueries(
          <AppShell pathname="/nowhere" businesses={OWNER_ALL}>
            <NotFoundPage />
          </AppShell>,
        ),
      ),
      renderToString(<LoadingState />),
      renderToString(<ErrorState onRetry={() => undefined} />),
      renderToString(<OfflineBanner onRetry={() => undefined} />),
    ];
    const colorProperty =
      /(?:^|[\s{;,])(color|background(?:-color)?|backgroundColor|border(?:-[a-z]+)?-color|border[A-Z]?[a-z]*Color|border|outline|fill|stroke|box-shadow|boxShadow)\s*:\s*([^;}\n]+)/g;
    const rawColor =
      /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(|\b(?:white|black|red|green|blue|gray|grey|silver|orange|yellow|purple|pink)\b/i;
    const sources = sliceSources();

    const notFromT = pages.flatMap(wordsOn).filter((word) => word !== "404" && !allTexts.has(word));
    const rawColors = sources.flatMap(({ code }) =>
      [...code.matchAll(colorProperty)]
        .map((match) => match[0].trim())
        .filter((declaration) => rawColor.test(declaration)),
    );

    expect(notFromT).toEqual([]);
    expect(rawColors).toEqual([]);
    expect(sources.some(({ code }) => code.includes("var(--color-"))).toBe(true);
  });

  it("Given the styles of this slice, then they use start/end, never left/right (RTL lint)", () => {
    const leftRight =
      /\b(?:margin|padding|border)(?:Left|Right)\w*\s*:|\bborder(?:Top|Bottom)(?:Left|Right)Radius\s*:|[{,\s](?:left|right)\s*:|textAlign\s*:\s*["'](?:left|right)["']|\b(?:margin|padding|border)-(?:left|right)\b/;
    const sources = sliceSources();

    const offenders = sources.filter(({ code }) => leftRight.test(code)).map(({ file }) => file);

    expect(sources.length).toBeGreaterThan(5);
    expect(offenders).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B919).
  it("Given an address with no page, then the new look says nobody lives there, with a way to Today and silent pictures; today's look says 404", () => {
    const page = () =>
      renderToString(
        withQueries(
          <AppShell pathname="/nowhere" businesses={OWNER_ALL}>
            <NotFoundPage />
          </AppShell>,
        ),
      );
    const today = page();
    look.isNew = true;
    const next = page();
    look.isNew = false;

    expect(today).toContain("404");
    expect(today).not.toContain("lost-scene");
    expect(next).toMatch(/<h1[^>]*>Nobody lives at this address<\/h1>/);
    expect(next).toMatch(/<a[^>]*href="\/"[^>]*>.*?Go to Today/);
    expect(next).toMatch(/class="lost-scene" aria-hidden="true"/);
  });
});
