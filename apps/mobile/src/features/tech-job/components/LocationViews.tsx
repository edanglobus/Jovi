// Location before "On the way" (B87, B802): the explainer, and what shows when it is off. They look like "Don't
// miss a job". The decisions are in ../status-point.ts.
import { Button, FormNote, GroupCard, ListRow, SheetPage } from "@jovi/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { CheckRow } from "../../shell";

/** The room of the phone's clock too: these fill the screen, in a `Modal` or in place of the job. */
function useInsets() {
  const { top, bottom } = useSafeAreaInsets();
  return { topInset: top, bottomInset: bottom };
}

interface ExplainerProps {
  /** The business that turned it on. */
  business: string;
  busy: boolean;
  /** From Me, the answer could not be saved. */
  problem?: string | null;
  onAnswer: (answer: "continue" | "not_now") => void;
}

export function LocationExplainer({ business, busy, problem, onAnswer }: ExplainerProps) {
  return (
    <SheetPage
      title={t("techJob.location.title")}
      lead={t("techJob.location.body", { business })}
      {...useInsets()}
      footer={
        <>
          {problem ? <FormNote tone="error">{problem}</FormNote> : null}
          <Button loading={busy} onPress={() => onAnswer("continue")}>
            {t("techJob.location.continue")}
          </Button>
          <Button variant="tertiary" disabled={busy} onPress={() => onAnswer("not_now")}>
            {t("techJob.location.notNow")}
          </Button>
        </>
      }
    >
      <GroupCard>
        <CheckRow
          title={t("techJob.location.onlyJobs")}
          line={t("techJob.location.onlyJobsBody")}
        />
        <CheckRow title={t("techJob.location.turnOff")} line={t("techJob.location.turnOffBody")} />
      </GroupCard>
    </SheetPage>
  );
}

export function LocationDenied({
  onAnswer,
}: {
  onAnswer: (answer: "continue_without" | "open_settings") => void;
}) {
  const openSettings = () => onAnswer("open_settings");
  return (
    <SheetPage
      title={t("techJob.location.offTitle")}
      lead={t("techJob.location.offBody")}
      {...useInsets()}
      footer={
        <>
          <Button onPress={openSettings}>{t("techJob.location.openSettings")}</Button>
          <Button variant="tertiary" onPress={() => onAnswer("continue_without")}>
            {t("techJob.location.continueWithout")}
          </Button>
        </>
      }
    >
      <GroupCard>
        <ListRow
          icon="warning"
          title={t("techJob.location.offWarning")}
          line={t("techJob.location.offWarningBody")}
        />
        <ListRow
          icon="settings"
          title={t("techJob.location.settingsRow")}
          line={t("techJob.location.settingsPath")}
          onPress={openSettings}
        />
      </GroupCard>
    </SheetPage>
  );
}
