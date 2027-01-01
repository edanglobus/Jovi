// What Find reads (B934): the same searches Jobs and Customers use, over every business of the person. What is typed is
// a person's name or number, so it goes in the body, never in a route, and is forgotten when Find closes.
import {
  type BusinessActions,
  type CustomerSearchPage,
  codeOf,
  FIND_CUSTOMERS_ASKED,
  FIND_JOBS_ASKED,
  findAsk,
  foundJobs,
  type JobSearchPage,
  LATEST_CUSTOMERS,
  searchCustomers,
  searchJobs,
  valueOrThrow,
} from "@jovi/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { api } from "../../auth";
import { useBusinessTimeZones } from "../../shell";
import { createSearchBox } from "../search-box";

/** What was asked stays with its answer: rows of the text before may still show while the next one loads. */
type Answer<Page> = { asked: string | null; page: Page };

const FORGOTTEN = { gcTime: 0, staleTime: 0, placeholderData: keepPreviousData } as const;

const sees = (businesses: BusinessActions, action: "customer.view") =>
  Object.values(businesses).some((actions) => actions.includes(action));

export function useFind(businesses: BusinessActions) {
  const [typed, setTyped] = useState("");
  const [settled, setSettled] = useState("");
  const box = useMemo(() => createSearchBox({ onQuery: (q = "") => setSettled(q) }), []);
  useEffect(() => () => box.stop(), [box]);
  const asked = findAsk(settled);
  const seesCustomers = sees(businesses, "customer.view");

  const jobs = useQuery({
    queryKey: ["find", "jobs", asked],
    enabled: asked !== null,
    queryFn: async (): Promise<Answer<JobSearchPage>> => {
      const body = { q: asked ?? "", limit: FIND_JOBS_ASKED };
      return { asked, page: valueOrThrow(await api.call(searchJobs, { body })) };
    },
    ...FORGOTTEN,
  });
  const customers = useQuery({
    queryKey: ["find", "customers", asked],
    enabled: seesCustomers,
    queryFn: async (): Promise<Answer<CustomerSearchPage>> => {
      const body = {
        order: "last_job" as const,
        ...(asked === null
          ? { limit: LATEST_CUSTOMERS }
          : { q: asked, limit: FIND_CUSTOMERS_ASKED }),
      };
      return { asked, page: valueOrThrow(await api.call(searchCustomers, { body })) };
    },
    ...FORGOTTEN,
  });

  // Under "Nothing fits": in case it was a typing mistake. The same answer as before anything was typed.
  const latest = useQuery({
    queryKey: ["find", "latest"],
    enabled: seesCustomers && asked !== null,
    queryFn: async () => {
      const body = { order: "last_job" as const, limit: LATEST_CUSTOMERS };
      return valueOrThrow(await api.call(searchCustomers, { body }));
    },
    gcTime: 0,
  });

  const jobsRead = asked === null || jobs.isError ? undefined : jobs.data;
  const people = customers.isError ? undefined : customers.data;
  const found = foundJobs(jobsRead?.page);
  const timeZones = useBusinessTimeZones([
    ...new Set(found.shown.map(({ businessId }) => businessId)),
  ]);
  const failed = [jobs, customers].filter((read) => read.isError && !read.isFetching);
  const isSettled = findAsk(typed) === asked;
  const isLooking = !isSettled || jobs.isFetching || customers.isFetching;
  const shown = people?.page.items ?? [];
  const isNothing =
    asked !== null && !isLooking && failed.length === 0 && found.shown.length + shown.length === 0;
  return {
    typed,
    type: (text: string) => {
      setTyped(text);
      box.type(text);
    },
    asked,
    jobs: found,
    timeZones,
    customers: isNothing ? (latest.data?.items ?? []) : shown,
    moreCustomers: people?.asked ? people.page.total - people.page.items.length : 0,
    /** With nothing typed, or nothing that fits: the latest customers. */
    isLatest: people?.asked === null || isNothing,
    isNothing,
    problem:
      failed.length === 0
        ? null
        : failed.some(({ error }) => codeOf(error) === "service_unavailable")
          ? ("offline" as const)
          : ("failed" as const),
    retry: () => {
      for (const read of failed) void read.refetch();
    },
  };
}
