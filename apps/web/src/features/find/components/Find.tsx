// Find (B911): one field for jobs, customers, New job and the pages.
import { type BusinessActions, findAsk } from "@jovi/shared";
import { FindBox, StepWord, TextLink } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { t } from "../../../i18n";
import { stepCell } from "../../jobs";
import {
  firstBusinessWith,
  jobHref,
  type OpenNewJob,
  phoneText,
  useBusinessDay,
  useSettled,
} from "../../ui";
import { findCustomersQuery, findJobsQuery } from "../api";
import {
  actionsGroup,
  customersGroup,
  type FindPage,
  foundOf,
  jobsGroup,
  pagesGroup,
} from "../find";

type Props = {
  businesses: BusinessActions;
  pages: readonly FindPage[];
  onOpen: (href: string) => void;
  /** null: may not add one. */
  onNewJob: OpenNewJob | null;
  onClose: () => void;
};

/** Both reads for what is typed now; an answer to older words is never shown. */
function useFound(businesses: BusinessActions, typed: string) {
  const [now] = useState(() => new Date());
  // The ones Jobs and Customers show, so a row opens there.
  const jobsOf = firstBusinessWith(businesses, ["job.view_all"]);
  const customersOf = firstBusinessWith(businesses, ["customer.view", "job.view_all"]);
  const ask = findAsk(typed);
  const isSettled = useSettled(ask) === ask;
  const q = isSettled ? ask : null;
  const jobs = useQuery(findJobsQuery(jobsOf ?? "", jobsOf === null ? null : q));
  const customers = useQuery(
    findCustomersQuery(customersOf ?? "", customersOf === null ? null : q),
  );
  const { timeZone } = useBusinessDay(jobsOf);
  const reads = [jobs, customers];
  const failed = reads.filter((read) => read.isError && !read.isFetching);
  // Offline a read waits with no error.
  const isStuck = reads.some((read) => read.fetchStatus === "paused");
  return {
    now,
    timeZone,
    jobs: jobs.isError ? undefined : jobs.data,
    customers: customers.isError ? undefined : customers.data,
    isLooking: ask !== null && (!isSettled || jobs.isLoading || customers.isLoading),
    hasAsked: ask !== null,
    isStuck,
    hasFailed: failed.length > 0,
    retry: () => {
      for (const read of failed) void read.refetch();
    },
  };
}

export function Find({ businesses, pages, onOpen, onNewJob, onClose }: Props) {
  const [typed, setTyped] = useState("");
  const found = useFound(businesses, typed);
  const people = found.customers?.items ?? [];
  const [first] = people;
  const actions = actionsGroup(
    first ? { id: first.id, name: first.name ?? phoneText(first.phone) } : null,
    onNewJob !== null,
  );
  const goTo = pagesGroup(pages, typed);
  const groups = [
    jobsGroup(found.jobs, {
      now: found.now,
      timeZone: found.timeZone,
      stepOf: (job) => {
        const { color, words } = stepCell({ ...job, lateSince: null }, found.now);
        return <StepWord color={color}>{words}</StepWord>;
      },
    }),
    customersGroup(found.customers),
    ...(typed.trim() === "" ? [actions, goTo] : [goTo, actions]),
  ];
  const isNothing =
    found.hasAsked &&
    !found.isLooking &&
    !found.hasFailed &&
    !found.isStuck &&
    groups.every(({ id, items }) => id === "actions" || items.length === 0);

  const line = useRef<HTMLParagraphElement>(null);
  const again = () => {
    found.retry();
    // The button goes away: back to the field, whose keys move over the rows.
    line.current?.closest('[role="dialog"]')?.querySelector("input")?.focus();
  };
  const pick = (row: string) => {
    const { kind, id } = foundOf(row);
    onClose();
    if (kind === "job" && id) onOpen(jobHref(id));
    if (kind === "customer") onOpen(`/customers?customer=${id}`);
    if (kind === "page" && id) onOpen(id);
    if (kind === "newJob") {
      const one = people.find((customer) => customer.id === id);
      onNewJob?.(
        one && {
          businessId: one.businessId,
          phone: one.phone,
          name: one.name,
          address: one.lastAddress,
        },
      );
    }
  };

  return (
    <FindBox
      label={t("find.title")}
      placeholder={t("find.placeholder")}
      value={typed}
      onValueChange={setTyped}
      groups={groups}
      onPick={pick}
      onClose={onClose}
      isBusy={found.isLooking}
      keys={[
        { keys: ["↑", "↓"], words: t("find.key.move") },
        { keys: ["Enter"], words: t("find.key.open") },
        { keys: ["Esc"], words: t("find.key.close") },
      ]}
    >
      <p
        ref={line}
        role="status"
        style={{
          margin: "var(--space-md) 0 0",
          fontSize: "var(--font-size-body-small)",
          color: "var(--color-text-secondary)",
        }}
      >
        {isNothing ? t("find.nothing", { typed: typed.trim() }) : null}
        {found.isStuck ? t("find.offline") : null}
        {found.hasFailed ? (
          <>
            {t("find.failed")} <TextLink onClick={again}>{t("find.again")}</TextLink>
          </>
        ) : null}
      </p>
    </FindBox>
  );
}
