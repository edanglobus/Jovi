// Who goes? (B1035, design/v4/servlex-look/new-job-and-who-goes, 2): New job's second step, a page of its own. Nobody
// picked asks everyone free; the first yes wins. Also where more are asked while the job waits.
import { MAX_OFFERED_TECHS, type PickedTech } from "@jovi/shared";
import { Button, FormNote, SheetPage } from "@jovi/ui";
import { type ReactNode, useEffect, useState } from "react";
import { BackHandler } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import type { AskedJob } from "../hooks/use-asked";
import type { NewJobForm } from "../hooks/use-new-job";
import { jobLine } from "../page";
import { askButton, askMoreButton, askTapped, sendingLabel, type WhoView } from "../who";
import { MadeJob, madeJobNote } from "./NewJobFooter";
import { TeamList } from "./TeamList";

/** Android's back goes a step back, not out of the job. */
export function useBack(onBack: () => void) {
  useEffect(() => {
    const held = BackHandler.addEventListener("hardwareBackPress", () => {
      onBack();
      return true;
    });
    return () => held.remove();
  }, [onBack]);
}

const tooMany = (count: number) =>
  count >= MAX_OFFERED_TECHS ? (
    <FormNote announce>{t("newJob.who.most", { count: MAX_OFFERED_TECHS })}</FormNote>
  ) : null;

export function WhoPage({
  form,
  view,
  warning,
  onBack,
  onClose,
}: {
  form: NewJobForm;
  view: WhoView;
  /** They have an open job already. */
  warning: ReactNode;
  onBack: () => void;
  onClose: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const { sending, shown, jobType, zone, openJob } = form;
  const back = () => {
    if (!sending) onBack();
  };
  useBack(back);
  const made = madeJobNote(form);
  const button = askButton(view);
  const line = shown ? jobLine(shown, { jobType, now: new Date(), timeZone: zone.timeZone }) : "";
  return (
    <SheetPage
      title={t("newJob.whoGoes")}
      subtitle={line}
      action={{ label: t("newJob.title"), onPress: back, disabled: sending || made !== null }}
      sideAction={
        made
          ? undefined
          : {
              label: t("newJob.page.later"),
              onPress: () => form.submitAs("none"),
              disabled: sending,
            }
      }
      ground="page"
      bottomInset={bottom}
      footer={
        made ? (
          <MadeJob form={form} made={made} onClose={onClose} />
        ) : (
          <>
            {form.banner ? <FormNote tone="error">{form.banner}</FormNote> : null}
            {tooMany(view.draft.offerTo.length)}
            <Button
              loading={sending}
              loadingLabel={sendingLabel(view)}
              disabled={button.disabled}
              onPress={() => form.submit(openJob)}
            >
              {openJob && !button.disabled ? t("newJob.createAnyway") : button.label}
            </Button>
          </>
        )
      }
    >
      {warning}
      <TeamList
        form={form}
        view={view}
        isPicked={({ picked }) => picked}
        onTap={form.tapTech}
        take={
          view.can.canAccept
            ? {
                isOff: sending || made !== null,
                onPress: () => form.submitAs("self"),
              }
            : undefined
        }
      />
    </SheetPage>
  );
}

/** The same team, for a job that is out already: only more can be asked. Android's back is the page's that waits. */
export function AskMorePage({
  form,
  view,
  asked,
  title,
  onBack,
}: {
  form: NewJobForm;
  view: WhoView;
  asked: AskedJob;
  /** The page that waits. */
  title: string;
  onBack: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const [picked, setPicked] = useState<readonly PickedTech[]>([]);
  const button = askMoreButton(view, picked);
  return (
    <SheetPage
      title={t("newJob.asked.more")}
      action={{ label: title, onPress: onBack }}
      ground="page"
      bottomInset={bottom}
      footer={
        <>
          {tooMany(picked.length)}
          <Button
            disabled={button.disabled}
            onPress={() => {
              form.askMore(picked);
              onBack();
            }}
          >
            {button.label}
          </Button>
        </>
      }
    >
      <TeamList
        form={form}
        view={view}
        isPicked={({ tech }) => picked.some(({ id }) => id === tech.id)}
        onTap={(tech) => setPicked((now) => askTapped(view, now, tech))}
        askedIds={asked.techIds}
      />
    </SheetPage>
  );
}
