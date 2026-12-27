// Not finished on Today (B858): jobs put aside with Finish later, and one that was closed half typed.
// They live on this phone only. Rules: ../draft-store.ts, words: ../unfinished.ts
import { GroupCard, ListRow, TextLink } from "@jovi/ui";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { t } from "../../../i18n";
import { deviceStorage, useSignedIn } from "../../auth";
import { createUnfinishedJobs, type UnfinishedJob, watchDrafts } from "../draft-store";
import { isSignedIn } from "../hooks/app-drafts";
import { unfinishedJobRoute } from "../routes";
import { unfinishedLine, unfinishedTitle } from "../unfinished";

function useUnfinishedJobs(): UnfinishedJob[] {
  const signedIn = useSignedIn();
  const userId = signedIn?.userId ?? "";
  // One text, so a refreshed session with the same businesses reads nothing again.
  const businessIds = Object.entries(signedIn?.businesses ?? {})
    .filter(([, actions]) => actions.includes("job.create"))
    .map(([id]) => id)
    .join();
  const store = useMemo(
    () => createUnfinishedJobs(deviceStorage, userId, Date.now, () => isSignedIn(userId)),
    [userId],
  );
  const [jobs, setJobs] = useState<UnfinishedJob[]>([]);
  useEffect(() => {
    let live = true;
    const read = () => {
      const ids = businessIds === "" ? [] : businessIds.split(",");
      // Storage that can't be read shows none: New job itself still opens its draft.
      void store
        .list(ids)
        .catch(() => [])
        .then((found) => {
          if (live) setJobs(found);
        });
    };
    read();
    const stop = watchDrafts(read);
    return () => {
      live = false;
      stop();
    };
  }, [store, businessIds]);
  return jobs;
}

export function UnfinishedJobs() {
  const jobs = useUnfinishedJobs();
  if (jobs.length === 0) return null;
  const now = new Date();
  return (
    <GroupCard title={t("newJob.unfinished.title")} count={String(jobs.length)}>
      {jobs.map((job) => (
        <ListRow
          key={job.draft.id}
          icon="clock"
          title={unfinishedTitle(job.draft)}
          line={unfinishedLine(job.draft, now)}
          end={
            <TextLink onPress={() => router.push(unfinishedJobRoute(job))}>
              {t("newJob.unfinished.finish")}
            </TextLink>
          }
        />
      ))}
    </GroupCard>
  );
}
