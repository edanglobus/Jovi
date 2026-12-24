// The Me tab's "Your account" and Help (design/v4/onboarding/phone-me.png).
import { GroupCard, ListRow, PageSection } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { meLinks } from "../me-links";

export function MeLinks() {
  return (
    <>
      <PageSection title={t("me.account")}>
        <LinksCard isAccount />
      </PageSection>
      <LinksCard isAccount={false} />
    </>
  );
}

const LinksCard = ({ isAccount }: { isAccount: boolean }) => (
  <GroupCard>
    {meLinks
      .filter((link) => link.isAccount === isAccount)
      .map(({ label, href }) => (
        <ListRow key={label} title={label} onPress={() => router.push(href)} />
      ))}
  </GroupCard>
);
