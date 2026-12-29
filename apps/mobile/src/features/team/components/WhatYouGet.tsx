// What a tech gets from a team, on its invite in the new look (B938).
import { GroupCard, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";

export function WhatYouGet() {
  return (
    <GroupCard>
      <ListRow icon="wallet" title={t("team.join.look.made")} line={t("team.join.look.madeLine")} />
      <ListRow icon="bell" title={t("team.join.look.jobs")} line={t("team.join.look.jobsLine")} />
    </GroupCard>
  );
}
