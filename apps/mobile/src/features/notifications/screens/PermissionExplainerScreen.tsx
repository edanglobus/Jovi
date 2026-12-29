// "Don't miss a job": explains before the phone's ask. Only "Turn on notifications" asks; both buttons
// close it. A yes saves the push token at once (B359). Someone who sends jobs reads what they hear about (B790).
import { Button, GroupCard, NewGroups, SheetPage } from "@jovi/ui";
import { router } from "expo-router";
import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { deviceStorage, useSignedIn } from "../../auth";
import { CheckRow } from "../../shell";
import { forgetAsk, noteAsk } from "../ask-once";
import { hearRows, sendsJobs } from "../hear";
import { phonePermission } from "../hooks/use-phone-permission";
import { pushSignUp } from "../hooks/use-push-sign-up";
import { explainerAnswer } from "../permission";

export function PermissionExplainerScreen() {
  const { top, bottom } = useSafeAreaInsets();
  const signedIn = useSignedIn();
  const businesses = signedIn?.businesses ?? {};
  const isOffice = sendsJobs(businesses);
  const kept = signedIn && { storage: deviceStorage, userId: signedIn.userId };
  const onYes = async () => {
    void pushSignUp.signUp();
    // Android keeps nothing for a new phone, and can be asked again after a yes was taken back.
    if (kept && Platform.OS === "ios") await forgetAsk(kept);
  };
  const answer = async (choice: "turn_on" | "not_now") => {
    // Opened from Me: Today must not ask again after it. Without the note the page still works.
    if (kept) await noteAsk(kept).catch(() => undefined);
    if (await explainerAnswer(choice, phonePermission, onYes)) router.back();
  };
  return (
    <NewGroups isOn={useIsNewLook()}>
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
    </NewGroups>
  );
}
