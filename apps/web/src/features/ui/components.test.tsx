// Spec: agent-os/specs/2026-12-14-2230-web-layout (Components).
// Design: design/components/15-web.png, 14-messages-and-overlays.png,
// design/web/01-dashboard-owner-and-dispatcher/ (loading, error, offline frames).
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { allOf, buttonNamed, expand, fire, html } from "../../../test/react-tree";
import {
  Banner,
  type BannerType,
  buttonStyle,
  Drawer,
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  PageHeader,
  StatCard,
  Table,
  TableRow,
} from ".";
import { DrawerPanel } from "./Drawer";
import { tabTarget } from "./drawer";

const columns = [
  { key: "customer", header: "Customer", cell: (row: Row) => row.customer },
  { key: "status", header: "Status", cell: (row: Row) => row.status },
];
type Row = { id: string; customer: string; status: string };
const rows: Row[] = [
  { id: "job-1", customer: "Dana Cole", status: "Open" },
  { id: "job-2", customer: "Sam Reyes", status: "Done" },
  { id: "job-3", customer: "Lee Park", status: "Open" },
];

/** The opening tag of each <tr> in the body, in order. */
const bodyRows = (page: string) =>
  [...page.matchAll(/<tr\b[^>]*>(?:<th\b)?/g)]
    .map((match) => match[0])
    .filter((tag) => !/<th/.test(tag));

describe("PageHeader", () => {
  it("Given a PageHeader with title, subtitle and an action, when it renders, then the title is the page's heading and the action sits at the inline end", () => {
    const page = renderToString(
      <PageHeader
        title="Jobs"
        subtitle="All jobs this week"
        actions={<button type="button">Export</button>}
      />,
    );

    expect(page).toMatch(/<h1\b[^>]*>Jobs<\/h1>/);
    expect(page).toContain("All jobs this week");
    expect(page.indexOf("Export")).toBeGreaterThan(page.indexOf("Jobs"));
    // B344: the door's PageHeader puts the actions at the end with a class, not an inline style.
    expect(page).toMatch(/\bjustify-between\b|\bms-auto\b/);
    expect(page).not.toMatch(/\b(left|right)\b/);
  });
});

describe("Table", () => {
  it("Given a Table with columns and rows, when it renders, then it shows a header row and one row per item", () => {
    const page = renderToString(<Table columns={columns} rows={rows} onSelect={() => undefined} />);

    expect(page.match(/<th\b/g)).toHaveLength(2);
    expect(page).toContain("Customer");
    expect(page).toContain("Status");
    expect(page.match(/<tr\b/g)).toHaveLength(rows.length + 1);
    expect(page).toContain("Dana Cole");
    expect(page).toContain("Lee Park");
  });

  it("Given a table row, when it is clicked or Enter is pressed on it, then onSelect gets that row's id", () => {
    const onSelect = vi.fn();
    const tree = expand(<Table columns={columns} rows={rows} onSelect={onSelect} />);
    const rowsInTree = allOf(tree).filter(
      (element) => element.type === "tr" && typeof element.props.onClick === "function",
    );

    fire(rowsInTree[1], "onClick");
    fire(rowsInTree[2], "onKeyDown", { key: "Enter", preventDefault: () => undefined });
    fire(rowsInTree[0], "onKeyDown", { key: "a", preventDefault: () => undefined });

    expect(rowsInTree).toHaveLength(rows.length);
    expect(onSelect.mock.calls).toEqual([["job-2"], ["job-3"]]);
    expect(rowsInTree.every((row) => row.props.tabIndex === 0)).toBe(true);
  });

  it("Given a selected row id, when the table renders, then that row is tinted and aria-selected is true, the others false", () => {
    const page = renderToString(
      <Table columns={columns} rows={rows} selectedId="job-2" onSelect={() => undefined} />,
    );
    const [first, selected, third] = bodyRows(page);

    expect(selected).toContain('aria-selected="true"');
    expect(selected).toContain("var(--color-accent-soft)");
    expect(first).toContain('aria-selected="false"');
    expect(third).toContain('aria-selected="false"');
    expect(first).not.toContain("var(--color-accent-soft)");
  });

  it("Given a Table without onSelect, when it renders, then its rows are read-only (no click, not focusable)", () => {
    const tree = expand(<Table columns={columns} rows={rows} />);
    const bodyTr = allOf(tree)
      .filter((element) => element.type === "tr")
      .slice(1);

    expect(bodyTr).toHaveLength(rows.length);
    expect(bodyTr.every((row) => row.props.onClick === undefined)).toBe(true);
    expect(bodyTr.every((row) => row.props.tabIndex === undefined)).toBe(true);
  });

  it("Given a read-only TableRow with no selected prop, when it renders, then it shows its cells unselected", () => {
    const html = renderToString(
      <table>
        <tbody>
          <TableRow row={rows[0] as Row} columns={columns} />
        </tbody>
      </table>,
    );

    expect(html).not.toContain("aria-selected");
    expect(html).toContain("<td");
  });
});

describe("Button", () => {
  it("Given the web's old accent Button, when it renders, then it uses the soft blue fill and its deep blue text", () => {
    expect(buttonStyle("accent")).toMatchObject({
      background: "var(--color-accent-fill)",
      color: "var(--color-accent-fill-ink)",
    });
  });
});

describe("Drawer", () => {
  const drawer = (
    <Drawer
      open
      title="Job 1042"
      onClose={() => undefined}
      footer={<button type="button">Save job</button>}
    >
      <p>Drawer body</p>
    </Drawer>
  );

  it("Given an open Drawer, when it renders, then it is a dialog named by its title, at the inline end, with a close button and a footer slot", () => {
    const page = renderToString(drawer);
    const dialog = page.match(/<[a-z]+\b[^>]*role="dialog"[^>]*>/)?.[0] ?? "";
    const labelledBy = dialog.match(/aria-labelledby="([^"]+)"/)?.[1];

    expect(dialog).not.toBe("");
    expect(dialog).toContain('aria-modal="true"');
    expect(
      dialog.includes('aria-label="Job 1042"') ||
        (labelledBy !== undefined && new RegExp(`id="${labelledBy}"[^>]*>Job 1042<`).test(page)),
    ).toBe(true);
    expect(page).toMatch(/inset-inline-end:0/);
    expect(page).toMatch(/<button\b[^>]*aria-label="Close"/);
    expect(page).toContain("Drawer body");
    expect(page).toContain("Save job");
    expect(page).not.toMatch(/\b(left|right)\b/);
  });

  it("Given an open drawer, when Escape is pressed or the close button is clicked, then onClose runs", () => {
    const onClose = vi.fn();
    const tree = expand(
      <DrawerPanel title="Job 1042" titleId="drawer-title" onClose={onClose}>
        <p>Drawer body</p>
      </DrawerPanel>,
    );
    const dialog = allOf(tree).find((element) => element.props.role === "dialog");

    fire(dialog, "onKeyDown", { key: "Enter" });
    expect(onClose).not.toHaveBeenCalled();
    fire(dialog, "onKeyDown", { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    fire(buttonNamed(tree, "Close"), "onClick");
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("Given an open drawer, when Tab is pressed on its last control or Shift+Tab on its first, then focus wraps inside the drawer", () => {
    const [close, field, save] = ["close", "field", "save"];
    const controls = [close, field, save];
    const preventDefault = vi.fn();

    expect(tabTarget({ key: "Tab", target: save, preventDefault }, controls)).toBe(close);
    expect(tabTarget({ key: "Tab", shiftKey: true, target: close, preventDefault }, controls)).toBe(
      save,
    );
    expect(tabTarget({ key: "Tab", target: "panel", preventDefault }, controls)).toBe(close);
    expect(preventDefault).toHaveBeenCalledTimes(3);
    expect(tabTarget({ key: "Tab", target: field, preventDefault }, controls)).toBeUndefined();
    expect(tabTarget({ key: "Escape", target: save, preventDefault }, controls)).toBeUndefined();
    expect(preventDefault).toHaveBeenCalledTimes(3);

    // Through the Drawer's own onKeyDown: Tab on its last control focuses the first.
    const first = { focus: vi.fn() };
    const last = { focus: vi.fn() };
    const dialog = allOf(
      expand(
        <DrawerPanel title="Job 1042" titleId="drawer-title" onClose={() => undefined}>
          <p>Drawer body</p>
        </DrawerPanel>,
      ),
    ).find((element) => element.props.role === "dialog");
    fire(dialog, "onKeyDown", {
      key: "Tab",
      target: last,
      currentTarget: { querySelectorAll: () => [first, last] },
      preventDefault,
    });
    expect(first.focus).toHaveBeenCalledTimes(1);
    expect(last.focus).not.toHaveBeenCalled();
  });
});

describe("EmptyState", () => {
  it("Given EmptyState with an action, when it renders, then it shows icon, title, body and the action button", () => {
    const onPress = vi.fn();
    const element = (
      <EmptyState
        icon="list"
        title="No jobs yet today"
        body="New jobs you create or accept show up here."
        action={{ label: "Create a job", onPress }}
      />
    );

    const page = renderToString(element);
    fire(buttonNamed(expand(element), "Create a job"), "onClick");

    expect(page).toContain("<svg");
    expect(page).toContain("No jobs yet today");
    expect(page).toContain("New jobs you create or accept show up here.");
    expect(page).toMatch(/<button\b[^>]*>(?:(?!<\/button>).)*Create a job/s);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe("LoadingState", () => {
  it('Given LoadingState, when it renders, then a status region says "Loading…" and skeleton blocks show', () => {
    const page = renderToString(<LoadingState />);

    expect(page).toMatch(/role="status"[^>]*>(?:(?!<\/).)*Loading…/s);
    expect((page.match(/data-skeleton/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
});

describe("ErrorState", () => {
  it('Given ErrorState, when "Try again" is pressed, then onRetry runs', () => {
    const onRetry = vi.fn();
    const element = <ErrorState onRetry={onRetry} />;

    fire(buttonNamed(expand(element), "Try again"), "onClick");

    expect(renderToString(element)).toContain("Try again");
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("Given ErrorState with a title, when it renders, then that title shows in place of the default one", () => {
    const page = renderToString(
      <ErrorState onRetry={() => undefined} title="Jobs couldn't load" />,
    );

    expect(page).toContain(html("Jobs couldn't load"));
    expect(page).not.toContain("Something went wrong");
  });

  it("Given ErrorState with a body and a least height, when it renders, then that body shows on a surface card of that height", () => {
    const page = renderToString(
      <ErrorState onRetry={() => undefined} body="Your jobs are safe." minBlockSize={480} />,
    );
    const plain = renderToString(<ErrorState onRetry={() => undefined} />);

    expect(page).toContain("Your jobs are safe.");
    expect(page).toMatch(/min-block-size:\s*480px/);
    expect(page).toMatch(/role="alert" style="[^"]*background:\s*var\(--color-surface\)/);
    expect(plain).not.toContain("min-block-size");
    expect(plain).not.toMatch(/role="alert" style="[^"]*background:/);
  });
});

describe("Banner", () => {
  const colorsByType: Record<BannerType, string> = {
    info: "var(--color-accent-soft)",
    warning: "var(--color-warning-soft)",
    error: "var(--color-danger-soft)",
    success: "var(--color-success-soft)",
    offline: "var(--color-soft)",
  };

  it.each(Object.entries(colorsByType) as [BannerType, string][])(
    "Given each Banner type (info, warning, error, success, offline), when it renders, then it shows its icon, title, body and action with that type's colors: %s",
    (type, background) => {
      const onPress = vi.fn();
      const element = (
        <Banner
          type={type}
          title="No tech has accepted yet"
          body="Offered to 3 techs 4 min ago."
          action={{ label: "Resend", onPress }}
        />
      );

      const page = renderToString(element);
      fire(buttonNamed(expand(element), "Resend"), "onClick");

      expect(page).toContain("<svg");
      expect(page).toContain("No tech has accepted yet");
      expect(page).toContain("Offered to 3 techs 4 min ago.");
      expect(page).toContain(background);
      for (const [other, otherBackground] of Object.entries(colorsByType)) {
        if (other !== type) expect(page).not.toContain(otherBackground);
      }
      expect(onPress).toHaveBeenCalledTimes(1);
    },
  );
});

describe("OfflineBanner", () => {
  it('Given OfflineBanner, when "Retry connection" is pressed, then onRetry runs', () => {
    const onRetry = vi.fn();
    const element = <OfflineBanner onRetry={onRetry} />;

    const page = renderToString(element);
    fire(buttonNamed(expand(element), "Retry connection"), "onClick");

    expect(page).toContain("<svg");
    expect(page).toContain(html("Retry connection"));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

// Spec: agent-os/specs/2026-12-22-0400-inter-font (B339): money digits line up.
describe("StatCard", () => {
  it("Given a StatCard, then its value has data-money", () => {
    const page = renderToString(<StatCard label="Revenue" value="$1,240" />);

    expect(page).toMatch(/<p[^>]*data-money[^>]*>\$1,240<\/p>/);
  });
});
