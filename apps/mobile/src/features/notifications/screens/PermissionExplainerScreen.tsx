// "Don't miss a job": explains before the phone's ask. Only "Turn on notifications" asks; both buttons
// close it. A yes saves the push token at once (B359). Someone who sends jobs reads what they hear about (B790).
import { Button, GroupCard, SheetPage } from "@jovi/ui";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { deviceStorage, useSignedIn } from "../../auth";
import { CheckRow } from "../../shell";
import { forgetAsk } from "../ask-once";
import { hearRows, sendsJobs } from "../hear";
import { phonePermission } from "../hooks/use-phone-permission";
import { pushSignUp } from "../hooks/use-push-sign-up";
import { explainerAnswer } from "../permission";

export function PermissionExplainerScreen() {
  const { top, bottom } = useSafeAreaInsets();
  const signedIn = useSignedIn();
  const businesses = signedIn?.businesses ?? {};
  const isOffice = sendsJobs(businesses);
  const onYes = async () => {
    void pushSignUp.signUp();
    if (signedIn) await forgetAsk({ storage: deviceStorage, userId: signedIn.userId });
  };
  const answer = async (choice: "turn_on" | "not_now") => {
    if (await explainerAnswer(choice, phonePermission, onYes)) router.back();
  };
  return (
    <SheetPage
      title={t("notifications.explainer.title")}
      lead={t(isOffice ? "notifications.explainer.ownerBody" : "notifications.explainer.body")}
      topInset={top}
      bottomInset={bottom}
      footer={
        <>
          <Button onPress={() => void answer("turn_on")}>
            {t("notifications.explainer.turnOn")}
          </Button>
          <Button variant="tertiary" onPress={() => void answer("not_now")}>
            {t("notifications.explainer.notNow")}
          </Button>
        </>
      }
    >
      <GroupCard>
        {isOffice ? (
          hearRows(businesses).map((row) => <CheckRow key={row.title} {...row} />)
        ) : (
          <CheckRow
            title={t("notifications.explainer.lockScreen")}
            line={t("notifications.explainer.lockScreenBody")}
          />
        )}
        <CheckRow
          icon="bell"
          title={t("notifications.explainer.onlyJobs")}
          line={t("notifications.explainer.onlyJobsBody")}
        />
      </GroupCard>
    </SheetPage>
  );
}
