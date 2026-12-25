// "Don't miss a job": explains before the phone's ask. Only "Turn on notifications" asks; both buttons
// close it. A yes saves the push token at once (B359).
import { Button, GroupCard, SheetPage } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { CheckRow, useLockedSheetInsets } from "../../shell";
import { phonePermission } from "../hooks/use-phone-permission";
import { pushSignUp } from "../hooks/use-push-sign-up";
import { explainerAnswer } from "../permission";

const answer = async (choice: "turn_on" | "not_now") => {
  if (await explainerAnswer(choice, phonePermission, pushSignUp.signUp)) router.back();
};

export function PermissionExplainerScreen() {
  const insets = useLockedSheetInsets();
  return (
    <SheetPage
      title={t("notifications.explainer.title")}
      lead={t("notifications.explainer.body")}
      {...insets}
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
        <CheckRow
          title={t("notifications.explainer.lockScreen")}
          line={t("notifications.explainer.lockScreenBody")}
        />
        <CheckRow
          icon="bell"
          title={t("notifications.explainer.onlyJobs")}
          line={t("notifications.explainer.onlyJobsBody")}
        />
      </GroupCard>
    </SheetPage>
  );
}
