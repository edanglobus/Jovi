// The "Know before you go" card (B369): time, note, custom fields and price. Rows come from
// ../job-details.ts; with none there is no card.
import { DEFAULT_LOCALE, type JobWork } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { jobDetailRows } from "../job-details";

// The phone's zone, as OfferScreen: "Today" is the tech's today.
const zone = { locale: DEFAULT_LOCALE, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };

export function JobDetails({ work }: { work: JobWork }) {
  const rows = jobDetailRows(work, zone, new Date());
  if (rows.length === 0) return null;
  return (
    <GroupCard title={t("techJob.know")}>
      {rows.map((row) => (
        <ListRow key={row.key} title={row.label} line={row.value} />
      ))}
    </GroupCard>
  );
}
