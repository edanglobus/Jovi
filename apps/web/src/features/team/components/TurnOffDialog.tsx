import type { JobListItem, JobStatus } from "@jovi/shared";
import { Button, Dialog, FormNote } from "@jovi/ui/web";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { muted, text } from "../../ui";
import type { MemberView, OpenJobs } from "../hooks/use-member";
import { openJobLine } from "../member";

const box: CSSProperties = {
  alignSelf: "stretch",
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-xs)",
  padding: "var(--space-md)",
  borderRadius: "var(--radius-md)",
  background: "var(--color-background)",
  textAlign: "start",
};

/** On the way and arrived: started, so they stay with the tech when turned off (B256). */
const STARTED: ReadonlySet<JobStatus> = new Set<JobStatus>(["on_the_way", "arrived"]);

function JobGroup({
  title,
  jobs,
  timeZone,
}: {
  title: string;
  jobs: JobListItem[];
  timeZone: string;
}) {
  if (jobs.length === 0) return null;
  return (
    <>
      <p style={{ ...text("headline"), margin: 0 }}>{title}</p>
      {jobs.map((job) => (
        <p key={job.id} style={{ ...text("subhead"), margin: 0 }}>
          {openJobLine(job, timeZone)}
        </p>
      ))}
    </>
  );
}

/**
 * The tech's open jobs: those not yet started will need a tech again, started ones stay with the
 * tech (B256). Until the list loads, the team list's count stands in.
 */
function OpenJobsBox({ count, name, jobs }: { count: number; name: string; jobs: OpenJobs }) {
  if (jobs.state === "none") return null;
  if (jobs.state !== "ready") {
    return (
      <div style={box}>
        <p style={{ ...text("headline"), margin: 0 }}>
          {t("team.member.openJobs", { count, name })}
        </p>
        <p style={muted}>
          {t(
            jobs.state === "loading" ? "team.member.openJobsLoading" : "team.member.openJobsFailed",
          )}
        </p>
      </div>
    );
  }
  const back = jobs.jobs.filter((job) => !STARTED.has(job.status));
  const stay = jobs.jobs.filter((job) => STARTED.has(job.status));
  return (
    <div style={box}>
      <JobGroup
        title={t("team.member.jobsBack", { count: back.length })}
        jobs={back}
        timeZone={jobs.timeZone}
      />
      <JobGroup
        title={t("team.member.jobsStay", { count: stay.length, name })}
        jobs={stay}
        timeZone={jobs.timeZone}
      />
    </div>
  );
}

/** Turn off tech, Confirm (design): the safe choice first. */
export function TurnOffDialog({ view, name }: { view: MemberView; name: string }) {
  const count = view.member?.openJobs ?? 0;
  return (
    <Dialog
      role="alertdialog"
      open
      onOpenChange={(open) => {
        if (!open) view.onKeepOn();
      }}
      title={t("team.member.confirmTitle", { name })}
      description={t("team.member.confirmBody", { name })}
      footer={
        <>
          <Button size="sm" variant="secondary" onClick={view.onKeepOn} disabled={view.busy}>
            {t("team.member.keepOn", { name })}
          </Button>
          <Button size="sm" variant="destructive" onClick={view.onConfirmOff} disabled={view.busy}>
            {t("team.member.confirmOff")}
          </Button>
        </>
      }
    >
      <OpenJobsBox count={count} name={name} jobs={view.confirm.openJobs} />
      {view.confirm.failed ? <FormNote tone="error">{view.confirm.failed}</FormNote> : null}
    </Dialog>
  );
}
