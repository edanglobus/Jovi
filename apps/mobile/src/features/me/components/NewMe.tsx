// Settings in the new look (B935, B997, design/v4/servlex-look/21-today-colors-phone): the businesses, then the person.
import { GroupCard, ListRow } from "@jovi/ui";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { useLookWord } from "../../appearance";
import { useMyName } from "../hooks/use-my-name";
import { newMeRows } from "../me-links";

export function NewMe({ children }: { children: ReactNode }) {
  const name = useMyName();
  const rows = newMeRows(useLookWord());
  return (
    <>
      {children}
      <GroupCard title={name ?? t("me.look.you")}>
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
    </>
  );
}
