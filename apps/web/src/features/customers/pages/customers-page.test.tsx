// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-15-0555-web-customers (Table). Design:
// design/web/new-customers-owner-and-dispatcher (Customers list Default and Long content).
// CustomersPanel is the page without hooks: data and state come in as props.
// B348: drawn in happy-dom, as `DataTable` asks the window's width.
// Assumed props: `page` (the searchCustomers answer; with more loaded, every held row in one), `state` ("loading" | "ready" | "empty" |
// "error" | "offline" | "stale" | "no_access"), `timeZone` (the business's), `search` (the box
// text), `selectedId` and the handlers below; drawer props, if any, are
// not needed while `selectedId` is null. Assumed markup: body rows are `<tr>` in `<tbody>`; a cut
// line is one element with the class `truncate` whose `title` holds the full text.
import type { CustomerListItem, CustomerSearchPage } from "@jovi/shared";
import type { ComponentProps } from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { html as escaped, wordsOn } from "../../../../test/react-tree";
import { CustomersPanel } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type PanelProps = ComponentProps<typeof CustomersPanel>;

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

let next = 0;
const customer = (parts: Partial<CustomerListItem> = {}): CustomerListItem => {
  next += 1;
  return {
    id: `0193b6a0-7c00-7000-8000-${String(next).padStart(12, "0")}`,
    businessId: BUSINESS,
    name: "Maria Gonzalez-Whitfield",
    company: null,
    phone: "+17185550142",
    pastJobCount: 6,
    spentCents: 124_000,
    lastAddress: "412 7th Ave",
    lastJob: { start: "2026-12-11T16:00:00.000Z", jobType: "Lockout" },
    ...parts,
  };
};

const answer = (
  items: CustomerListItem[],
  total = items.length,
  nextCursor: string | null = null,
): CustomerSearchPage => ({ items, nextCursor, total });

const noop = () => undefined;
const props = (overrides: Partial<PanelProps> = {}): PanelProps =>
  ({
    page: answer([customer()]),
    state: "ready",
    timeZone: "America/Chicago",
    search: "",
    selectedId: null,
    onSearch: noop,
    onSelect: noop,
    onCloseCustomer: noop,
    onMore: noop,
    onRetry: noop,
    ...overrides,
  }) as PanelProps;

/** The page's HTML in a wide window. */
function page(overrides: Partial<PanelProps> = {}) {
  const host = document.createElement("div");
  const root = createRoot(host);
  act(() => root.render(<CustomersPanel {...props(overrides)} />));
  const html = host.innerHTML;
  act(() => root.unmount());
  return html;
}

/** Readable words of each table body row, joined by one space. */
const tableRows = (html: string) =>
  [
    ...(html.match(/<tbody\b[^>]*>(.*?)<\/tbody>/s)?.[1] ?? "").matchAll(
      /<tr\b[^>]*>(.*?)<\/tr>/gs,
    ),
  ].map((match) =>
    wordsOn((match[0] ?? "").replace(/\s(?:placeholder|aria-label|alt|title)="[^"]*"/g, "")),
  );

/** Page text without tags, spaces collapsed. */
const plain = (html: string) =>
  wordsOn(html.replace(/\s(?:placeholder|aria-label|alt|title)="[^"]*"/g, ""))
    .join(" ")
    .replace(/\s+/g, " ");

// The dates below have no year while it is this one.
beforeEach(
  () => void vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-20T15:00:00Z") }),
);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("customers page table", () => {
  it('Given an answer row (Maria Gonzalez-Whitfield, +17185550142, 412 7th Ave, last job Dec 11 Lockout, 6 jobs, 124000 cents), when the page shows, then the row reads the name, "412 7th Ave", "Dec 11", "Lockout", "6" and "$1,240.00"', () => {
    const html = page({ page: answer([customer()]) });

    const [row] = tableRows(html);

    const words = row ?? [];
    const line = words.join(" ");
    const at = ["Maria Gonzalez-Whitfield", "412 7th Ave", "Dec 11", "Lockout", "$1,240.00"].map(
      (part) => line.indexOf(part),
    );
    expect(at.every((index) => index > -1)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(words).toContain("6");
    expect(line).not.toContain("555-0142");
  });

  it('Given a last job starting 2026-12-16 03:30 UTC in a business in America/Chicago, when its row shows, then the date reads "Dec 15", whatever the browser\'s time zone', () => {
    vi.stubEnv("TZ", "Asia/Tokyo");
    const late = customer({ lastJob: { start: "2026-12-16T03:30:00.000Z", jobType: "Rekey" } });

    const [row] = tableRows(page({ page: answer([late]), timeZone: "America/Chicago" }));

    expect(row?.join(" ")).toMatch(/Dec 15 Rekey/);
    expect(row?.join(" ")).not.toContain("Dec 16");
  });

  it('Given a customer with no name, no address, no job and 0 cents, when their row shows, then it reads the phone, "0", and "—" for the last job and what they paid', () => {
    const bare = customer({
      name: null,
      lastAddress: null,
      lastJob: null,
      pastJobCount: 0,
      spentCents: 0,
    });

    const [row] = tableRows(page({ page: answer([bare]) }));

    expect(row).toContain("718-555-0142");
    expect(row).not.toContain("No name");
    expect(row?.filter((word) => word === "—")).toHaveLength(2);
    expect(row).toContain("0");
    expect(row).not.toContain("$0.00");
  });

  it('Given a long name or address, when its row shows, then it stays on one line cut with "…" and its full text is in its title', () => {
    const longName = "Lakeshore Property Management Group of Greater Chicago LLC";
    const longAddress = "2100 North Lakeshore Drive, Building C, Suite 1400, Chicago";
    const html = page({
      page: answer([customer({ name: longName, lastAddress: longAddress })]),
    });

    const [body] = html.match(/<tbody\b[^>]*>.*?<\/tbody>/s) ?? [""];
    const tagOf = (words: string) =>
      body.match(new RegExp(`<\\w+[^>]*>(?=${escaped(words)}</\\w+>)`))?.[0] ?? "";

    for (const words of [longName, longAddress]) {
      expect(tagOf(words)).toMatch(/class="[^"]*\btruncate\b/);
      expect(tagOf(words)).toContain(`title="${escaped(words)}"`);
    }
  });

  it('Given an answer `total` of 412, when the page shows, then the footer reads "1 of 412 customers"', () => {
    const html = page({ page: answer([customer()], 412, "c2") });

    expect(plain(html)).toContain("1 of 412 customers");
  });
});
