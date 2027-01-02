// Test support (B507): a fake API with one world of customers and jobs. A test changes the world,
// or puts its own answer in place of a route's.
import type {
  CustomerCard,
  CustomerFilters,
  CustomerListItem,
  JobSearchRow,
  SavedCustomerFilter,
} from "@jovi/shared";
import { bad, good, never, seen } from "../../../test/screen.fake";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
export const MARIA = "0193b6a0-7c00-7000-8000-0000000000f1";
export const TOM = "0193b6a0-7c00-7000-8000-0000000000f2";
export const LOCKOUT = "0193b6a0-7c00-7000-8000-0000000000d1";
export const DANI = "0193b6a0-7c00-7000-8000-0000000000e1";
/** Dec 23, 9 PM in Chicago; already Dec 24 in UTC. */
export const NOW = "2026-12-24T03:00:00.000Z";
export const OWNER = ["customer.view", "customer.edit", "job.create", "job.view_all"];

export const item = (parts: Partial<CustomerListItem> = {}): CustomerListItem => ({
  id: MARIA,
  businessId: A,
  name: "Maria Lopez",
  company: null,
  phone: "+15551234567",
  pastJobCount: 4,
  spentCents: 68000,
  lastAddress: "2100 Ross Ave",
  lastJob: { start: "2026-12-24T02:00:00.000Z", jobType: "Lockout" },
  ...parts,
});

export const card = (parts: Partial<CustomerCard> = {}): CustomerCard => ({
  ...item(),
  email: "maria@example.com",
  properties: [],
  createdAt: "2026-03-10T16:00:00.000Z",
  ...parts,
});

export const job = (number: number, parts: Partial<JobSearchRow> = {}): JobSearchRow => ({
  id: `0193b6a0-7c00-7000-8000-00000000${number}`,
  businessId: A,
  number,
  status: "done",
  urgent: false,
  jobType: { name: "Lockout", icon: "car" },
  customerId: MARIA,
  customerName: "Maria Lopez",
  address: "2100 Ross Ave",
  techId: "0193b6a0-7c00-7000-8000-0000000000e1",
  techName: "Dani",
  start: "2026-12-24T02:00:00.000Z",
  closedAt: null,
  amountCents: 18500,
  paymentMethod: "cash",
  unpaidInvoice: null,
  quotedPriceCents: null,
  notes: null,
  ...parts,
});

export { bad, good, never };

type Input = {
  params?: { customerId?: string; businessId?: string };
  query?: { businessId?: string };
  body?: {
    cursor?: string;
    q?: string;
    businessId?: string;
    filters?: CustomerFilters;
    order?: string;
  };
};
type Answer = (input: Input) => unknown;

export function fakeApi() {
  const calls: { id: string; input: Input }[] = [];
  const world = {
    customers: [item()],
    customer: card(),
    jobs: [job(1042)],
    kept: [] as SavedCustomerFilter[],
    zones: { [A]: "America/Chicago", [B]: "Asia/Tokyo" } as Record<string, string>,
  };
  const jobsPage = () => ({ items: world.jobs, nextCursor: null, totals: [] });
  const routes: Record<string, Answer> = {
    searchCustomers: () =>
      good({ items: world.customers, nextCursor: null, total: world.customers.length }),
    listCustomerFilterChoices: () =>
      good({
        jobTypes: [{ id: LOCKOUT, name: "Lockout" }],
        cities: ["Dallas", "Plano"],
        techs: [{ id: DANI, name: "Dani" }],
      }),
    listSavedCustomerFilters: () => good({ savedFilters: world.kept }),
    saveCustomerFilters: ({ body }) => {
      const savedFilter = { id: TOM, updatedAt: NOW, ...body } as unknown as SavedCustomerFilter;
      world.kept = [savedFilter];
      return good({ savedFilter });
    },
    getCustomer: () => good({ customer: world.customer }),
    searchJobs: () => good(jobsPage()),
    searchJobsTable: () =>
      good({ ...jobsPage(), timeZone: world.zones[A], today: "2026-12-23", groups: [] }),
    getBusinessTimeZone: (input) =>
      good({ timeZone: world.zones[input.params?.businessId as string] }),
    editCustomer: (input) => {
      const { businessId: _, ...changes } = input.body as Record<string, unknown>;
      world.customer = { ...world.customer, ...changes };
      return good({ customer: world.customer });
    },
  };
  seen.api = (id, input) => {
    calls.push({ id, input: input as Input });
    const route = routes[id];
    if (!route) throw new Error(`the fake has no route ${id}`);
    return route(input as Input);
  };
  return {
    world,
    routes,
    calls,
    asked: (...ids: string[]) => calls.filter((call) => ids.includes(call.id)).map((c) => c.input),
    /** Either route that lists a customer's jobs. */
    jobAsks: () => calls.filter((call) => call.id.startsWith("searchJobs")).map((c) => c.input),
    jobsAnswer(answer: Answer) {
      routes.searchJobs = answer;
      routes.searchJobsTable = answer;
    },
  };
}

/** A page of the job search, good for either route. */
export const jobsGood = (items: unknown[], nextCursor: string | null = null) =>
  good({
    items,
    nextCursor,
    totals: [],
    groups: [],
    timeZone: "America/Chicago",
    today: "2026-12-23",
  });
