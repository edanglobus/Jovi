// @vitest-environment happy-dom
// B343: the web DataTable (TanStack Table): rows, selection, pages, empty.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { DataTable, type DataTableColumn, type DataTableProps } from "./index";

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

  it("Given the table, then the header row is 44 px, sticky at the top, on bg-bg-page with 12/500 labels, and body rows are 64 px with a hairline, hover bg-bg-hover", () => {
    const view = mount(<DataTable {...base} />);
    const head = view.host.querySelector("thead");
    const headRow = view.host.querySelector("thead tr");
    expect(head?.className).toContain("sticky");
    expect(head?.className).toContain("top-0");
    expect(headRow?.className).toContain("h-11");
    expect(headRow?.className).toContain("bg-bg-page");
    expect(view.host.querySelector("thead th")?.className).toContain("text-caption");
    const row = view.bodyRows()[0];
    expect(row?.className).toContain("h-16");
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

  it("Given selection, then each row has a checkbox named by rowLabel(row), and a click calls onSelectedChange with that row's id and marks the row aria-selected and bg-bg-selected", () => {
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
    expect(row?.className).toContain("bg-bg-selected");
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

  it("Given no rows and empty, then the empty node shows instead of the body and no footer", () => {
    const view = mount(<DataTable {...base} rows={[]} empty={<p>No jobs yet</p>} />);
    expect(view.host.textContent).toContain("No jobs yet");
    expect(view.host.querySelector("tbody")).toBeNull();
    expect(view.button("Next")).toBeUndefined();
    expect(view.host.textContent).not.toContain("Page 1");
    view.done();
  });
});
