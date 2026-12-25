// The fixed bar of the estimate page (B485): why the last press did nothing, always in sight, over the
// page's one or two buttons.
import { tokens } from "@jovi/shared";
import { Button, FormNote } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { EstimateFlow, EstimatePageView } from "../estimate-flow";

type Props = { view: EstimatePageView; flow: EstimateFlow; hasNoEmail: boolean };

export function EstimateFooter({ view, flow, hasNoEmail }: Props) {
  const { notice, busy, isEditing, changed, hasItems, problems } = view;
  const noEmail = t("estimates.noEmail");
  // Said once: a send may have been refused for it just now.
  const saysNoEmail = notice?.kind === "refused" && notice.line === noEmail;
  const isOff = busy !== null;
  return (
    <>
      {Object.keys(problems).length > 0 ? (
        <FormNote tone="error">{t("estimates.problems")}</FormNote>
      ) : null}
      {hasNoEmail && !saysNoEmail ? <FormNote>{noEmail}</FormNote> : null}
      <Notice view={view} flow={flow} />
      {isEditing ? (
        <View style={styles.buttons}>
          <Button
            variant="secondary"
            style={styles.button}
            loading={busy === "save"}
            disabled={isOff || !changed}
            onPress={flow.save}
          >
            {t("estimates.save")}
          </Button>
          <Button
            icon="arrow-up-right"
            style={styles.button}
            disabled={isOff || !hasItems || hasNoEmail}
            onPress={() => flow.ask("send")}
          >
            {t("estimates.send")}
          </Button>
        </View>
      ) : null}
      {view.actions.includes("revise") ? (
        <Button
          variant="secondary"
          loading={busy === "revise"}
          disabled={isOff}
          onPress={flow.revise}
        >
          {t("estimates.revise")}
        </Button>
      ) : null}
    </>
  );
}

/** Nothing to say and nothing to press: the page has no bar. */
export const hasFooter = ({ notice, isEditing, actions }: EstimatePageView): boolean =>
  notice !== null || isEditing || actions.includes("revise");

function Notice({ view: { notice, busy }, flow }: Omit<Props, "hasNoEmail">) {
  if (!notice) return null;
  if (notice.kind === "done") return <FormNote announce>{notice.line}</FormNote>;
  if (notice.kind === "refused") return <FormNote tone="error">{notice.line}</FormNote>;
  const isConflict = notice.kind === "conflict";
  return (
    <>
      <FormNote tone="error">{isConflict ? t("estimates.conflict") : notice.line}</FormNote>
      {isConflict ? <FormNote>{t("estimates.conflictBody")}</FormNote> : null}
      <Button
        variant="tertiary"
        size="sm"
        disabled={busy !== null}
        onPress={isConflict ? flow.showSaved : notice.onRetry}
      >
        {t(isConflict ? "estimates.showSaved" : "estimates.tryAgain")}
      </Button>
    </>
  );
}

const styles = StyleSheet.create({
  // Side by side while large text leaves room for both.
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: tokens.space[2] },
  button: { flexGrow: 1, flexShrink: 1 },
});
