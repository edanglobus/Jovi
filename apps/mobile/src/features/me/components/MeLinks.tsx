// The Me tab's "Your account" (design/v4/onboarding/phone-me.png, Appearance: design/v4/backgrounds/phone-me.png).
import { GroupCard, ListRow, PageSection } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useLookWord } from "../../appearance";
import { meLinks } from "../me-links";

export function MeLinks() {
  const look = useLookWord();
  return (
    <PageSection title={t("me.account")}>
      <GroupCard>
        {meLinks.map(({ label, href }) => (
          <ListRow
            key={label}
            title={label}
            {...(href === "/appearance" ? { value: look } : {})}
            onPress={() => router.push(href)}
          />
        ))}
      </GroupCard>
    </PageSection>
  );
}
