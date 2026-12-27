// The next job on a tech's Today (B352, design/v4/ux-review/phone-tech-today.png) with its one main
// button and Call, or the place where it will show (design/v4/empty-states/phone-tech-today.png). A
// move goes as on the job page (use-job-work.ts); after On my way, directions open.
import { Button, EmptyRow, FormNote, GroupCard, OutlineRows } from "@jovi/ui";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Modal, Platform } from "react-native";
import { t } from "../../../i18n";
import { DoNowButton, type NowJob } from "../../do-now";
import { openDirections } from "../../map-apps";
import { ReadNote, sheetHandoff } from "../../shell";
import { useJobWork } from "../hooks/use-job-work";
import type { useTechDay } from "../hooks/use-tech-day";
import { closeRoute } from "../routes";
import { type NextJob as Job, opensDirections } from "../tech-today";
import type { NextStep } from "../work";
import { jobNotes } from "./JobActions";
import { LocationDenied, LocationExplainer } from "./LocationViews";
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
  const { moveTo, moving, moved, location } = useJobWork(businessId, jobId, false);
  const [linkFailed, setLinkFailed] = useState(false);
  // No app for the link (no maps or dialer): say so instead of failing quietly (errors.md).
  const open = (url: string) => {
    setLinkFailed(false);
    Linking.openURL(url).catch(() => setLinkFailed(true));
  };

  const goThere = useCallback(
    (to: string) => void openDirections(to, () => setLinkFailed(true)),
    [],
  );
  // The map question can't show while the location question over the page is still closing (sheetHandoff).
  const [handoff] = useState(() => sheetHandoff<string>(Platform.OS));
  const isCovered = useRef(false);
  if (location.view !== null) isCovered.current = true;
  const onUncovered = () => {
    isCovered.current = false;
    handoff.dismissed(goThere);
  };

  const pressed = useRef<NextStep["to"] | null>(null);
  useEffect(() => {
    const to = pressed.current;
    if (!moved || !to) return;
    pressed.current = null;
    if (!opensDirections(to, moved)) return;
    if (isCovered.current) handoff.hand(address, goThere);
    else goThere(address);
  }, [moved, address, handoff, goThere]);

  const onStep = (to: NextStep["to"]) => {
    if (to === "close") return router.push(closeRoute(businessId, jobId, "done"));
    pressed.current = to;
    moveTo(to);
  };
  const notes = jobNotes(moved, false, linkFailed);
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
      <Modal
        visible={location.view !== null}
        animationType="slide"
        onRequestClose={location.cancel}
        onDismiss={onUncovered}
      >
        {location.view?.kind === "explainer" ? (
          <LocationExplainer busy={moving} onAnswer={location.explainer} />
        ) : null}
        {location.view?.kind === "denied" ? <LocationDenied onAnswer={location.denied} /> : null}
      </Modal>
    </>
  );
}
