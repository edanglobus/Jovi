// The fixed bar of the estimate page (B485): why the last press did nothing, always in sight, over the
// page's one or two buttons.
import { Button, FormNote } from "@jovi/ui";
import { t } from "../../../i18n";
import { DraftButtons, LastPress } from "../../priced";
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
        <FormNote tone="error">{t("priced.problems")}</FormNote>
      ) : null}
      {hasNoEmail && hasItems && !saysNoEmail ? <FormNote>{noEmail}</FormNote> : null}
      <LastPress
        notice={notice}
        busy={isOff}
        conflict={t("estimates.conflict")}
        onShowSaved={flow.showSaved}
      />
      {isEditing && !hasItems ? <FormNote>{t("priced.noItems")}</FormNote> : null}
      {isEditing ? (
        <DraftButtons
          isSaving={busy === "save"}
          canSave={!isOff && changed}
          canSend={!isOff && hasItems && !hasNoEmail}
          onSave={flow.save}
          onSend={() => flow.ask("send")}
        />
      ) : null}
      {view.actions.includes("revise") ? (
        <Button
          variant="secondary"
          loading={busy === "revise"}
          disabled={isOff}
          onPress={flow.revise}
        >
          {t("priced.revise")}
        </Button>
      ) : null}
    </>
  );
}

/** Nothing to say and nothing to press: the page has no bar. */
export const hasFooter = ({ notice, isEditing, actions }: EstimatePageView): boolean =>
  notice !== null || isEditing || actions.includes("revise");
