import { EmptyState, GroupCard, ListRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { hearRows } from "../hear";

/** The panel with nothing in it: what the person will hear about (B331). */
export function NothingNew() {
  const rows = hearRows(useBusinesses());
  return (
    <>
      <EmptyState icon="bell" title={t("notifications.empty")} />
      {rows.length > 0 ? (
        <div style={{ padding: "0 var(--space-lg) var(--space-lg)" }}>
          <GroupCard title={t("notifications.hear.title")}>
            {rows.map((row) => (
              <ListRow key={row.title} {...row} />
            ))}
          </GroupCard>
        </div>
      ) : null}
    </>
  );
}
