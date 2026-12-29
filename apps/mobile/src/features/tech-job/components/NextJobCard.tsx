// The next job on a tech's Today (B352, design/v4/ux-review/phone-tech-today.png) with its one main
// button and Call, or the place where it will show (design/v4/empty-states/phone-tech-today.png). A
// move goes as on the job page (use-job-work.ts); after On my way, directions open.
import { Button, EmptyRow, FormNote, GroupCard, OutlineRows } from "@jovi/ui";
import { t } from "../../../i18n";
import { DoNowButton, type NowJob } from "../../do-now";
import { ReadNote } from "../../shell";
import { useMoveThere } from "../hooks/use-move-there";
import type { useTechDay } from "../hooks/use-tech-day";
import type { NextJob as Job } from "../tech-today";
import { jobNotes } from "./JobActions";
import { LocationQuestions } from "./LocationQuestions";
import { CardButtons, TodayCard } from "./TodayCard";

type OnDoNow = (job: NowJob) => void;

export function NextJob({
  day,
  problem,
  refetch,
  onDoNow,
}: ReturnType<typeof useTechDay> & { onDoNow: OnDoNow }) {
  if (problem) {
    const retry = { label: problem.action, onPress: refetch };
    return <ReadNote text={problem.title} retry={retry} />;
  }
  if (!day) return <ReadNote text={t("techToday.loading")} />;
  if (day.next) return <NextJobCard key={day.next.jobId} job={day.next} onDoNow={onDoNow} />;
  return (
    <GroupCard title={t("techToday.nextJob")}>
      <EmptyRow icon="briefcase" title={day.empty ?? ""} body={t("techToday.emptyBody")} />
      <OutlineRows rows={2} />
    </GroupCard>
  );
}

function NextJobCard({ job, onDoNow }: { job: Job; onDoNow: OnDoNow }) {
  const { jobId, businessId, address, label, when, title, line, step, now, call, href } = job;
  const { onStep, open, moving, moved, hasLinkFailed, questions } = useMoveThere({
    businessId,
    jobId,
    address,
  });
  const notes = jobNotes(moved, false, hasLinkFailed);
  const nameFor = (button: string) => t("today.buttonFor", { button, title });
  return (
    <>
      <TodayCard label={label} tone="job" end={when} title={title} line={line} href={href}>
        {notes.map(({ text, isError }) => (
          <FormNote key={text} {...(isError ? { tone: "error" } : { announce: true })}>
            {text}
          </FormNote>
        ))}
        {step || now || call ? (
          <CardButtons
            main={
              step ? (
                <Button
                  icon={step.to === "on_the_way" ? "directions" : "check"}
                  aria-label={nameFor(step.label)}
                  loading={moving}
                  loadingLabel={t("working.saving")}
                  onPress={() => onStep(step.to)}
                >
                  {step.label}
                </Button>
              ) : now ? (
                <DoNowButton job={now} size="xl" onPress={onDoNow} />
              ) : null
            }
            side={
              call ? (
                <Button
                  variant="secondary"
                  icon="phone"
                  aria-label={nameFor(t("techJob.call"))}
                  onPress={() => open(call)}
                >
                  {t("techJob.call")}
                </Button>
              ) : null
            }
          />
        ) : null}
      </TodayCard>
      <LocationQuestions {...questions} />
    </>
  );
}
