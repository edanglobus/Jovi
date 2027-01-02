// After the job was sent to several (B1035): who has it, and who said yes first. The owner can still take it, ask
// more people, or leave; Today has the job either way.
import { Button, FormNote, SheetPage, TeamRow } from "@jovi/ui";
import { useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { askedState, askedWord } from "../asked-rows";
import type { AskedJob } from "../hooks/use-asked";
import { useAskedJob } from "../hooks/use-asked-job";
import type { NewJobForm } from "../hooks/use-new-job";
import { techRows, type WhoView } from "../who";
import { madeJobNote } from "./NewJobFooter";
import { TeamCard, useDays } from "./TeamList";
import { AskMorePage, useBack } from "./WhoPage";

export function AskedPage({
  form,
  view,
  asked,
}: {
  form: NewJobForm;
  view: WhoView;
  asked: AskedJob;
}) {
  const { bottom } = useSafeAreaInsets();
  const [isMore, setMore] = useState(false);
  const job = useAskedJob(form.team.businessId, asked.jobId);
  const days = useDays(form, view);
  const { line, isWaiting } = askedState(job);
  const leave = () => form.leaveAsked(isWaiting);
  useBack(leave);
  const { draft, sending } = form;
  const title = draft?.customerName.trim() || draft?.phone || t("newJob.title");
  if (isMore) {
    return (
      <AskMorePage
        form={form}
        view={view}
        asked={asked}
        title={title}
        onBack={() => setMore(false)}
      />
    );
  }
  const rows = techRows(view).filter(({ tech }) => asked.techIds.includes(tech.id));
  const hasMore = techRows(view).length > rows.length;
  const trouble = madeJobNote(form);
  return (
    <SheetPage
      title={title}
      subtitle={line}
      isForm
      action={{ label: t("newJob.asked.done"), onPress: leave, disabled: sending }}
      ground="page"
      bottomInset={bottom}
      footer={
        isWaiting ? (
          <>
            {trouble ? <FormNote tone="error">{trouble.text}</FormNote> : null}
            {view.can.canAccept ? (
              <Button
                variant="secondary"
                loading={sending}
                loadingLabel={t("working.sending")}
                onPress={form.takeAsked}
              >
                {t("newJob.page.me")}
              </Button>
            ) : null}
            {hasMore ? (
              <Button variant="soft" disabled={sending} onPress={() => setMore(true)}>
                {t("newJob.asked.more")}
              </Button>
            ) : null}
          </>
        ) : (
          <Button onPress={leave}>{t("newJob.asked.done")}</Button>
        )
      }
    >
      <TeamCard
        days={days}
        people={rows.map(({ tech }) => (
          <TeamRow
            key={tech.id}
            name={tech.name}
            avatar={tech.name}
            day={days.dayOf(tech.id)}
            {...askedWord(tech.id, job)}
          />
        ))}
      />
    </SheetPage>
  );
}
