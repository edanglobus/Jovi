// The "Where" card of the job page (B378).
import { GroupCard, InfoRow } from "@jovi/ui";
import { t } from "../../../i18n";

export function JobWhere({ address }: { address: string }) {
  return (
    <GroupCard title={t("techJob.where")}>
      <InfoRow icon="map" label={t("techJob.address")} value={address} />
    </GroupCard>
  );
}
