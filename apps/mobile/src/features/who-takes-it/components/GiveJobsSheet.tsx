// "Who takes these 2 jobs?" (B943, picture 08): free for all of them, then busy; one button says what happens.
import { Button, FormNote, GroupCard, ListRow } from "@jovi/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { t } from "../../../i18n";
import { api, useSignedIn } from "../../auth";
import { BottomSheet } from "../../shell";
import {
  freeTitle,
  type GivenJob,
  giveAll,
  giveLabel,
  givenText,
  jobsLine,
  type ManyRow,
  manyRows,
  manyTitle,
  readFreeForAll,
} from "../give-many";

export function GiveJobsSheet({
  businessId,
  jobs: chosen,
  onClose,
  onGiven,
}: {
  businessId: string;
  jobs: readonly GivenJob[];
  onClose: () => void;
  /** Every job went: what to say on the page. */
  onGiven: (text: string) => void;
}) {
  const me = useSignedIn()?.userId ?? null;
  const client = useQueryClient();
  // As they were when it opened, then those that didn't go.
  const [jobs, setJobs] = useState(chosen);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const inFlight = useRef(false);
  const free = useQuery({
    queryKey: ["whoTakesIt", businessId, "many", jobs.map(({ id }) => id)],
    queryFn: () => readFreeForAll(api.call, businessId, jobs),
    // Who is free changes by the minute, and the names leave memory once the sheet closes.
    staleTime: 0,
    gcTime: 0,
  });
  const rows = free.data ? manyRows(free.data, me, new Date()) : { free: [], busy: [] };
  const all = [...rows.free, ...rows.busy];
  const picked = all.find(({ id }) => id === pickedId) ?? rows.free[0];
  const count = jobs.length;

  const give = async (to: ManyRow) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsSending(true);
    setHasFailed(false);
    const failed = await giveAll(api.call, businessId, jobs, to);
    inFlight.current = false;
    setIsSending(false);
    // No key: every screen that shows one of them reads again.
    void client.invalidateQueries();
    if (failed.length === 0) return onGiven(givenText(count, to, me));
    setJobs(failed);
    setHasFailed(true);
  };

  const list = (title: string, people: readonly ManyRow[]) =>
    people.length > 0 ? (
      <GroupCard title={title} role="radiogroup" aria-label={title}>
        {people.map(({ id, name, line }) => (
          <ListRow
            key={id}
            title={name}
            {...(line !== undefined && { line })}
            picked={id === picked?.id}
            disabled={isSending}
            onPress={() => setPickedId(id)}
          />
        ))}
      </GroupCard>
    ) : null;

  return (
    <BottomSheet
      title={manyTitle(count)}
      line={jobsLine(jobs, free.data)}
      closeLabel={t("whoTakesIt.close")}
      isBusy={isSending}
      onClose={onClose}
      footer={
        <Button
          loading={isSending}
          disabled={!picked}
          onPress={() => {
            if (picked) void give(picked);
          }}
        >
          {giveLabel(count, picked, me)}
        </Button>
      }
    >
      {hasFailed ? (
        <FormNote announce tone="error">
          {t("whoTakesIt.many.failed", { jobs: jobs.map(({ title }) => title).join(", ") })}
        </FormNote>
      ) : null}
      {free.isPending ? <FormNote>{t("whoTakesIt.loading")}</FormNote> : null}
      {free.isError ? (
        <>
          <FormNote tone="error">{t("whoTakesIt.failed")}</FormNote>
          <Button variant="soft" size="md" onPress={() => void free.refetch()}>
            {t("whoTakesIt.tryAgain")}
          </Button>
        </>
      ) : null}
      {free.data && all.length === 0 ? <FormNote>{t("whoTakesIt.none")}</FormNote> : null}
      {list(freeTitle(count), rows.free)}
      {list(t("whoTakesIt.many.busy"), rows.busy)}
    </BottomSheet>
  );
}
