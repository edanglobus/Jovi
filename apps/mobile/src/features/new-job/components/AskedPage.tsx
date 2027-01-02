// After the job was sent to several (B1035): who has it, and who said yes first. The owner can still take it, ask
// more people, or leave; Today has the job either way.
import { Button, FormNote, GroupCard, SheetPage, space, TeamRow } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { askedState, askedWord } from "../asked-rows";
import type { AskedJob } from "../hooks/use-asked";
import { useAskedJob } from "../hooks/use-asked-job";
import type { NewJobForm } from "../hooks/use-new-job";
import { techRows, type WhoView } from "../who";
import { madeJobNote } from "./NewJobFooter";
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
  const { job, isOld } = useAskedJob(form.team.businessId, asked);
  const { line, isWaiting } = askedState(job, isOld);
  const leave = () => form.leaveAsked(isWaiting);
  // One listener: two would answer in the wrong order.
  useBack(isMore ? () => setMore(false) : leave);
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
      action={{ label: t("newJob.asked.done"), onPress: leave, disabled: sending }}
      ground="page"
      bottomInset={bottom}
      footer={
        isWaiting ? (
          <>
            {trouble ? <FormNote tone="error">{trouble.text}</FormNote> : null}
            {trouble?.canRetry ? (
              <Button
                loading={sending}
                loadingLabel={t("working.sending")}
                onPress={form.retryAssign}
              >
                {t("newJob.assign.retry")}
              </Button>
            ) : null}
            <View style={styles.row}>
              {view.can.canAccept ? (
                <Button
                  variant="secondary"
                  style={styles.half}
                  loading={sending}
                  loadingLabel={t("working.sending")}
                  onPress={form.takeAsked}
                >
                  {t("newJob.page.me")}
                </Button>
              ) : null}
              {hasMore ? (
                <Button style={styles.half} disabled={sending} onPress={() => setMore(true)}>
                  {t("newJob.asked.more")}
                </Button>
              ) : null}
            </View>
          </>
        ) : (
          <Button onPress={leave}>{t("newJob.asked.done")}</Button>
        )
      }
    >
      <GroupCard>
        {rows.map(({ tech, short }) => (
          <TeamRow
            key={tech.id}
            name={short}
            avatar={tech.name}
            day={null}
            {...askedWord(tech.id, job, isOld)}
          />
        ))}
      </GroupCard>
    </SheetPage>
  );
}

const styles = StyleSheet.create({
  // Large text puts them under each other.
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  half: { flexGrow: 1 },
});
