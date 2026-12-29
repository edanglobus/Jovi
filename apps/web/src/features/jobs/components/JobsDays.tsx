// Jobs in the new look (B910, design/v4/servlex-look/22-today-colors-web.webp): every job by day, one line
// each, with its step and how it was paid as solid cells. ADR 0028: JobsTable stands beside it until B920.
import type { JobsTablePage, JobsTableRow, UnpaidInvoice } from "@jovi/shared";
import {
  Button,
  EmptyState,
  JobListHead,
  JobListLine,
  type LineBox,
  StepCell,
  StepTitle,
} from "@jovi/ui/web";
import { useId, useState } from "react";
import { t } from "../../../i18n";
import { objects } from "../../brand";
import { useNow } from "../../ui";
import { cancelShown } from "../cancel";
import type { AskTechs } from "../hooks/use-ask-techs";
import type { CancelJobsView } from "../hooks/use-cancel-jobs";
import { jobRowId, useFocusOnMoved } from "../hooks/use-focus-on-moved";
import type { GiveJob, GiveTo } from "../hooks/use-give-job";
import type { GivenTogether } from "../hooks/use-given-together";
import type { JobsPages } from "../hooks/use-jobs-pages";
import type { DateFilter } from "../jobs";
import { footText, type ListGroup, type ListRow, listGroups } from "../list-look";
import { ChosenJobs } from "./ChosenJobs";
import { GiveCheck } from "./GiveCheck";
import { JobMenu } from "./JobMenu";
import { TechPick } from "./TechPick";

export interface JobsDaysProps {
  page: JobsTablePage;
  businessId: string;
  timeZone: string;
  date: DateFilter | null;
  me: string | null;
  canAssign: boolean;
  canCancel: boolean;
  techs: readonly GiveTo[];
  worksAlone: boolean;
  give: GiveJob<JobsTableRow>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onMarkPaid: (invoice: UnpaidInvoice) => void;
  /** One person got all of these. */
  onGiveMany: (jobs: readonly JobsTableRow[], to: GiveTo) => void;
  together: GivenTogether;
  cancelMany: CancelJobsView;
  asking: AskTechs;
  onCopyAddress: (address: string) => void;
  older: JobsPages["older"];
  /** The Not paid pill is on. */
  isUnpaidOnly: boolean;
  /** Nothing else is on: an empty list means that nobody owes anything. */
  onlyUnpaid: boolean;
  /** Null when there is nothing to clear. */
  onClearFilters: (() => void) | null;
}

export function JobsDays(props: JobsDaysProps) {
  const { page, date, me, give, older } = props;
  // Ticks each minute: how late a job is moves on with no new ask.
  const now = useNow();
  const { canAssign, worksAlone, isUnpaidOnly } = props;
  const groups = listGroups(page, { now, me, canAssign, worksAlone, isUnpaidOnly });
  const keepFocusOn = useFocusOnMoved(page);
  const onGive = ({ job }: ListRow, to: GiveTo) => {
    keepFocusOn(job.id);
    give.onGive(job, to);
  };
  const hasNames = !worksAlone || groups.some(({ rows }) => rows.some(({ tech }) => tech));
  const isEmpty = groups.length === 0;
  const { boxOf, allBox, chosen, onChosen } = useChosen(props, groups);
  const { together, cancelMany } = props;
  const askedId = give.question?.job.id;
  const isOneOfMany = askedId !== undefined && together.has(askedId);
  const said = chosen.length > 0 ? t("jobs.choose.count", { count: chosen.length }) : "";
  return (
    <JobMenu
      rows={groups.flatMap(({ rows }) => rows)}
      worksAlone={worksAlone}
      sending={give.sending}
      boxOf={boxOf}
      isCancelable={({ job }) => isCancelable(job, props)}
      onOpen={props.onSelect}
      onMarkPaid={({ unpaid }) => unpaid && props.onMarkPaid(unpaid)}
      onCopyAddress={props.onCopyAddress}
      onCancel={({ job, title }) => cancelMany.onOpen([{ id: job.id, title }])}
    >
      <section className="jobs-days" aria-label={t("jobs.title")} tabIndex={-1}>
        {isEmpty ? (
          <Nothing {...props} />
        ) : (
          <JobListHead
            labels={[
              t("jobs.list.time"),
              t("jobs.list.customer"),
              t("jobs.list.job"),
              hasNames ? t("jobs.list.tech") : "",
              t("jobs.list.step"),
              t("jobs.list.price"),
              t("jobs.list.money"),
            ]}
            box={allBox}
          />
        )}
        <p role="status" className="jobs-chosen-said">
          {said}
        </p>
        {chosen.length > 0 ? (
          <ChosenJobs
            chosen={chosen}
            techs={props.techs}
            me={me}
            canCancel={props.canCancel}
            onGive={(rows, to) => {
              const [first] = rows;
              if (first) keepFocusOn(first.job.id);
              props.onGiveMany(
                rows.map(({ job }) => job),
                to,
              );
              // What can't move stays chosen, to do something else with.
              onChosen(chosen.filter((row) => !rows.includes(row)));
            }}
            onCancel={() =>
              cancelMany.onOpen(chosen.map(({ job, title }) => ({ id: job.id, title })))
            }
            onClear={() => {
              // The bar goes, so the keyboard goes on from the list.
              focusOnBox(chosen[0]?.job.id);
              onChosen([]);
            }}
          />
        ) : null}
        {groups.map((group) => (
          <Day key={group.id} group={group} {...props} onGive={onGive} boxOf={boxOf} />
        ))}
        {isEmpty && !older ? null : (
          <div className="jobs-foot">
            <span>{isEmpty ? null : footText(page, date, older !== null)}</span>
            {older ? <Older older={older} /> : null}
          </div>
        )}
        {/* No calendar here: the question says when the tech is busy, not with which job. */}
        <GiveCheck
          give={give}
          me={me}
          calendar={null}
          isOneOfMany={isOneOfMany}
          onKept={({ id }) => {
            together.drop(id);
            // The bar that gave it is gone. After the question: it gives the focus back to nothing.
            if (isOneOfMany) requestAnimationFrame(() => focusOnBox(id));
          }}
          onPickAnother={({ id }) => {
            together.drop(id);
            props.onSelect(id);
          }}
        />
      </section>
    </JobMenu>
  );
}

const isCancelable = (
  { id, status, imported }: JobsTableRow,
  { canCancel, give }: Pick<JobsDaysProps, "canCancel" | "give">,
) => !give.sending.has(id) && cancelShown(status, canCancel && !imported);

const focusOnBox = (jobId = "") =>
  document
    .getElementById(jobRowId(jobId))
    ?.querySelector<HTMLElement>('[role="checkbox"]')
    ?.focus();

/** The lines that are chosen. One that leaves the list, or is closed, is not chosen any more. */
function useChosen(
  { canAssign, canCancel, worksAlone, give, cancelMany: { canceled } }: JobsDaysProps,
  groups: readonly ListGroup[],
) {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  // Let go as soon as they are canceled, not when the list has read again.
  const [seen, setSeen] = useState(canceled);
  if (seen !== canceled) {
    setSeen(canceled);
    setIds(new Set([...ids].filter((id) => !canceled.has(id))));
  }
  const canChoose = ({ job, canGive }: ListRow) =>
    !give.sending.has(job.id) &&
    ((canGive && !worksAlone) || isCancelable(job, { canCancel, give }));
  const rows = groups.flatMap((group) => group.rows).filter(canChoose);
  const chosen = rows.filter(({ job }) => ids.has(job.id));
  const onChosen = (next: readonly ListRow[]) => setIds(new Set(next.map(({ job }) => job.id)));
  // Set during render: one that comes back later, as under another filter, is not chosen again by itself.
  if (seen === canceled && chosen.length !== ids.size) onChosen(chosen);
  const has = (canAssign && !worksAlone) || canCancel;
  const boxOf = (row: ListRow): LineBox | null | undefined => {
    if (!has) return undefined;
    if (!canChoose(row)) return null;
    const { job, title } = row;
    return {
      label: t("jobs.choose.one", { name: title }),
      isOn: ids.has(job.id),
      onChange: (isOn) =>
        setIds((now) => new Set(isOn ? [...now, job.id] : [...now].filter((id) => id !== job.id))),
    };
  };
  const allBox: LineBox | null | undefined = !has
    ? undefined
    : rows.length === 0
      ? null
      : {
          label: t("jobs.choose.all"),
          isOn: chosen.length === rows.length,
          isMixed: chosen.length > 0 && chosen.length < rows.length,
          onChange: (isOn) => onChosen(isOn ? rows : []),
        };
  return { boxOf, allBox, chosen, onChosen };
}

/** Not `disabled` while it loads: the focus stays on it. */
function Older({ older: { onLoad, loading } }: { older: NonNullable<JobsPages["older"]> }) {
  return (
    <Button
      variant="tertiary"
      size="sm"
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      onClick={loading ? undefined : onLoad}
    >
      {t("jobs.older")}
    </Button>
  );
}

function Nothing({ onlyUnpaid, onClearFilters }: JobsDaysProps) {
  return (
    <EmptyState
      title={t(onlyUnpaid ? "jobs.emptyUnpaid" : "jobs.empty")}
      body={t(onlyUnpaid ? "jobs.emptyUnpaidBody" : "jobs.emptyBody")}
      object={onlyUnpaid ? objects.done : objects.search}
    >
      {onClearFilters ? (
        <Button variant="secondary" onClick={onClearFilters}>
          {t("jobs.clearFilters")}
        </Button>
      ) : null}
    </EmptyState>
  );
}

type RowActions = Omit<JobsDaysProps, "page" | "older"> & {
  onGive: (row: ListRow, to: GiveTo) => void;
  boxOf: (row: ListRow) => LineBox | null | undefined;
};

function Day({
  group: { title, color, end, rows },
  ...actions
}: { group: ListGroup } & RowActions) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <StepTitle id={id} color={color} {...(end && { end })}>
        {title}
      </StepTitle>
      <ul className="jobs-day-rows">
        {rows.map((row) => (
          <Line key={row.job.id} row={row} {...actions} />
        ))}
      </ul>
    </section>
  );
}

function Line({ row, ...actions }: { row: ListRow } & RowActions) {
  const { job, time, title, line, tech, canGive, step, price, paid, unpaid } = row;
  const isMoving = actions.give.sending.has(job.id) || actions.asking.isAsking(job.id);
  return (
    <JobListLine
      id={jobRowId(job.id)}
      box={actions.boxOf(row)}
      time={time}
      title={title}
      line={line}
      price={price}
      isOpen={job.id === actions.selectedId}
      isMoving={isMoving}
      onOpen={() => actions.onSelect(job.id)}
      step={<StepCell color={step.color}>{step.words}</StepCell>}
      who={
        tech || canGive ? (
          <TechPick
            row={row}
            worksAlone={actions.worksAlone}
            businessId={actions.businessId}
            me={actions.me}
            timeZone={actions.timeZone}
            calendar={null}
            isMoving={isMoving}
            onGive={(to) => actions.onGive(row, to)}
            onAsk={(techIds) => actions.asking.onAsk(job.id, title, techIds)}
          />
        ) : null
      }
      paid={
        unpaid ? (
          <Button
            variant="soft"
            size="sm"
            aria-label={t("jobs.button.markPaidFor", { name: title })}
            onClick={() => actions.onMarkPaid(unpaid)}
          >
            {t("jobs.button.markPaid")}
          </Button>
        ) : paid ? (
          <StepCell color={paid.color}>{paid.words}</StepCell>
        ) : null
      }
    />
  );
}
