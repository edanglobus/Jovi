// Web CalendarList: the days of CalendarDay and CalendarWeek as a list by time, for a window with no room for
// their columns. Finished jobs of today are one line that opens.
// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs
import { useId } from "react";
import { Avatar } from "./Avatar";
import { Badge } from "./Badge";
import { BlockButton, type CalendarBlock, LOOKS, OPEN_BUTTON } from "./CalendarBlock";
import { stepLook } from "./CalendarStepBlock";
import { cn } from "./cn";

/** Words beside the cards: only as large as they are. */
const LINE = "pictured:w-fit pictured:rounded-[6px] pictured:bg-bg-card pictured:px-1.5";

export type CalendarListJob = Pick<
  CalendarBlock,
  "id" | "title" | "line" | "look" | "late" | "note" | "button" | "step" | "onOpen"
> & {
  /** "2:15 PM" */
  time: string;
  /** The job type, beside the customer; none when it is the title. */
  about?: string | undefined;
  /** Left out when it is the usual one (accepted). */
  status?: CalendarBlock["status"] | undefined;
  /** Who does it; none while it needs a tech. */
  tech?: string | undefined;
};

export type CalendarListDay = {
  /** `yyyy-mm-dd` */
  id: string;
  /** "Tomorrow", "Tue, Dec 29"; left out when one day shows. */
  title?: string | undefined;
  /** In place of the jobs when there are none. */
  empty?: string | undefined;
  /** The finished jobs over the now line, as "5 done". */
  done?: { words: string; action: string; isOpen: boolean; onToggle: () => void } | undefined;
  /** The jobs that started, before the now line. */
  started: readonly CalendarListJob[];
  /** "12:02 PM", today only. */
  now?: string | undefined;
  ahead: readonly CalendarListJob[];
};

export function CalendarList({ label, days }: { label: string; days: readonly CalendarListDay[] }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
    <div role="group" aria-label={label} className="flex flex-col gap-6 font-sans">
      {days.map((day) => (
        <Day key={day.id} day={day} />
      ))}
    </div>
  );
}

function Day({ day: { title, empty, done, started, now, ahead } }: { day: CalendarListDay }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      {title ? (
        <h3 className={cn("m-0 text-body font-[600] text-text-primary", LINE)}>
          {title}
          {empty ? (
            <span className="ms-2 text-body-small font-[400] text-text-tertiary">{empty}</span>
          ) : null}
        </h3>
      ) : null}
      {done ? (
        <button
          type="button"
          aria-expanded={done.isOpen}
          onClick={done.onToggle}
          className="m-0 box-border flex min-h-11 w-full cursor-pointer items-center justify-between rounded-control border-0 bg-bg-selected px-3.5 font-sans text-label text-text-secondary outline-none focus-visible:ring-4 focus-visible:ring-focus-ring"
        >
          {done.words} <span className="font-[600] text-text-link">{done.action}</span>
        </button>
      ) : null}
      {empty && !title ? (
        <p className={cn("m-0 py-2 text-body-small text-text-tertiary", LINE)}>{empty}</p>
      ) : null}
      <Jobs jobs={started} />
      {now ? (
        <div className="flex items-center gap-2 text-caption font-[600] text-text-primary tabular-nums">
          <span className={LINE}>{now}</span>
          <span aria-hidden="true" className="h-px flex-1 bg-text-primary" />
        </div>
      ) : null}
      <Jobs jobs={ahead} />
    </section>
  );
}

function Jobs({ jobs }: { jobs: readonly CalendarListJob[] }) {
  if (jobs.length === 0) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {jobs.map((job) => (
        <Job key={job.id} job={job} />
      ))}
    </ul>
  );
}

const TITLE = { open: "text-text-primary", closed: "text-text-secondary" };

function Job({ job }: { job: CalendarListJob }) {
  const details = useId();
  const { about, button, late, line, look, note, status, step, tech, time, title } = job;
  return (
    <li className="flex gap-3" data-job={job.id}>
      <span className="w-[62px] shrink-0 pt-3 text-end text-[13px] leading-5 font-[500] whitespace-nowrap text-text-secondary tabular-nums">
        <span className={cn("inline-block", LINE)}>{time}</span>
      </span>
      <div
        className={cn(
          "relative box-border flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 rounded-control border px-3.5 py-2.5",
          step ? cn("border-transparent", stepLook(step)) : LOOKS[look],
        )}
      >
        <div className="min-w-0 flex-[1_1_150px]">
          <button
            type="button"
            onClick={job.onOpen}
            aria-describedby={details}
            className={cn(
              OPEN_BUTTON,
              "text-body leading-6",
              step ? "text-inherit" : TITLE[look === "closed" ? "closed" : "open"],
            )}
          >
            {title}
            {about ? (
              <span className={cn("font-[400]", !step && "text-text-secondary")}>, {about}</span>
            ) : null}
          </button>
          <div id={details} className="text-[13px] leading-[18px]">
            <p className={cn("m-0", !step && "text-text-tertiary")}>{line}</p>
            {step ? <p className="m-0 mt-0.5 font-[500]">{step.words}</p> : null}
            {note ? <p className="m-0 mt-0.5 font-[500] text-status-warning">{note}</p> : null}
            {status && !step ? (
              <Badge
                tone={status.tone}
                hollow={status.hollow}
                className="mt-0.5 gap-2 text-[13px] leading-[18px] font-[400] text-text-primary"
              >
                {status.words}
              </Badge>
            ) : null}
            {late ? <p className="m-0 mt-0.5 text-status-danger">{late}</p> : null}
          </div>
        </div>
        {button ? <BlockButton button={button} /> : null}
        {tech ? (
          <Avatar
            name={tech}
            size="sm"
            {...(step && { className: "bg-bg-surface text-text-primary" })}
          />
        ) : null}
      </div>
    </li>
  );
}
