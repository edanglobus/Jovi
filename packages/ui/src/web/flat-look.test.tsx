// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Colors of every other web page, B913).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { compile } from "tailwindcss";
import { describe, expect, it, vi } from "vitest";
import {
  Button,
  Card,
  ChartCard,
  CompareTable,
  DataTable,
  EmptyNote,
  GroupCard,
  LineItems,
  ListRow,
  RankTable,
  StatStrip,
} from "./index";

// The table, not the cards under 900 px.
const media = vi.hoisted(() => ({ isWide: true }));
vi.mock("./use-media", () => ({ useMedia: () => media.isWide }));

const require = createRequire(import.meta.url);
const stylesPath = new URL("./styles.css", import.meta.url).pathname;
const build = async (names: string[]) =>
  (
    await compile(readFileSync(stylesPath, "utf8"), {
      base: dirname(stylesPath),
      loadStylesheet: async (id, base) => {
        const path = require.resolve(id, { paths: [base] });
        return { path, base: dirname(path), content: readFileSync(path, "utf8") };
      },
    })
  ).build(names);
const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const table = (
  <DataTable
    label="Techs"
    columns={[{ id: "name", header: "Tech", cell: (row: { id: string }) => row.id }]}
    groups={[{ id: "all", title: "Settle up", rows: [{ id: "Mike" }] }]}
    rowId={(row) => row.id}
    card={(row) => ({ start: row.id })}
  />
);

describe("The new look's cards and tables", () => {
  it("Given `flat:`, then it works only with the Servlex background, so a card over a picked drawing stays white", async () => {
    const css = await build(["flat:border-0"]);

    expect(css).toMatch(/\.flat\\:border-0:where\(\[data-background="?servlex"?\] \*\)/);
  });

  it("Given `look:`, then it works on every background of the new look", async () => {
    const css = await build(["look:normal-case"]);

    expect(css).toMatch(/\.look\\:normal-case:where\([^{]*data-new-look="?on/);
  });

  it.each([
    ["Card", <Card key="1">Words</Card>],
    ["ChartCard", <ChartCard key="2" title="By weekday" />],
    ["ChartCard, tinted", <ChartCard key="3" tint title="$10,474" />],
    ["StatStrip", <StatStrip key="4" items={[{ label: "Jobs", value: "4" }]} />],
    ["StatStrip, divided", <StatStrip key="5" divided items={[{ label: "Jobs", value: "4" }]} />],
    ["EmptyNote", <EmptyNote key="6" icon="calendar" title="No jobs" body="Add one" />],
    ["CompareTable", <CompareTable key="7" label="Months" columns={[]} rows={[]} />],
    [
      "LineItems",
      <LineItems
        key="8"
        label="Items"
        labels={{ item: "Item", quantity: "Qty", price: "Price", total: "Total" }}
        rows={[]}
        totals={[]}
      />,
    ],
  ])("Given a %s, then it is gray with no line and no shadow", (_name, node) => {
    const out = html(node);

    expect(out).toContain("flat:bg-bg-hover");
    expect(out).toContain("flat:border-transparent");
    expect(out).toContain("flat:shadow-none");
  });

  // B928
  it("Given a secondary button, then it is gray with no line in the new look and white in a dialog; the main one is as before", async () => {
    const quiet = html(<Button variant="secondary">Keep job</Button>);
    const css = await build(["look:in-data-dialog:bg-bg-surface"]);

    expect(quiet).toContain(
      "look:border-transparent look:bg-(--pill-fill,var(--color-bg-selected))",
    );
    expect(quiet).toContain("look:aria-pressed:bg-action-primary");
    expect(css).toMatch(/\[data-dialog\]/);
    expect(html(<Button>Save</Button>)).not.toContain("look:");
  });

  it("Given a GroupCard, then its title stands over the gray list, in a step's color when asked", () => {
    const out = html(
      <GroupCard title="You owe" titleStep="needsTech" total="$281.00">
        <ListRow title="Chris" />
      </GroupCard>,
    );

    expect(out).toMatch(/<section[^>]*flat:bg-transparent/);
    expect(out).toMatch(/<ul[^>]*flat:bg-bg-hover/);
    expect(out).toMatch(/<h2[^>]*text-step-needs-tech-text[^>]*>You owe<\/h2>/);
    expect(out).toMatch(/<h2.*<\/h2><span[^>]*>\$281\.00<\/span>/);
  });

  it("Given a table in a narrow window, then its title stands over the gray cards", () => {
    media.isWide = false;
    const out = html(table);
    media.isWide = true;

    expect(out).toMatch(/<section aria-label="Settle up"[^>]*flat:bg-transparent/);
    expect(out).toMatch(/<ul[^>]*flat:bg-bg-hover/);
  });

  it("Given a table, then its card and its bands go, and its column labels are not in capitals", () => {
    const out = html(table);

    expect(out).toMatch(/^<div class="[^"]*flat:border-transparent[^"]*flat:bg-transparent/);
    expect(out).toMatch(/<tr class="[^"]*bg-bg-selected[^"]*flat:bg-transparent/);
    expect(out).toMatch(/<th[^>]*look:normal-case/);
    expect(html(<RankTable columns={["Tech", "Jobs"]} rows={[]} />)).toContain("look:normal-case");
  });
});
