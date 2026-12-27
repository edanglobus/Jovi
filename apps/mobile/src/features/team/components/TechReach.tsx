// The top of a tech's page: reach them, and open the money with them (their jobs and Settle up are there).
import { callUrl, smsUrl, type TeamMember } from "@jovi/shared";
import { FormNote, GroupCard, type HeadCardAction, ListRow } from "@jovi/ui";
import { router } from "expo-router";
import { useState } from "react";
import { Linking } from "react-native";
import { t } from "../../../i18n";
import { CopyCard } from "../../copy-details";
import { firstName } from "../invite-view";
import { memberName } from "../team";

type Props = {
  businessId: string;
  member: TeamMember;
  /** The person sees every balance of this business. */
  seesMoney: boolean;
};

export function TechReach({ businessId, member, seesMoney }: Props) {
  const { userId, phone } = member;
  const [hasFailed, setHasFailed] = useState(false);
  const open = (url: string) => {
    setHasFailed(false);
    Linking.openURL(url).catch(() => setHasFailed(true));
  };
  const actions: HeadCardAction[] = phone
    ? [
        { label: t("search.call"), icon: "phone", onPress: () => open(callUrl(phone)) },
        { label: t("customers.text"), icon: "message", onPress: () => open(smsUrl(phone, "")) },
      ]
    : [];
  return (
    <>
      <CopyCard phone={phone} address={null} actions={actions} />
      {hasFailed ? <FormNote tone="error">{t("team.tech.openFailed")}</FormNote> : null}
      {seesMoney ? (
        <GroupCard>
          <ListRow
            icon="wallet"
            title={t("team.tech.money", { name: firstName(memberName(member)) })}
            line={t("team.tech.moneyLine")}
            onPress={() => router.push(`/balances/${businessId}/${userId}`)}
          />
        </GroupCard>
      ) : null}
    </>
  );
}
