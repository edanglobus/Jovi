// Me in the new look (B935, design/v4/servlex-look/21-today-colors-phone): the businesses, the work, the person.
import { GroupCard, ListRow } from "@jovi/ui";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { useLookWord } from "../../appearance";
import { useMyName } from "../hooks/use-my-name";
import { type MeAccess, type MeRow, newMeRows } from "../me-links";

export function NewMe({ businesses, ...access }: MeAccess & { businesses: ReactNode }) {
  const { work, you } = newMeRows(access, useLookWord());
  return (
    <>
      {businesses}
      {work.length > 0 ? <Rows rows={work} /> : null}
      <Rows title={useMyName() ?? t("me.look.you")} rows={you} />
    </>
  );
}

const Rows = ({ title, rows }: { title?: string; rows: readonly MeRow[] }) => (
  <GroupCard title={title}>
    {rows.map(({ label, icon, iconColor, value, href }) => (
      <ListRow
        key={label}
        title={label}
        icon={icon}
        iconColor={iconColor}
        {...(value && { value })}
        onPress={() => router.push(href)}
      />
    ))}
  </GroupCard>
);
