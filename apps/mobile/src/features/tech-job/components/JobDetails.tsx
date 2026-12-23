// The "Know before you go" card (B369): note, custom fields and price. Rows come from
// ../job-details.ts; with none there is no card.
import type { JobWork } from "@jovi/shared";
import { GroupCard, InfoRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { jobDetailRows } from "../job-details";
import { phoneZone } from "../when";

export function JobDetails({ work }: { work: JobWork }) {
  const rows = jobDetailRows(work, phoneZone, new Date());
  if (rows.length === 0) return null;
  return (
    <GroupCard title={t("techJob.know")}>
      {rows.map(({ key, ...row }) => (
        <InfoRow key={key} {...row} />
      ))}
    </GroupCard>
  );
}
