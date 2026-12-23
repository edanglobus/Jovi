// The route's inside for the invite sheet (B480): who may open it, and the waiting invite the address
// names. With no team.manage in this business nothing is asked.
import { Button, FormNote, SheetPage } from "@jovi/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { InviteSheet } from "../components/InviteSheet";
import { closeSheet, useOpenedInvite } from "../hooks/use-invite";
import { canManageTeam, refusedView } from "../team";

type Props = {
  businessId: string;
  /** Null: the form for a new invite. */
  inviteId: string | null;
};

export function InviteScreen({ businessId, inviteId }: Props) {
  const signedIn = useSignedIn();
  if (!signedIn || !canManageTeam(businessId, signedIn.businesses)) {
    return <Message text={refusedView().text} />;
  }
  const { userId } = signedIn;
  const key = `${userId}.${businessId}.${inviteId}`;
  if (inviteId === null) {
    return <InviteSheet key={key} userId={userId} businessId={businessId} invite={null} />;
  }
  return <Waiting key={key} userId={userId} businessId={businessId} inviteId={inviteId} />;
}

function Waiting(props: { userId: string; businessId: string; inviteId: string }) {
  const { userId, businessId, inviteId } = props;
  const { opened, isReading, readAgain } = useOpenedInvite(businessId, inviteId);
  if (opened.kind === "found") {
    return <InviteSheet userId={userId} businessId={businessId} invite={opened.invite} />;
  }
  const retry =
    opened.kind === "failed"
      ? { label: opened.retry, loading: isReading, onPress: readAgain }
      : null;
  return <Message text={opened.text} retry={retry} />;
}

type Retry = { label: string; loading: boolean; onPress: () => void };

function Message({ text, retry = null }: { text: string; retry?: Retry | null }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <SheetPage
      title={t("team.invite.title")}
      action={{ label: t("team.invite.close"), onPress: closeSheet }}
      bottomInset={bottom}
    >
      <FormNote announce>{text}</FormNote>
      {retry ? (
        <Button variant="secondary" loading={retry.loading} onPress={retry.onPress}>
          {retry.label}
        </Button>
      ) : null}
    </SheetPage>
  );
}
