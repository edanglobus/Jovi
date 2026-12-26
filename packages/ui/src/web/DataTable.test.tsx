// @vitest-environment happy-dom
// B343: the web DataTable (TanStack Table): rows, selection, pages, empty.
// B372: groups, totals, two-line cells, open a row, row button, load older, cards under 900 px.
import { tokens } from "@jovi/tokens";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Badge,
  DataTable,
  type DataTableColumn,
  type DataTableProps,
  DataTableText,
  Menu,
} from "./index";

type Job = { id: string; title: string; amount: string };

const jobs: Job[] = Array.from({ length: 12 }, (_, i) => ({
  id: `job-${i + 1}`,
  title: `#${1000 + i + 1}`,
  amount: `$${(i + 1) * 10}.00`,
}));

const columns: DataTableColumn<Job>[] = [
  { id: "job", header: "Job", cell: (job) => job.title },
  { id: "amount", header: "Amount", cell: (job) => job.amount, align: "end" },
];

const base: DataTableProps<Job> = {
  label: "All jobs",
  columns,
  rows: jobs.slice(0, 3),
  rowId: (job) => job.id,
  pageLabel: (page, count) => `Page ${page} of ${count}`,
  previousLabel: "Previous",
  nextLabel: "Next",
};

function mount(node: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return {
    host,
    rerender: (next: React.ReactElement) => act(() => root.render(next)),
    bodyRows: () => [...host.querySelectorAll<HTMLElement>("tbody tr")],
    button: (name: string) =>
      [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name),
    box: (name: string) => {
      const label = [...host.querySelectorAll("label")].find((l) => l.textContent === name);
      return label ? host.querySelector<HTMLElement>(`[id="${label.htmlFor}"]`) : null;
    },
    done: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

const TEXT_STYLES = Object.entries(tokens.text).map(([key, style]) => ({
  name: `text-${key.replace(/([a-z])([A-Z0-9])/g, "$1-$2").toLowerCase()}`,
  size: style.fontSize,
  weight: Number(style.fontWeight),
}));

/** The class that decides a look: on the element itself, else on the closest parent. */
function nearest(node: Element | null | undefined, pattern: RegExp): string | undefined {
  for (let at = node; at; at = at.parentElement) {
    const found = [...at.classList].find((name) => pattern.test(name));
    if (found) return found;
  }
  return undefined;
}

/** Size, weight and color an element ends up with, from its classes and its parents'. */
function look(node: Element) {
  let size: number | undefined;
  let weight: number | undefined;
  for (let at: Element | null = node; at; at = at.parentElement) {
    const names = [...at.classList];
    const style = TEXT_STYLES.find((one) => names.includes(one.name));
    const px = names.map((name) => /^text-\[(\d+)px\]$/.exec(name)?.[1]).find(Boolean);
    const bold = names.map((name) => /^font-\[(\d+)\]$/.exec(name)?.[1]).find(Boolean);
    size ??= px ? Number(px) : style?.size;
    weight ??= bold ? Number(bold) : style?.weight;
  }
  return { size, weight, color: nearest(node, /^text-(text|status|money)-/) };
}

/** Height in px from `h-10` or `h-[40px]`. */
function heightOf(node: Element | null | undefined): number | undefined {
  for (const name of node?.classList ?? []) {
    const [, steps, px] = /^h-(?:(\d+)|\[(\d+)px\])$/.exec(name) ?? [];
    if (steps) return Number(steps) * 4;
    if (px) return Number(px);
  }
  return undefined;
}

/** The deepest element that holds exactly this text. */
function leaf(root: Element | null | undefined, text: string): HTMLElement {
  const found = [...(root?.querySelectorAll<HTMLElement>("*") ?? [])]
    .filter((node) => node.textContent === text)
    .at(-1);
  if (!found) throw new Error(`No element with the text "${text}"`);
  return found;
}

/** What a screen reader calls it. */
function nameOf(node: Element): string | null {
  const by = node.getAttribute("aria-labelledby");
  return (
    node.getAttribute("aria-label") ??
    (by ? (document.getElementById(by)?.textContent ?? null) : node.textContent)
  );
}

function buttonsNamed(root: Element | null | undefined, name: string): HTMLButtonElement[] {
  return [...(root?.querySelectorAll("button") ?? [])].filter((node) => nameOf(node) === name);
}

function buttonNamed(root: Element | null | undefined, name: string): HTMLButtonElement {
  const [button] = buttonsNamed(root, name);
  if (!button) throw new Error(`No button named "${name}"`);
  return button;
}

/** The table row or card row that holds this text. */
function rowOf(root: Element, text: string): HTMLElement {
  const row = leaf(root, text).closest<HTMLElement>("tr, li, [role=listitem]");
  if (!row) throw new Error(`"${text}" is not in a row`);
  return row;
}

/** The row itself, or its inner box, has the class. */
function has(row: Element, name: string): boolean {
  return row.classList.contains(name) || row.getElementsByClassName(name).length > 0;
}

function isBefore(first: Element, second: Element): boolean {
  return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

function click(node: HTMLElement | null | undefined) {
  if (!node) throw new Error("Nothing to click");
  act(() => node.click());
}

/** happy-dom answers matchMedia from this width, and tells listeners when it changes. */
function setWindowWidth(width: number) {
  const { happyDOM } = window as unknown as {
    happyDOM: { setViewport: (size: { width: number }) => void };
  };
  act(() => {
    // happy-dom misses the first change of a query that already matched; a resize syncs it.
    window.dispatchEvent(new Event("resize"));
    happyDOM.setViewport({ width });
  });
}

const cardRows = (host: Element) => [...host.querySelectorAll<HTMLElement>("li, [role=listitem]")];
const lists = (host: Element) => [...host.querySelectorAll<HTMLElement>("ul, ol, [role=list]")];
const sections = (host: Element) => [
  ...host.querySelectorAll<HTMLElement>("section, [role=region]"),
];
const bands = (host: Element) => [
  ...host.querySelectorAll<HTMLElement>('tbody th[scope="rowgroup"]'),
];

describe("@jovi/ui/web DataTable", () => {
  it("Given label, columns and rows, then a <table> named by the label shows one header cell per column and one row per row, each cell from cell(row)", () => {
    const view = mount(<DataTable {...base} />);
    const table = view.host.querySelector("table");
    expect(table?.getAttribute("aria-label")).toBe("All jobs");
    const headers = [...view.host.querySelectorAll("thead th")].map((th) => th.textContent);
    expect(headers).toEqual(["Job", "Amount"]);
    expect(view.bodyRows()).toHaveLength(3);
    expect(view.bodyRows()[0]?.textContent).toBe("#1001$10.00");
    view.done();
  });

  it("Given any DataTable, then the column label row is 40 px, white (bg-bg-surface) and sticky, with 11 px Medium capitals, 5% letter spacing and text-text-tertiary, and the header text itself is not changed to capitals", () => {
    const view = mount(<DataTable {...base} />);
    const head = view.host.querySelector("thead");
    const label = leaf(view.host.querySelector("thead"), "Job");

    expect(head?.className).toContain("sticky");
    expect(head?.className).toContain("top-0");
    expect(heightOf(view.host.querySelector("thead tr"))).toBe(40);
    expect(nearest(label, /^bg-bg-/)).toBe("bg-bg-surface");
    expect(look(label)).toEqual({ size: 11, weight: 500, color: "text-text-tertiary" });
    expect(nearest(label, /^(uppercase|normal-case)$/)).toBe("uppercase");
    expect(nearest(label, /^tracking-/)).toMatch(/^tracking-\[0?\.05em\]$/);
    expect(label.textContent).toBe("Job");
    view.done();
  });

  it("Given any DataTable, then body rows are 56 px with a hairline and hover bg-bg-hover", () => {
    const view = mount(<DataTable {...base} />);
    const row = view.bodyRows()[0];

    expect(heightOf(row)).toBe(56);
    expect(row?.className).toContain("border-border-default");
    expect(row?.className).toContain("hover:bg-bg-hover");
    view.done();
  });

  it("Given a wide table in a narrow card, then the table sits in its own scroll box (sideways, and down when the card's height is capped) so the sticky header sticks there", () => {
    const view = mount(<DataTable {...base} className="max-h-[400px]" />);
    const box = view.host.querySelector("table")?.parentElement;
    expect(box?.className).toContain("overflow-auto");
    expect(box?.className).toContain("min-h-0");
    expect(box?.querySelector("thead")?.className).toContain("sticky");
    expect(box?.parentElement?.className).toContain("flex-col");
    view.done();
  });

  it("Given a column width, then its header cell has that width in px", () => {
    const view = mount(
      <DataTable {...base} columns={[{ ...columns[0], width: 120 } as DataTableColumn<Job>]} />,
    );
    expect(view.host.querySelector<HTMLElement>("thead th")?.style.width).toBe("120px");
    view.done();
  });

  it('Given a column with align: "end", then its header and cells are end-aligned', () => {
    const view = mount(<DataTable {...base} />);
    const [jobHead, amountHead] = [...view.host.querySelectorAll("thead th")];
    expect(amountHead?.className).toContain("text-end");
    expect(jobHead?.className).not.toContain("text-end");
    expect(view.bodyRows()[0]?.querySelectorAll("td")[1]?.className).toContain("text-end");
    view.done();
  });

  it("Given selection, then each row has a checkbox named by rowLabel(row), and a click calls onSelectedChange with that row's id and marks the row aria-selected and bg-bg-brand-subtle", () => {
    const onSelectedChange = vi.fn();
    const view = mount(
      <DataTable
        {...base}
        selection={{
          selectAllLabel: "Select all jobs",
          rowLabel: (job) => `Select ${job.title}`,
          onSelectedChange,
        }}
      />,
    );
    const box = view.box("Select #1002");
    expect(box?.getAttribute("role")).toBe("checkbox");
    act(() => box?.click());
    expect(onSelectedChange).toHaveBeenLastCalledWith(["job-2"]);
    const row = view.bodyRows()[1];
    expect(row?.getAttribute("aria-selected")).toBe("true");
    expect(row?.classList.contains("bg-bg-brand-subtle")).toBe(true);
    expect(view.bodyRows()[0]?.getAttribute("aria-selected")).toBe("false");
    view.done();
  });

  it("Given selection, when some rows on the page are picked, then the header checkbox (named selectAllLabel) is mixed; a click on it picks every row on the page; a click when all are picked clears them", () => {
    const onSelectedChange = vi.fn();
    const props = {
      ...base,
      selection: {
        selectAllLabel: "Select all jobs",
        rowLabel: (job: Job) => `Select ${job.title}`,
        onSelectedChange,
      },
    };
    const view = mount(<DataTable {...props} />);
    const all = () => view.box("Select all jobs");
    expect(all()?.getAttribute("aria-checked")).toBe("false");
    act(() => view.box("Select #1001")?.click());
    expect(all()?.getAttribute("aria-checked")).toBe("mixed");
    act(() => all()?.click());
    expect(onSelectedChange).toHaveBeenLastCalledWith(["job-1", "job-2", "job-3"]);
    expect(all()?.getAttribute("aria-checked")).toBe("true");
    act(() => all()?.click());
    expect(onSelectedChange).toHaveBeenLastCalledWith([]);
    view.done();

    // Controlled: the caller's ids decide.
    const held = mount(
      <DataTable {...base} selection={{ ...props.selection, selected: ["job-3"] }} />,
    );
    expect(held.bodyRows()[2]?.getAttribute("aria-selected")).toBe("true");
    expect(held.box("Select all jobs")?.getAttribute("aria-checked")).toBe("mixed");
    held.done();
  });

  it("Given more rows than pageSize, then only one page shows, the footer says pageLabel(1, count), Previous is disabled on the first page, and Next shows page 2", () => {
    const view = mount(<DataTable {...base} rows={jobs} pageSize={5} />);
    expect(view.bodyRows()).toHaveLength(5);
    expect(view.host.textContent).toContain("Page 1 of 3");
    expect(view.button("Previous")?.disabled).toBe(true);
    act(() => view.button("Next")?.click());
    expect(view.host.textContent).toContain("Page 2 of 3");
    expect(view.bodyRows()[0]?.textContent).toContain("#1006");
    expect(view.button("Previous")?.disabled).toBe(false);
    act(() => view.button("Next")?.click());
    expect(view.bodyRows()).toHaveLength(2);
    expect(view.button("Next")?.disabled).toBe(true);
    view.done();
  });

  it("Given the table keeps its own pages, when pageSize changes later, then the new size applies", () => {
    const view = mount(<DataTable {...base} rows={jobs} pageSize={5} />);
    expect(view.bodyRows()).toHaveLength(5);
    view.rerender(<DataTable {...base} rows={jobs} pageSize={10} />);
    expect(view.bodyRows()).toHaveLength(10);
    expect(view.host.textContent).toContain("Page 1 of 2");
    view.done();
  });

  it("Given pageCount and page (pages from the API), then the rows are shown as given and Next calls onPageChange with the next page", () => {
    const onPageChange = vi.fn();
    const view = mount(
      <DataTable
        {...base}
        rows={jobs.slice(0, 7)}
        pageSize={7}
        page={2}
        pageCount={19}
        onPageChange={onPageChange}
      />,
    );
    expect(view.bodyRows()).toHaveLength(7);
    expect(view.bodyRows()[0]?.textContent).toContain("#1001");
    expect(view.host.textContent).toContain("Page 2 of 19");
    act(() => view.button("Next")?.click());
    expect(onPageChange).toHaveBeenLastCalledWith(3);
    act(() => view.button("Previous")?.click());
    expect(onPageChange).toHaveBeenLastCalledWith(1);
    view.done();
  });

  // B559: an empty table keeps its frame.
  it("Given no rows and empty, then the column heads stay, the empty node is the one row, and there is no footer", () => {
    const view = mount(<DataTable {...base} rows={[]} empty={<p>No jobs yet</p>} />);
    expect([...view.host.querySelectorAll("th")].map((th) => th.textContent)).toEqual([
      "Job",
      "Amount",
    ]);
    expect(view.bodyRows().map((row) => row.textContent)).toEqual(["No jobs yet"]);
    expect(view.host.querySelector("tbody td")?.getAttribute("colspan")).toBe("2");
    expect(view.button("Next")).toBeUndefined();
    expect(view.host.textContent).not.toContain("Page 1");
    view.done();
  });

  it("Given selection and no rows, then there is no box to pick every row", () => {
    const selection = { selectAllLabel: "Select all", rowLabel: (job: Job) => job.title };
    const view = mount(
      <DataTable {...base} rows={[]} selection={selection} empty={<p>No jobs yet</p>} />,
    );
    expect(view.box("Select all")).toBeNull();
    expect(view.host.querySelectorAll("th")).toHaveLength(2);
    view.done();
  });

  describe("B559: outline rows of a list that never had any", () => {
    const outlined = { ...base, rows: [], outline: true, empty: <p>Your first job goes here</p> };
    const hidden = (host: HTMLElement) => host.querySelectorAll('[aria-hidden="true"]');

    it("Given outline, then rows of bars follow the empty node, with no words, hidden from screen readers and still", () => {
      const view = mount(<DataTable {...outlined} />);
      const [first, ...bars] = view.bodyRows();
      expect(first?.textContent).toBe("Your first job goes here");
      expect(bars.length).toBeGreaterThan(1);
      for (const row of bars) {
        expect(row.getAttribute("aria-hidden")).toBe("true");
        expect(row.textContent).toBe("");
        expect(row.children).toHaveLength(2);
      }
      expect(view.host.innerHTML).not.toMatch(/animate-|data-skeleton/);
      view.done();
    });

    it("Given outline and rows, or no outline, then no outline row shows", () => {
      const full = mount(<DataTable {...outlined} rows={jobs.slice(0, 3)} />);
      expect(full.bodyRows()).toHaveLength(3);
      full.done();
      const plain = mount(<DataTable {...outlined} outline={false} />);
      expect(plain.bodyRows()).toHaveLength(1);
      plain.done();
    });

    it("Given next and rows, then it is the row after the last, with fewer outline rows under it (B560)", () => {
      const next = <p>Your first tech goes here</p>;
      const view = mount(<DataTable {...outlined} rows={jobs.slice(0, 1)} next={next} />);
      const [person, after, ...bars] = view.bodyRows();
      expect(person?.textContent).not.toBe("");
      expect(after?.textContent).toBe("Your first tech goes here");
      expect(bars.map((row) => row.getAttribute("aria-hidden"))).toEqual(["true", "true"]);
      view.done();

      setWindowWidth(390);
      const small = mount(
        <DataTable
          {...outlined}
          rows={jobs.slice(0, 1)}
          next={next}
          card={(job: Job) => ({ start: job.title })}
        />,
      );
      expect(small.host.textContent).toMatch(/.+Your first tech goes here$/);
      small.done();
      setWindowWidth(1024);
    });

    it("Given emptyPicture, then it shows under the outline rows, and never with rows", () => {
      const picture = { picture: <img src="asleep.webp" alt="" />, words: "Quiet." };
      const view = mount(<DataTable {...outlined} emptyPicture={picture} />);
      expect(view.host.querySelectorAll("img")).toHaveLength(1);
      view.rerender(<DataTable {...outlined} rows={jobs.slice(0, 3)} emptyPicture={picture} />);
      expect(view.host.querySelector("img")).toBeNull();
      view.done();
    });

    it("Given a window under 900 px and card, then the empty node, the outline and the picture show in one card, with no table", () => {
      setWindowWidth(390);
      const view = mount(
        <DataTable
          {...outlined}
          card={(job: Job) => ({ start: job.title })}
          emptyPicture={{ picture: <img src="asleep.webp" alt="" />, words: "Quiet." }}
        />,
      );
      expect(view.host.querySelector("table")).toBeNull();
      expect(view.host.textContent).toBe("Your first job goes hereQuiet.");
      expect(hidden(view.host).length).toBeGreaterThan(0);
      expect(view.host.querySelectorAll("img")).toHaveLength(1);
      view.done();
      setWindowWidth(1024);
    });
  });
});

// Spec: agent-os/specs/2026-12-22-2000-data-table-groups/acceptance.md (B372).
describe("@jovi/ui/web DataTable groups", () => {
  afterEach(() => {
    setWindowWidth(1024);
    document.body.replaceChildren();
  });

  const shared = { label: "All jobs", columns, rowId: (job: Job) => job.id };
  const groups = [
    { id: "needs-you", title: "Needs you", total: "2 jobs · $30.00", rows: jobs.slice(0, 2) },
    { id: "today", title: "Rest of today", total: "1 job · $30.00", rows: jobs.slice(2, 3) },
  ];
  const longGroups = [
    { id: "needs-you", title: "Needs you", rows: jobs.slice(0, 5) },
    { id: "today", title: "Rest of today", rows: jobs.slice(5) },
  ];
  const totals = {
    items: [
      { label: "Total", value: "$1,530.00" },
      { label: "Paid", value: "$835.00", tone: "success" as const },
      { label: "Unpaid", value: "$95.00", tone: "warning" as const },
    ],
    short: "8 jobs, $835 paid, $95 unpaid",
  };
  const openLabel = (job: Job) => `Open job ${job.title}`;
  const card = (job: Job) => ({
    start: <DataTableText top={job.title} bottom="Lockout" />,
    end: <DataTableText top={job.amount} />,
    note: <span>{`Note ${job.title}`}</span>,
    status: <Badge tone="success">{`Status ${job.title}`}</Badge>,
  });
  /** A row button on job #1001 only. */
  const actionOnFirst = (onSelect: () => void, busy = false) => ({
    columnLabel: "Next step",
    forRow: (job: Job) =>
      job.id === "job-1"
        ? { label: "Assign tech", name: `Assign tech to ${job.title}`, onSelect, busy }
        : null,
  });
  const selection = {
    selectAllLabel: "Select all jobs",
    rowLabel: (job: Job) => `Select ${job.title}`,
  };

  describe("Groups", () => {
    it('Given groups, then each group is its own <tbody>, in the order given, led by a <th scope="rowgroup"> over all columns with the title and the total, then its rows', () => {
      const view = mount(<DataTable {...shared} groups={groups} />);
      const bodies = [...view.host.querySelectorAll("tbody")];

      expect(bodies).toHaveLength(2);
      expect(
        bodies.map((body) => [...body.querySelectorAll("tr")].map((row) => row.textContent)),
      ).toEqual([
        ["Needs you2 jobs · $30.00", "#1001$10.00", "#1002$20.00"],
        ["Rest of today1 job · $30.00", "#1003$30.00"],
      ]);
      for (const body of bodies) {
        const band = body.querySelector("tr")?.querySelector("th");
        expect(band?.getAttribute("scope")).toBe("rowgroup");
        expect(band?.colSpan).toBe(view.host.querySelectorAll("thead th").length);
      }
      view.done();
    });

    it("Given a group band, then it is 48 px on bg-bg-selected, the title 16 px Semi Bold text-text-primary, the total 13 px Medium text-text-secondary at the end", () => {
      const view = mount(<DataTable {...shared} groups={groups} />);
      const [band] = bands(view.host);
      const title = leaf(band, "Needs you");
      const total = leaf(band, "2 jobs · $30.00");

      expect(heightOf(band) ?? heightOf(band?.parentElement)).toBe(48);
      expect(nearest(band, /^bg-bg-/)).toBe("bg-bg-selected");
      expect(look(title)).toEqual({ size: 16, weight: 600, color: "text-text-primary" });
      expect(look(total)).toEqual({ size: 13, weight: 500, color: "text-text-secondary" });
      expect(isBefore(title, total)).toBe(true);
      expect(nearest(total, /^(justify-between|ms-auto|text-end)$/)).toBeDefined();
      view.done();
    });

    it("Given a group without total, then the band shows only the title", () => {
      const view = mount(
        <DataTable
          {...shared}
          groups={[{ id: "today", title: "Today", rows: jobs.slice(0, 1) }]}
        />,
      );

      expect(bands(view.host).map((band) => band.textContent)).toEqual(["Today"]);
      view.done();
    });

    it("Given a group with no rows, then its band does not show; given every group is empty and empty, then empty shows under the column heads", () => {
      const noRows = { id: "none", title: "Yesterday", total: "0 jobs", rows: [] };
      const some = mount(<DataTable {...shared} groups={[...groups, noRows]} />);

      expect(bands(some.host)).toHaveLength(2);
      expect(some.host.textContent).not.toContain("Yesterday");
      some.done();

      const none = mount(<DataTable {...shared} groups={[noRows]} empty={<p>No jobs yet</p>} />);

      expect(none.bodyRows().map((row) => row.textContent)).toEqual(["No jobs yet"]);
      expect(none.host.querySelector("thead")).not.toBeNull();
      none.done();
    });

    it.each([1024, 390])(
      "Given a group with a note, a button and more at %i px, then the note is by the title, the button is named and works, and more is under the rows; with a button it shows with no rows",
      (width) => {
        setWindowWidth(width);
        const onSelect = vi.fn();
        const action = { label: "Settle up", name: "Settle up with Dani", onSelect };
        const view = mount(
          <DataTable
            {...shared}
            card={card}
            groups={[
              {
                id: "dani",
                title: "Dani owes $310.00",
                note: "6 jobs",
                action,
                more: <p>4 more jobs</p>,
                rows: jobs.slice(0, 2),
              },
              { id: "sam", title: "Sam owes $5.00", action, rows: [] },
            ]}
          />,
        );
        const title = leaf(view.host, "Dani owes $310.00");
        const note = leaf(view.host, "6 jobs");
        const more = leaf(view.host, "4 more jobs");

        act(() => buttonNamed(view.host, "Settle up with Dani").click());

        expect(onSelect).toHaveBeenCalledTimes(1);
        expect(title?.parentElement).toBe(note?.parentElement);
        expect(isBefore(leaf(view.host, "#1002"), more)).toBe(true);
        expect(isBefore(more, leaf(view.host, "Sam owes $5.00"))).toBe(true);
        view.done();
      },
    );

    it("Given groups with more than 10 rows, then every row shows and there is no Previous or Next", () => {
      const view = mount(<DataTable {...shared} groups={longGroups} />);

      expect(view.host.querySelectorAll("tbody td:first-child")).toHaveLength(12);
      expect(view.host.querySelectorAll("button")).toHaveLength(0);
      view.done();
    });

    it("Given groups and selection, then the header checkbox picks the rows of every group", () => {
      const onSelectedChange = vi.fn();
      const view = mount(
        <DataTable
          {...shared}
          groups={longGroups}
          selection={{ ...selection, onSelectedChange }}
        />,
      );

      click(view.box("Select all jobs"));

      expect(onSelectedChange).toHaveBeenLastCalledWith(jobs.map((job) => job.id));
      expect(view.box("Select all jobs")?.getAttribute("aria-checked")).toBe("true");
      view.done();
    });
  });

  describe("Totals strip", () => {
    it("Given totals, then each item shows its label and value above the column labels, a success value in text-money-positive, a warning value in text-status-warning, and short does not show", () => {
      const view = mount(<DataTable {...base} totals={totals} />);
      const head = view.host.querySelector("thead") as HTMLElement;

      for (const { label, value } of totals.items) {
        expect(isBefore(leaf(view.host, label), head), label).toBe(true);
        expect(isBefore(leaf(view.host, value), head), value).toBe(true);
      }
      expect(look(leaf(view.host, "$1,530.00")).color).toBe("text-text-primary");
      expect(look(leaf(view.host, "$835.00")).color).toBe("text-money-positive");
      expect(look(leaf(view.host, "$95.00")).color).toBe("text-status-warning");
      expect(view.host.textContent).not.toContain(totals.short);
      view.done();
    });
  });

  describe("Two-line cell", () => {
    it("Given DataTableText with top and bottom, then top is 14 px Medium text-text-primary and bottom is 13 px Regular text-text-tertiary", () => {
      const view = mount(<DataTableText top="Kevin Brooks" bottom="Car key" />);

      expect(look(leaf(view.host, "Kevin Brooks"))).toEqual({
        size: 14,
        weight: 500,
        color: "text-text-primary",
      });
      expect(look(leaf(view.host, "Car key"))).toEqual({
        size: 13,
        weight: 400,
        color: "text-text-tertiary",
      });
      view.done();
    });

    it('Given tone="error" or tone="warning", then only the last line is text-status-danger or text-status-warning; with no bottom that is top', () => {
      for (const [tone, color] of [
        ["error", "text-status-danger"],
        ["warning", "text-status-warning"],
      ] as const) {
        const two = mount(<DataTableText top="1:30 PM" bottom="40 min late" tone={tone} />);

        expect(look(leaf(two.host, "1:30 PM")).color).toBe("text-text-primary");
        expect(look(leaf(two.host, "40 min late")).color).toBe(color);
        two.done();

        const one = mount(<DataTableText top="1:30 PM" tone={tone} />);

        expect(look(leaf(one.host, "1:30 PM")).color).toBe(color);
        one.done();
      }
    });

    it("Given muted, then top is Regular text-text-tertiary", () => {
      const view = mount(<DataTableText top="No charge" muted />);

      expect(look(leaf(view.host, "No charge"))).toMatchObject({
        weight: 400,
        color: "text-text-tertiary",
      });
      view.done();
    });
  });

  // B345 (agent-os/specs/2026-12-22-2006-web-jobs-v4)
  describe("Long two-line cell", () => {
    it('Given `DataTableText` with a long `top` or `bottom`, then each is one line cut with "…" and the whole text is in the page for screen readers', () => {
      const long = "Alexandra Montgomery-Williams of the Lakeshore Property Group";
      const isCut = (node: Element) =>
        node.classList.contains("truncate") ||
        ["overflow-hidden", "text-ellipsis", "whitespace-nowrap"].every((name) =>
          node.classList.contains(name),
        );

      const view = mount(<DataTableText top={long} bottom={`${long} Ave`} />);

      expect(isCut(leaf(view.host, long))).toBe(true);
      expect(isCut(leaf(view.host, `${long} Ave`))).toBe(true);
      view.done();
    });
  });

  describe("Open a row", () => {
    it("Given a row open beside a narrow table, then a column with besideNeeds and the row action may go and the first one narrows; with none open, or a drawer that is not `beside`, every cell stays", () => {
      const columns = base.columns.map((one, i) =>
        i === 1 ? { ...one, besideNeeds: "wide" } : one,
      );
      const goes = (openId?: string, beside?: boolean) => {
        const view = mount(
          <DataTable
            {...base}
            columns={columns as typeof base.columns}
            rowOpen={{ label: openLabel, onOpen: () => undefined, openId, beside }}
            rowAction={{
              columnLabel: "Next step",
              forRow: () => ({ label: "Settle up", name: "Settle up", onSelect: () => undefined }),
            }}
          />,
        );
        const cells = [...view.host.querySelectorAll("tr")].map((row) =>
          [...row.children].map((cell) => /@max-.*(:hidden|:max-w-)/.test(cell.className)),
        );
        view.done();
        return cells[1];
      };

      const id = base.rowId(jobs[0] as Job);
      expect(goes(undefined, true)).toEqual([false, false, false]);
      expect(goes(id)).toEqual([false, false, false]);
      expect(goes(id, true)).toEqual([true, true, true]);
    });

    it("Given rowOpen, when a row is clicked, then onOpen is called once with that row", () => {
      const onOpen = vi.fn();
      const view = mount(<DataTable {...base} rowOpen={{ label: openLabel, onOpen }} />);

      click(leaf(view.host, "$20.00"));

      expect(onOpen.mock.calls).toEqual([[jobs[1]]]);
      view.done();
    });

    it("Given rowOpen, when a button, link or checkbox inside the row is clicked, or an item of a menu opened from the row, then onOpen is not called", () => {
      const onOpen = vi.fn();
      const onButton = vi.fn();
      const onItem = vi.fn();
      const view = mount(
        <DataTable
          {...base}
          rows={jobs.slice(0, 1)}
          columns={[
            ...columns,
            {
              id: "controls",
              header: "Controls",
              cell: () => (
                <>
                  <button type="button" onClick={onButton}>
                    <span>Text customer</span>
                  </button>
                  <a href="#map">Map</a>
                  <Menu label="Job actions" items={[{ label: "Cancel job", onSelect: onItem }]} />
                </>
              ),
            },
          ]}
          selection={selection}
          rowOpen={{ label: openLabel, onOpen }}
        />,
      );

      click(leaf(view.host, "Text customer"));
      click(leaf(view.host, "Map"));
      click(view.box("Select #1001"));
      click(buttonNamed(view.host, "Job actions"));
      click(document.querySelector<HTMLElement>('[role="menuitem"]'));

      expect(onButton).toHaveBeenCalledTimes(1);
      expect(onItem).toHaveBeenCalledTimes(1);
      expect(view.box("Select #1001")?.getAttribute("aria-checked")).toBe("true");
      expect(onOpen).not.toHaveBeenCalled();
      // The rest of the same row still opens it.
      click(leaf(view.host, "$10.00"));
      expect(onOpen).toHaveBeenCalledTimes(1);
      view.done();
    });

    it("Given rowOpen, then each row has one button named label(row), and a click on it calls onOpen once with that row", () => {
      const onOpen = vi.fn();
      const view = mount(<DataTable {...base} rowOpen={{ label: openLabel, onOpen }} />);

      expect(view.bodyRows().map((row) => [...row.querySelectorAll("button")].map(nameOf))).toEqual(
        [["Open job #1001"], ["Open job #1002"], ["Open job #1003"]],
      );

      click(buttonNamed(view.host, "Open job #1003"));

      expect(onOpen.mock.calls).toEqual([[jobs[2]]]);
      view.done();
    });

    it('Given openId, then only that row is bg-bg-brand-subtle, also on hover, and only its open button has aria-current="true"', () => {
      const view = mount(
        <DataTable {...base} rowOpen={{ label: openLabel, onOpen: vi.fn(), openId: "job-2" }} />,
      );
      const rows = view.bodyRows();

      expect(rows.map((row) => row.classList.contains("bg-bg-brand-subtle"))).toEqual([
        false,
        true,
        false,
      ]);
      expect(rows[1]?.classList.contains("hover:bg-bg-hover")).toBe(false);
      expect(nearest(rows[1], /^hover:bg-/) ?? "hover:bg-bg-brand-subtle").toBe(
        "hover:bg-bg-brand-subtle",
      );
      expect([...view.host.querySelectorAll("[aria-current]")].map(nameOf)).toEqual([
        "Open job #1002",
      ]);
      expect(buttonNamed(view.host, "Open job #1002").getAttribute("aria-current")).toBe("true");
      view.done();
    });

    it("Given openId changes, then the rows stay in place and the new row is marked", () => {
      const withOpen = (openId: string) => (
        <DataTable {...base} rowOpen={{ label: openLabel, onOpen: vi.fn(), openId }} />
      );
      const view = mount(withOpen("job-1"));
      const before = view.bodyRows();

      view.rerender(withOpen("job-3"));

      const after = view.bodyRows();
      expect(after).toHaveLength(3);
      expect(after.every((row, i) => row === before[i])).toBe(true);
      expect(after.map((row) => row.classList.contains("bg-bg-brand-subtle"))).toEqual([
        false,
        false,
        true,
      ]);
      expect([...view.host.querySelectorAll("[aria-current]")].map(nameOf)).toEqual([
        "Open job #1003",
      ]);
      view.done();
    });

    it("Given no rowOpen, then rows have no open button and a click does nothing", () => {
      const onOpen = vi.fn();
      const view = mount(<DataTable {...base} rowOpen={{ label: openLabel, onOpen }} />);
      expect(buttonsNamed(view.host, "Open job #1001")).toHaveLength(1);

      view.rerender(<DataTable {...base} />);
      const before = view.host.innerHTML;
      click(leaf(view.host, "$10.00"));

      expect(view.host.querySelectorAll("tbody button")).toHaveLength(0);
      expect(onOpen).not.toHaveBeenCalled();
      expect(view.host.innerHTML).toBe(before);
      view.done();
    });

    // Spec: agent-os/specs/2026-12-23-1931-web-customers-team-v4 (B348), Shared parts.
    it.each([1024, 899])(
      "Given `rowOpen.canOpen` answers false for a row, then it has no open button and a click does not open it, in the table and the cards; without `canOpen` every row opens: %s px",
      (width) => {
        setWindowWidth(width);
        const onOpen = vi.fn();
        const canOpen = (job: Job) => job.id !== "job-2";
        const withOpen = (rowOpen: object) => (
          <DataTable
            {...base}
            card={(job) => ({ start: job.title, end: job.amount })}
            rowOpen={{ label: openLabel, onOpen, ...rowOpen }}
          />
        );
        const view = mount(withOpen({ canOpen }));
        const openers = () =>
          [...view.host.querySelectorAll("[data-row-open]")].map((one) => nameOf(one));
        const some = openers();
        const pointers = ["$10.00", "$20.00"].map((text) =>
          rowOf(view.host, text).classList.contains("cursor-pointer"),
        );

        click(leaf(view.host, "$20.00"));
        click(leaf(view.host, "$30.00"));
        const opened = onOpen.mock.calls.map(([job]) => job.id);
        view.rerender(withOpen({}));
        click(leaf(view.host, "$20.00"));

        expect(some).toEqual(["Open job #1001", "Open job #1003"]);
        expect(pointers).toEqual([true, false]);
        expect(opened).toEqual(["job-3"]);
        expect(openers()).toEqual(["Open job #1001", "Open job #1002", "Open job #1003"]);
        expect(onOpen.mock.calls.at(-1)?.[0]).toEqual(jobs[1]);
        view.done();
      },
    );
  });

  describe("Row button", () => {
    it("Given rowAction, when forRow(row) returns an action, then the last cell shows a secondary sm Button with label, named name, without hover; when it returns null, the cell is empty", () => {
      const view = mount(<DataTable {...base} rowAction={actionOnFirst(vi.fn())} />);
      const [first, second] = view.bodyRows().map((row) => row.querySelector("td:last-child"));
      const button = buttonNamed(first, "Assign tech to #1001");

      expect(button.textContent).toBe("Assign tech");
      expect(button.classList.contains("border-border-strong")).toBe(true);
      expect(heightOf(button)).toBe(36);
      expect(nearest(button, /^(opacity-0|invisible|hidden|sr-only)$/)).toBeUndefined();
      expect(view.bodyRows()[1]?.querySelectorAll("td")).toHaveLength(3);
      expect(second?.textContent).toBe("");
      expect(second?.querySelector("button")).toBeNull();
      view.done();
    });

    it("Given a click on the row button, then onSelect is called once and onOpen is not", () => {
      const onSelect = vi.fn();
      const onOpen = vi.fn();
      const view = mount(
        <DataTable
          {...base}
          rowAction={actionOnFirst(onSelect)}
          rowOpen={{ label: openLabel, onOpen }}
        />,
      );

      click(buttonNamed(view.host, "Assign tech to #1001"));

      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onOpen).not.toHaveBeenCalled();
      view.done();
    });

    it("Given busy, then the button is aria-disabled, keeps focus, and a click does not call onSelect", () => {
      const onSelect = vi.fn();
      const onOpen = vi.fn();
      const withBusy = (busy: boolean) => (
        <DataTable
          {...base}
          rowAction={actionOnFirst(onSelect, busy)}
          rowOpen={{ label: openLabel, onOpen }}
        />
      );
      const view = mount(withBusy(false));
      const button = buttonNamed(view.host, "Assign tech to #1001");
      act(() => button.focus());

      view.rerender(withBusy(true));
      click(button);

      expect(button.getAttribute("aria-disabled")).toBe("true");
      expect(button.disabled).toBe(false);
      expect(document.activeElement).toBe(button);
      expect(onSelect).not.toHaveBeenCalled();
      expect(onOpen).not.toHaveBeenCalled();
      view.done();
    });

    it("Given rowAction, then its column header shows no text but has columnLabel for screen readers; given no rowAction, then there is no such column", () => {
      const view = mount(<DataTable {...base} rowAction={actionOnFirst(vi.fn())} />);
      const heads = [...view.host.querySelectorAll("thead th")];
      const last = heads.at(-1) as Element;

      expect(heads).toHaveLength(3);
      expect(nameOf(last)).toBe("Next step");
      if (last.textContent) {
        expect(nearest(leaf(view.host, "Next step"), /^sr-only$/)).toBe("sr-only");
      }

      view.rerender(<DataTable {...base} />);

      expect(view.host.querySelectorAll("thead th")).toHaveLength(2);
      expect(view.bodyRows()[0]?.querySelectorAll("td")).toHaveLength(2);
      view.done();
    });
  });

  // B345 (agent-os/specs/2026-12-22-2006-web-jobs-v4): Call is a real link.
  describe("Row link", () => {
    it("Given a row action with `href`, then it is a link with `label`, named `name`, in the table and the cards, and a click on it does not open the row", () => {
      // A `tel:` link must not take the test window away.
      const stayHere = (event: Event) => event.preventDefault();
      document.addEventListener("click", stayHere);
      for (const width of [1024, 899]) {
        setWindowWidth(width);
        const onOpen = vi.fn();
        const view = mount(
          <DataTable
            label="All jobs"
            columns={columns}
            rowId={(job) => job.id}
            rows={jobs.slice(0, 2)}
            card={(job) => ({ start: job.title })}
            rowOpen={{ label: openLabel, onOpen }}
            rowAction={{
              columnLabel: "Next step",
              forRow: (job) =>
                job.id === "job-1"
                  ? {
                      label: "Call Carlos",
                      name: "Call Carlos about #1001",
                      href: "tel:+13125550142",
                    }
                  : null,
            }}
          />,
        );

        const links = [...view.host.querySelectorAll("a")];
        click(links[0]);

        expect(view.host.querySelector("table") === null).toBe(width === 899);
        expect(links).toHaveLength(1);
        expect(links[0]?.getAttribute("href")).toBe("tel:+13125550142");
        expect(links[0]?.textContent).toBe("Call Carlos");
        expect(nameOf(links[0] as Element)).toBe("Call Carlos about #1001");
        expect(buttonsNamed(view.host, "Call Carlos about #1001")).toEqual([]);
        expect(onOpen).not.toHaveBeenCalled();
        view.done();
      }
      setWindowWidth(1024);
      document.removeEventListener("click", stayHere);
    });
  });

  describe("Load older", () => {
    it("Given loadMore, then the footer shows a tertiary Button with label, and a click calls onLoad once", () => {
      const onLoad = vi.fn();
      const view = mount(
        <DataTable {...shared} groups={groups} loadMore={{ label: "Show older jobs", onLoad }} />,
      );
      const button = buttonNamed(view.host, "Show older jobs");

      click(button);

      expect(isBefore(view.host.querySelector("table") as Element, button)).toBe(true);
      expect(button.classList.contains("text-text-link")).toBe(true);
      expect(onLoad).toHaveBeenCalledTimes(1);
      view.done();
    });

    it("Given loadMore.loading, then the button is aria-disabled and aria-busy, keeps focus, and a click does not call onLoad", () => {
      const onLoad = vi.fn();
      const withLoading = (loading: boolean) => (
        <DataTable
          {...shared}
          groups={groups}
          loadMore={{ label: "Show older jobs", onLoad, loading }}
        />
      );
      const view = mount(withLoading(false));
      const button = buttonNamed(view.host, "Show older jobs");
      act(() => button.focus());

      view.rerender(withLoading(true));
      click(button);

      expect(button.getAttribute("aria-disabled")).toBe("true");
      expect(button.getAttribute("aria-busy")).toBe("true");
      expect(button.disabled).toBe(false);
      expect(document.activeElement).toBe(button);
      expect(onLoad).not.toHaveBeenCalled();
      view.done();
    });

    it("Given footerNote and no loadMore, then the note shows and no button; given neither, then no footer", () => {
      const note = "3 of 3 jobs from the last 7 days";
      const view = mount(<DataTable {...shared} groups={groups} footerNote={note} />);
      const frame = () => view.host.firstElementChild;
      const parts = frame()?.childElementCount ?? 0;

      expect(isBefore(view.host.querySelector("table") as Element, leaf(view.host, note))).toBe(
        true,
      );
      expect(view.host.querySelectorAll("button")).toHaveLength(0);

      view.rerender(<DataTable {...shared} groups={groups} />);

      expect(view.host.textContent).not.toContain(note);
      expect(frame()?.childElementCount).toBe(parts - 1);
      view.done();
    });

    it("Given no rows, empty, and loadMore or footerNote, then the footer stays under empty and works, at any width, and the button keeps focus when the older rows arrive", () => {
      for (const width of [1024, 899]) {
        setWindowWidth(width);
        const onLoad = vi.fn();
        const withRows = (rows: Job[]) => (
          <DataTable
            {...shared}
            rows={rows}
            card={card}
            empty={<p>No jobs in the last 7 days</p>}
            footerNote="0 jobs from the last 7 days"
            loadMore={{ label: "Show older jobs", onLoad }}
          />
        );
        const view = mount(withRows([]));
        const empty = leaf(view.host, "No jobs in the last 7 days");
        const button = buttonNamed(view.host, "Show older jobs");

        expect(isBefore(empty, button)).toBe(true);
        expect(isBefore(empty, leaf(view.host, "0 jobs from the last 7 days"))).toBe(true);
        act(() => button.focus());
        click(button);
        expect(onLoad).toHaveBeenCalledTimes(1);

        view.rerender(withRows(jobs.slice(0, 2)));

        expect(view.host.textContent).not.toContain("No jobs in the last 7 days");
        expect(view.host.textContent).toContain("#1001");
        expect(document.activeElement).toBe(button);
        view.done();
      }
    });

    it("Given rows without page props, then every row shows, with no Previous or Next", () => {
      const view = mount(<DataTable {...shared} rows={jobs} />);

      expect(view.bodyRows()).toHaveLength(12);
      expect(view.host.querySelectorAll("button")).toHaveLength(0);
      view.done();
    });
  });

  describe("Under 900 px", () => {
    it("Given a window of 899 px, groups and card, then there is no <table>: each group is a section named by its title, with its band and a list of its rows; at 900 px the table shows", () => {
      setWindowWidth(899);
      const small = mount(<DataTable {...shared} groups={groups} card={card} />);

      expect(small.host.querySelector("table")).toBeNull();
      expect(sections(small.host).map(nameOf)).toEqual(["Needs you", "Rest of today"]);
      for (const [i, section] of sections(small.host).entries()) {
        const title = leaf(section, groups[i]?.title ?? "");
        expect(nearest(title, /^bg-bg-/)).toBe("bg-bg-selected");
        expect(leaf(section, groups[i]?.total ?? "")).toBeDefined();
        expect(lists(section)).toHaveLength(1);
        expect(cardRows(section)).toHaveLength(groups[i]?.rows.length ?? 0);
      }
      small.done();

      setWindowWidth(900);
      const wide = mount(<DataTable {...shared} groups={groups} card={card} />);

      expect(wide.host.querySelector("table")).not.toBeNull();
      expect(sections(wide.host)).toHaveLength(0);
      wide.done();
    });

    it("Given a card row, then it shows start, end, note and status, and its row button when forRow(row) returns one", () => {
      setWindowWidth(899);
      const view = mount(
        <DataTable {...shared} groups={groups} card={card} rowAction={actionOnFirst(vi.fn())} />,
      );
      const [first, second] = cardRows(view.host);

      for (const text of ["#1001", "Lockout", "$10.00", "Note #1001", "Status #1001"]) {
        expect(first?.textContent).toContain(text);
      }
      expect(buttonNamed(first, "Assign tech to #1001").textContent).toBe("Assign tech");
      expect(second?.textContent).toContain("Status #1002");
      expect(second?.querySelectorAll("button")).toHaveLength(0);
      view.done();
    });

    it("Given cards with rowOpen, then click, open button, openId and the row button work as in the table", () => {
      setWindowWidth(899);
      const onOpen = vi.fn();
      const onSelect = vi.fn();
      const view = mount(
        <DataTable
          {...shared}
          groups={groups}
          card={card}
          rowOpen={{ label: openLabel, onOpen, openId: "job-2" }}
          rowAction={actionOnFirst(onSelect)}
        />,
      );
      expect(view.host.querySelector("table")).toBeNull();

      click(leaf(view.host, "$30.00"));
      expect(onOpen.mock.calls).toEqual([[jobs[2]]]);

      click(buttonNamed(rowOf(view.host, "#1001"), "Open job #1001"));
      expect(onOpen.mock.calls).toEqual([[jobs[2]], [jobs[0]]]);

      click(buttonNamed(view.host, "Assign tech to #1001"));
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onOpen).toHaveBeenCalledTimes(2);

      expect(cardRows(view.host).map((row) => has(row, "bg-bg-brand-subtle"))).toEqual([
        false,
        true,
        false,
      ]);
      expect([...view.host.querySelectorAll('[aria-current="true"]')].map(nameOf)).toEqual([
        "Open job #1002",
      ]);
      view.done();
    });

    it("Given cards and totals, then only short shows, above the first card", () => {
      setWindowWidth(899);
      const view = mount(<DataTable {...shared} groups={groups} card={card} totals={totals} />);
      const [first] = sections(view.host);

      expect(isBefore(leaf(view.host, totals.short), first as Element)).toBe(true);
      expect(first?.textContent).not.toContain(totals.short);
      for (const { label, value } of totals.items) {
        expect(view.host.textContent).not.toContain(label);
        expect(view.host.textContent).not.toContain(value);
      }
      view.done();
    });

    it("Given cards with loadMore, footerNote or page props, then the footer shows under the last card and works as in the table", () => {
      setWindowWidth(899);
      const onLoad = vi.fn();
      const older = mount(
        <DataTable
          {...shared}
          groups={groups}
          card={card}
          loadMore={{ label: "Show older jobs", onLoad }}
          footerNote="3 of 3 jobs"
        />,
      );
      const lastCard = sections(older.host).at(-1) as Element;
      const button = buttonNamed(older.host, "Show older jobs");

      click(button);

      expect(isBefore(lastCard, button)).toBe(true);
      expect(lastCard.contains(button)).toBe(false);
      expect(isBefore(lastCard, leaf(older.host, "3 of 3 jobs"))).toBe(true);
      expect(onLoad).toHaveBeenCalledTimes(1);
      older.done();

      const paged = mount(<DataTable {...base} rows={jobs} pageSize={5} card={card} />);
      expect(cardRows(paged.host)).toHaveLength(5);

      click(paged.button("Next"));

      expect(paged.host.textContent).toContain("Page 2 of 3");
      expect(cardRows(paged.host)[0]?.textContent).toContain("#1006");
      paged.done();
    });

    it("Given rows and card, then the rows are in one card, a list named by label, with no band", () => {
      setWindowWidth(899);
      const view = mount(<DataTable {...shared} rows={jobs.slice(0, 3)} card={card} />);

      expect(view.host.querySelector("table")).toBeNull();
      expect(lists(view.host).map(nameOf)).toEqual(["All jobs"]);
      expect(cardRows(view.host)).toHaveLength(3);
      expect(view.host.getElementsByClassName("bg-bg-selected")).toHaveLength(0);
      view.done();
    });

    it("Given no rows and empty, then empty shows under 900 px too", () => {
      setWindowWidth(899);
      const empty = <p>No jobs yet</p>;
      const flat = mount(<DataTable {...shared} rows={[]} card={card} empty={empty} />);

      expect(flat.host.textContent).toBe("No jobs yet");
      flat.done();

      const grouped = mount(
        <DataTable
          {...shared}
          groups={[{ id: "today", title: "Today", rows: [] }]}
          card={card}
          empty={empty}
        />,
      );

      expect(grouped.host.textContent).toBe("No jobs yet");
      grouped.done();
    });

    it("Given no rows and no empty, then no card is drawn under 900 px", () => {
      setWindowWidth(899);
      const view = mount(<DataTable {...shared} rows={[]} card={card} />);

      expect(view.host.querySelector("table")).toBeNull();
      expect(lists(view.host)).toHaveLength(0);
      expect(view.host.getElementsByClassName("border")).toHaveLength(0);
      view.done();
    });

    it("Given no card, or selection, then the table stays under 900 px in its sideways scroll box", () => {
      setWindowWidth(899);
      const cards = mount(<DataTable {...base} card={card} />);
      expect(cards.host.querySelector("table")).toBeNull();
      cards.done();

      for (const props of [{}, { card, selection }]) {
        const view = mount(<DataTable {...base} {...props} />);
        const table = view.host.querySelector("table");

        expect(table?.parentElement?.className).toContain("overflow-auto");
        expect(view.bodyRows()).toHaveLength(3);
        expect(cardRows(view.host)).toHaveLength(0);
        view.done();
      }
    });

    it("Given the window crosses 900 px, then the view changes without a reload", () => {
      setWindowWidth(900);
      const view = mount(<DataTable {...shared} groups={groups} card={card} />);
      expect(view.host.querySelector("table")).not.toBeNull();

      setWindowWidth(899);

      expect(view.host.querySelector("table")).toBeNull();
      expect(cardRows(view.host)).toHaveLength(3);

      setWindowWidth(900);

      expect(view.host.querySelector("table")).not.toBeNull();
      expect(cardRows(view.host)).toHaveLength(0);
      view.done();
    });
  });
});

// Spec: agent-os/specs/2026-12-24-1130-web-field-table-details/acceptance.md (B444).
describe("@jovi/ui/web DataTable: an empty later page", () => {
  afterEach(() => {
    setWindowWidth(1024);
    document.body.replaceChildren();
  });

  const noRows = { ...base, rows: [], pageSize: 7 };
  const empty = <p>No jobs here</p>;

  it('Given pages from the API, page 3 of 3, no rows and empty, then empty shows and the footer stays: "Page 3 of 3", Next is disabled, and Previous calls onPageChange with 2', () => {
    const onPageChange = vi.fn();

    const view = mount(
      <DataTable {...noRows} page={3} pageCount={3} empty={empty} onPageChange={onPageChange} />,
    );

    expect(view.bodyRows().map((row) => row.textContent)).toEqual(["No jobs here"]);
    expect(view.host.textContent).toContain("Page 3 of 3");
    expect(view.button("Next")?.disabled).toBe(true);
    click(view.button("Previous"));
    expect(onPageChange.mock.calls).toEqual([[2]]);
    view.done();
  });

  it('Given page 2 with no rows and a pageCount that shrank to 1 or 0, then the footer says "Page 2 of 2" and Previous calls onPageChange with 1', () => {
    for (const pageCount of [1, 0]) {
      const onPageChange = vi.fn();

      const view = mount(
        <DataTable
          {...noRows}
          page={2}
          pageCount={pageCount}
          empty={empty}
          onPageChange={onPageChange}
        />,
      );

      expect(view.host.textContent, `pageCount ${pageCount}`).toContain("Page 2 of 2");
      click(view.button("Previous"));
      expect(onPageChange.mock.calls, `pageCount ${pageCount}`).toEqual([[1]]);
      view.done();
    }
  });

  it('Given page 2 or later with rows and pageCount 1, then the footer stays: "Page 2 of 2", and Previous calls onPageChange with 1', () => {
    const onPageChange = vi.fn();

    const view = mount(
      <DataTable
        {...noRows}
        rows={jobs.slice(0, 3)}
        page={2}
        pageCount={1}
        empty={empty}
        onPageChange={onPageChange}
      />,
    );

    expect(view.bodyRows()).toHaveLength(3);
    expect(view.host.textContent).toContain("Page 2 of 2");
    click(view.button("Previous"));
    expect(onPageChange.mock.calls).toEqual([[1]]);
    view.done();
  });

  it("Given page 3 with no rows and a pageCount that shrank to 1, then Previous calls onPageChange with 1", () => {
    const onPageChange = vi.fn();

    const view = mount(
      <DataTable {...noRows} page={3} pageCount={1} empty={empty} onPageChange={onPageChange} />,
    );

    click(view.button("Previous"));

    expect(onPageChange.mock.calls).toEqual([[1]]);
    view.done();
  });

  it("Given a window under 900 px, card, page 3 of 3, no rows and empty, then Previous is there and works", () => {
    setWindowWidth(899);
    const onPageChange = vi.fn();

    const view = mount(
      <DataTable
        {...noRows}
        card={(job: Job) => ({ start: job.title })}
        page={3}
        pageCount={3}
        empty={empty}
        onPageChange={onPageChange}
      />,
    );

    expect(view.host.querySelector("table")).toBeNull();
    expect(view.host.textContent).toContain("No jobs here");
    click(view.button("Previous"));
    expect(onPageChange.mock.calls).toEqual([[2]]);
    view.done();
  });

  it("Given page 1 with no rows and empty, then there is no footer, also when pageCount is more than 1", () => {
    for (const pageCount of [1, 3]) {
      const view = mount(<DataTable {...noRows} page={1} pageCount={pageCount} empty={empty} />);

      expect(view.button("Previous"), `pageCount ${pageCount}`).toBeUndefined();
      expect(view.button("Next"), `pageCount ${pageCount}`).toBeUndefined();
      expect(view.host.textContent, `pageCount ${pageCount}`).toBe("JobAmountNo jobs here");
      view.done();
    }
  });
});
