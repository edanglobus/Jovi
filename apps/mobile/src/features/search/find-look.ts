// What Find shows (B934, design/v4/servlex-look/1-smart-fields.webp): a job as in Jobs with its day, and a customer with
// where they live. What is asked for, and which jobs come first, is the web's too: shared's find.ts.
import {
  type BusinessActions,
  businessClock,
  type CustomerListItem,
  customerListName,
  fieldOfTyped,
  type JobListItem,
  shortAddress,
  typedPhone,
} from "@jovi/shared";
import type { JobRowProps } from "@jovi/ui";
import { t } from "../../i18n";
import { jobRowRoute, type Me } from "../job-routes";
import { commas, dayAhead, dayText } from "../job-words";
import { rowLook } from "./jobs-look";

type Look = Pick<JobRowProps, "title" | "line" | "end">;

/** null for today, whose jobs say only the time; "Tomorrow"; "Dec 10". */
function dayOf(start: string, timeZone: string, now: Date): string | null {
  const { day } = businessClock(new Date(start), timeZone);
  const today = businessClock(now, timeZone).day;
  if (day === today) return null;
  const ahead = dayAhead(day, today);
  return ahead === t("search.tomorrow") ? ahead : dayText(start, timeZone);
}

/** Asked by its number: the row says it, so the person sees why it is here. */
const numberOf = ({ number }: JobListItem, asked: string) =>
  /^#?\d+$/.test(asked) && String(number).startsWith(asked.replace("#", "")) ? `#${number}` : null;

export function findJobRow(
  job: JobListItem,
  {
    asked,
    timeZone,
    now,
    businesses,
    me,
  }: {
    asked: string;
    /** Not read yet: no time is said, never a wrong one. */
    timeZone: string | undefined;
    now: Date;
    businesses: BusinessActions;
    me: Me;
  },
): { look: Look; opens: ReturnType<typeof jobRowRoute> } {
  const day = timeZone === undefined ? null : dayOf(job.start, timeZone, now);
  // The town would push the day of a done job out of the line.
  const place = job.address?.split(",")[0] ?? null;
  const inStreet = { ...job, address: place };
  const { title, line, end } = rowLook(inStreet, {
    timeZone: timeZone ?? "UTC",
    tech: null,
    day,
    why: null,
    moved: numberOf(job, asked),
  });
  const { top, ...step } = end ?? {};
  // A done job has its money there and its day in the line.
  const isTimed = timeZone !== undefined;
  const work = job.customerName ? job.jobType.name : null;
  return {
    look: {
      title,
      line: isTimed ? line : commas([work, place, numberOf(job, asked)]),
      end: { ...(isTimed && top && { top }), ...step },
    },
    opens: jobRowRoute(job, businesses[job.businessId] ?? [], job.businessId, me),
  };
}

/** The number while a number is typed, else where they live. */
export function findCustomerRow(customer: CustomerListItem, typed: string): Look {
  const phone = typedPhone(customer.phone);
  const { lastAddress } = customer;
  const isByPhone = typed !== "" && fieldOfTyped(typed) === "phone";
  const line = isByPhone || !lastAddress ? phone : shortAddress(lastAddress);
  return { title: customerListName(customer) ?? phone, line };
}

/** Who "New job for" is about: the first that fits, in a business where the person may add one. */
export const newJobFor = (
  customers: readonly CustomerListItem[],
  businesses: BusinessActions,
): CustomerListItem | undefined =>
  customers.find(({ businessId }) => businesses[businessId]?.includes("job.create"));

/** Where a job for someone new goes. */
export const firstWithNewJob = (businesses: BusinessActions): string | undefined =>
  Object.keys(businesses).find((id) => businesses[id]?.includes("job.create"));

/** Find is for who runs jobs or customers; a tech's own jobs are few, and Jobs has its search. */
export const canFind = (businesses: BusinessActions): boolean =>
  Object.values(businesses).some(
    (actions) => actions.includes("job.view_all") || actions.includes("customer.view"),
  );
