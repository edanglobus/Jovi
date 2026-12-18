import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { Button, Dialog, muted, text } from "../../ui";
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

/** The tech's open jobs (they stay with the tech: turning off keeps their jobs, B29). */
function OpenJobsBox({ count, name, jobs }: { count: number; name: string; jobs: OpenJobs }) {
  if (jobs.state === "none") return null;
  return (
    <div style={box}>
      <p style={{ ...text("headline"), margin: 0 }}>{t("team.member.openJobs", { count, name })}</p>
      {jobs.state === "loading" ? <p style={muted}>{t("team.member.openJobsLoading")}</p> : null}
      {jobs.state === "failed" ? <p style={muted}>{t("team.member.openJobsFailed")}</p> : null}
      {jobs.state === "ready"
        ? jobs.jobs.map((job) => (
            <p key={job.id} style={{ ...text("subhead"), margin: 0 }}>
              {openJobLine(job, jobs.timeZone)}
            </p>
          ))
        : null}
    </div>
  );
}

/** Turn off tech, Confirm (design): the safe choice first. */
export function TurnOffDialog({ view, name }: { view: MemberView; name: string }) {
  const count = view.member?.openJobs ?? 0;
  return (
    <Dialog title={t("team.member.confirmTitle", { name })} onClose={view.onKeepOn}>
      <p style={{ ...text("body"), ...muted, margin: 0 }}>
        {t("team.member.confirmBody", { name })}
      </p>
      <OpenJobsBox count={count} name={name} jobs={view.confirm.openJobs} />
      {view.confirm.failed ? (
        <p role="alert" style={{ ...text("subhead"), margin: 0, color: "var(--color-danger)" }}>
          {view.confirm.failed}
        </p>
      ) : null}
      <div style={{ display: "flex", gap: "var(--space-sm)", alignSelf: "flex-end" }}>
        <Button variant="ghost" onPress={view.onKeepOn} disabled={view.busy}>
          {t("team.member.keepOn", { name })}
        </Button>
        <Button variant="danger" onPress={view.onConfirmOff} disabled={view.busy}>
          {t("team.member.confirmOff")}
        </Button>
      </div>
    </Dialog>
  );
}
