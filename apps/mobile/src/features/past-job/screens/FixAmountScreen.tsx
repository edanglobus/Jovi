// Fix the amount of a closed job: the new price, the API's split before and after, and why. The owner
// did this only on the web before. Rules in ../fix-amount.ts.
import { type JobDetail, typedAmount } from "@jovi/shared";
import {
  AmountInput,
  Button,
  Card,
  Dialog,
  FormNote,
  Input,
  MoneyLines,
  SheetPage,
} from "@jovi/ui";
import { useRouter } from "expo-router";
import { t } from "../../../i18n";
import { ReadNote, useLockedSheetInsets } from "../../shell";
import { useFixAmount } from "../hooks/use-fix-amount";
import { usePastJob } from "../hooks/use-past-job";
import { pastJobName, pastJobStateCard } from "../past-job";

type Ids = { businessId: string; jobId: string };

export function FixAmountScreen(ids: Ids) {
  const past = usePastJob(ids.businessId, ids.jobId);
  const { job, timeZone } = past;
  if (past.state !== "ready" || !job || !timeZone) {
    const state = past.state === "ready" ? "loading" : past.state;
    return <Waiting state={state} onRetry={past.refetch} />;
  }
  return <Fix {...ids} job={job} title={pastJobName(job, timeZone)} />;
}

function Waiting({
  state,
  onRetry,
}: {
  state: "loading" | "failed" | "offline";
  onRetry: () => void;
}) {
  const router = useRouter();
  const { action, ...card } = pastJobStateCard(state);
  return (
    <SheetPage
      title={t("pastJob.fix")}
      action={{ label: t("close.cancel"), onPress: () => router.back() }}
      {...useLockedSheetInsets()}
    >
      <ReadNote
        text={card.title}
        line={card.body ?? undefined}
        isError={card.tone === "danger"}
        retry={action ? { label: action.label, onPress: onRetry } : undefined}
      />
    </SheetPage>
  );
}

function Fix({ businessId, jobId, job, title }: Ids & { job: JobDetail; title: string }) {
  const router = useRouter();
  const insets = useLockedSheetInsets();
  const fix = useFixAmount({ businessId, jobId, techName: job.techName }, () => router.back());
  const { page, saving } = fix;
  if (!page) {
    const failed = fix.isOffline ? "offline" : "failed";
    return <Waiting state={fix.isLoading ? "loading" : failed} onRetry={fix.retry} />;
  }
  return (
    <>
      <SheetPage
        title={t("pastJob.fix")}
        subtitle={title}
        action={{ label: t("close.cancel"), onPress: () => router.back(), disabled: saving }}
        footer={
          <>
            {fix.problem ? (
              <FormNote announce tone="error" align="center">
                {fix.problem}
              </FormNote>
            ) : page.missing ? (
              <FormNote align="center">{page.missing}</FormNote>
            ) : null}
            <Button
              loading={saving}
              loadingLabel={t("working.saving")}
              disabled={page.missing !== null}
              onPress={fix.onSave}
            >
              {t("pastJob.fix.save")}
            </Button>
          </>
        }
        {...insets}
      >
        <Card>
          <AmountInput
            label={page.priceLabel}
            value={page.priceText && `$${page.priceText}`}
            placeholder="$0.00"
            disabled={saving}
            onChangeText={(typed) => fix.onPrice(typedAmount(typed))}
          />
          <FormNote align="center">{page.closedAt}</FormNote>
        </Card>
        {page.cents === null ? null : <Split fix={fix} />}
        <Input
          label={t("pastJob.fix.reason")}
          {...(page.reasonHint && { hint: page.reasonHint })}
          value={fix.reason}
          onChangeText={fix.onReason}
          maxLength={300}
          multiline
          disabled={saving}
        />
        {page.note ? <FormNote>{page.note}</FormNote> : null}
      </SheetPage>
      <Dialog
        visible={fix.asksParts}
        title={t("close.partsConfirmTitle")}
        body={t("close.partsConfirmBody")}
        main={{ label: t("pastJob.fix.saveAnyway"), onPress: fix.onSaveAnyway }}
        second={{ label: t("close.cancel"), onPress: fix.onKeepTyping }}
        onClose={fix.onKeepTyping}
      />
    </>
  );
}

/** Never blocks Save: the API splits the price again when it saves. */
function Split({ fix }: { fix: ReturnType<typeof useFixAmount> }) {
  const lines = fix.page?.lines;
  const words = fix.isOffline ? "close.preview.offline" : "close.preview.failed";
  return (
    <Card aria-live="polite">
      {lines ? (
        <MoneyLines lines={lines} />
      ) : (
        <FormNote>{t(fix.splitFailed ? words : "close.preview.loading")}</FormNote>
      )}
    </Card>
  );
}
