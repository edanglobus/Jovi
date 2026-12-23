import type { JobDetail } from "@jovi/shared";
import { DrawerLines, DrawerSection } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { historyLines } from "../detail";

/** Every status change, newest first (the first one darker), its time at the end. */
export function JobHistory({
  job,
  timeZone,
  now,
}: {
  job: JobDetail;
  timeZone: string;
  now: Date;
}) {
  const lines = historyLines(job, timeZone, now);
  if (lines.length === 0) return null;
  return (
    <DrawerSection title={t("jobs.panel.history")}>
      <DrawerLines
        items={lines.map(({ key, text, time, muted }, i) => ({
          key,
          label: text,
          value: time,
          look: "time",
          ...(muted ? { tone: "faint" } : i === 0 && { tone: "strong" }),
        }))}
      />
    </DrawerSection>
  );
}
