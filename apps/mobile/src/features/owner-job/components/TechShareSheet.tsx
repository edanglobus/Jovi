// Tech share sheet (design S.5 owner-job-tech-share-sheet): Business default or Custom for this
// job with a whole percent stepper (ShareChoices), the API's money card and Save share. Words and rules come from
// ../tech-share.ts; the pick and the save from ../hooks/use-tech-share.ts.
import type { JobPercentPreview } from "@jovi/shared";
import { Button, Card, FormNote, MoneyLines, ShareChoices } from "@jovi/ui";
import { t } from "../../../i18n";
import { useTechShare } from "../hooks/use-tech-share";
import { techShareSheet } from "../tech-share";
import { BottomSheet } from "./BottomSheet";

export function TechShareSheet({
  businessId,
  jobId,
  saved,
  onClose,
  onLeave,
}: {
  businessId: string;
  jobId: string;
  saved: JobPercentPreview;
  onClose: () => void;
  /** The job closed meanwhile: Owner job goes back to the Jobs list with this text. */
  onLeave: (text: string) => void;
}) {
  const share = useTechShare(businessId, jobId, saved);
  const sheet = techShareSheet(share.preview, share.pick);
  const { outcome } = share;
  const save = async () => {
    const done = await share.save();
    if (done?.kind === "closed") onLeave(done.text);
    else if (done?.closes) onClose();
  };

  return (
    <BottomSheet
      title={sheet.title}
      line={sheet.body}
      closeLabel={t("ownerJob.share.close")}
      onClose={onClose}
    >
      <ShareChoices
        follow={sheet.defaultChoice}
        custom={sheet.customChoice}
        onPick={(choice) =>
          share.choose(
            choice === "follow"
              ? { kind: "default" }
              : { kind: "custom", percent: sheet.customChoice.percent },
          )
        }
        onStep={share.step}
      />
      {sheet.money ? (
        <Card>
          <MoneyLines
            lines={sheet.money.lines.map((line, index) => ({
              ...line,
              key: line.label,
              ...(index === 0 && { look: "quiet" }),
            }))}
          />
        </Card>
      ) : null}
      {outcome && !outcome.closes ? (
        <FormNote announce tone={outcome.kind === "failed" ? "error" : "neutral"}>
          {outcome.text}
        </FormNote>
      ) : null}
      <Button
        disabled={!sheet.save.on}
        loading={share.saving}
        loadingLabel={t("working.saving")}
        onPress={() => void save()}
      >
        {sheet.save.label}
      </Button>
    </BottomSheet>
  );
}
