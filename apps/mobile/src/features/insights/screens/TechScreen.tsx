// One tech of Insights (B461, design/v4/insights/phone-one-tech.png): what the owner kept from their jobs.
// ../insights.ts says what shows; this draws it.
import { Avatar, Button, FormNote } from "@jovi/ui";
import { router } from "expo-router";
import { useState } from "react";
import { Linking } from "react-native";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { OwnPayPage, WaitingWords } from "../components/OwnPayPage";
import { TechCards } from "../components/TechCards";
import { useOwnerMonth, useTechMember } from "../hooks/use-owner-month";
import { type InsightsAccess, insightsAccess, monthOrNull, techPage } from "../insights";

interface TechScreenProps {
  techId: string;
  /** yyyy-mm; none, or no month: the running one. */
  month: string | undefined;
}

export function TechScreen({ techId, month }: TechScreenProps) {
  const signedIn = useSignedIn();
  if (!signedIn) return null;
  const { userId, businesses } = signedIn;
  const access = insightsAccess(businesses);
  // Another person, business, tech or month starts again.
  return (
    <Tech
      key={`${userId}/${access?.businessId}/${techId}/${month}`}
      {...{ userId, access, techId, month: monthOrNull(month) }}
    />
  );
}

interface TechProps {
  userId: string;
  access: InsightsAccess | null;
  techId: string;
  month: string | null;
}

function Tech({ userId, access, techId, month }: TechProps) {
  const { read, isReading, readAgain } = useOwnerMonth({ userId, access, techId, month });
  const { phone, team } = useTechMember({ userId, access, techId });
  const [callFailed, setCallFailed] = useState(false);
  const { name, line, call, body } = techPage({
    techId,
    read,
    month,
    canOpen: access !== null,
    phone,
    team,
  });
  const onCall = (url: string) => {
    setCallFailed(false);
    Linking.openURL(url).catch(() => setCallFailed(true));
  };
  return (
    <OwnPayPage
      title={name ?? t("insights.title")}
      subtitle={line}
      back={{ label: t("insights.title"), onPress: () => router.dismissTo("/insights") }}
      start={name === null ? null : <Avatar name={name} size="lg" aria-hidden />}
      end={
        call ? (
          <Button variant="secondary" size="md" icon="phone" onPress={() => onCall(call.url)}>
            {call.label}
          </Button>
        ) : null
      }
    >
      {callFailed ? <FormNote tone="error">{t("search.callFailed")}</FormNote> : null}
      {body.kind === "month" ? (
        <TechCards body={body} />
      ) : (
        <WaitingWords body={body} isReading={isReading} onReadAgain={readAgain} />
      )}
    </OwnPayPage>
  );
}
