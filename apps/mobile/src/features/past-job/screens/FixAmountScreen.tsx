// Fix the amount of a closed job: the new price, the API's split before and after, and why. The owner
// did this only on the web before. Rules in ../fix-amount.ts.
import { type JobDetail, typedAmount } from "@jovi/shared";
import {
  AmountInput,
  Button,
  Card,
  Dialog,
  FormNote,
  GroupCard,
  Input,
  InputRow,
  MoneyLines,
  SheetPage,
} from "@jovi/ui";
import { useRouter } from "expo-router";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { OverPageSheet, ReadNote, useLockedSheetInsets } from "../../shell";
import { useFixAmount } from "../hooks/use-fix-amount";
import { usePastJob } from "../hooks/use-past-job";
import { pastJobName, pastJobStateCard } from "../past-job";

type Ids = { businessId: string; jobId: string };

const REASON_MAX = 300;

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
  const isNewLook = useIsNewLook();
  const insets = useLockedSheetInsets();
  const { action, ...card } = pastJobStateCard(state);
  const back = () => router.back();
  const note = (
    <ReadNote
      text={card.title}
      line={card.body ?? undefined}
      isError={card.tone === "danger"}
      retry={action ? { label: action.label, onPress: onRetry } : undefined}
    />
  );
  if (isNewLook) {
    return (
      <OverPageSheet title={t("pastJob.fix")} closeLabel={t("close.cancel")} onClose={back}>
        {note}
      </OverPageSheet>
    );
  }
  return (
    <SheetPage
      title={t("pastJob.fix")}
      action={{ label: t("close.cancel"), onPress: back }}
      {...insets}
    >
      {note}
    </SheetPage>
  );
}

function Fix({ businessId, jobId, job, title }: Ids & { job: JobDetail; title: string }) {
  const router = useRouter();
  const insets = useLockedSheetInsets();
  const fix = useFixAmount({ businessId, jobId, techName: job.techName }, () => router.back());
  const isNewLook = useIsNewLook();
  const { page, saving } = fix;
  if (!page) {
    const failed = fix.isOffline ? "offline" : "failed";
    return <Waiting state={fix.isLoading ? "loading" : failed} onRetry={fix.retry} />;
  }
  const leave = () => router.back();
  const parts = (
    <Dialog
      visible={fix.asksParts}
      title={t("close.partsConfirmTitle")}
      body={t("close.partsConfirmBody")}
      main={{ label: t("pastJob.fix.saveAnyway"), onPress: fix.onSaveAnyway }}
      second={{ label: t("close.cancel"), onPress: fix.onKeepTyping }}
      onClose={fix.onKeepTyping}
    />
  );
  if (isNewLook) {
    return (
      <>
        <OverPageSheet
          title={t("pastJob.fix")}
          line={page.closedAt}
          closeLabel={t("close.cancel")}
          isBusy={saving}
          onClose={leave}
          footer={<Save fix={fix} missing={page.missing} />}
        >
          <Fields fix={fix} page={page} />
          {page.cents === null ? null : <Split fix={fix} />}
          {page.note ? <FormNote>{page.note}</FormNote> : null}
        </OverPageSheet>
        {parts}
      </>
    );
  }
  return (
    <>
      <SheetPage
        title={t("pastJob.fix")}
        subtitle={title}
        action={{ label: t("close.cancel"), onPress: leave, disabled: saving }}
        footer={<Save fix={fix} missing={page.missing} />}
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
          maxLength={REASON_MAX}
          multiline
          disabled={saving}
        />
        {page.note ? <FormNote>{page.note}</FormNote> : null}
      </SheetPage>
      {parts}
    </>
  );
}

type Fixing = ReturnType<typeof useFixAmount>;

function Save({ fix, missing }: { fix: Fixing; missing: string | null }) {
  const { problem, saving, onSave } = fix;
  return (
    <>
      {problem ? (
        <FormNote announce tone="error" align="center">
          {problem}
        </FormNote>
      ) : missing ? (
        <FormNote align="center">{missing}</FormNote>
      ) : null}
      <Button
        loading={saving}
        loadingLabel={t("working.saving")}
        disabled={missing !== null}
        onPress={onSave}
      >
        {t("pastJob.fix.save")}
      </Button>
    </>
  );
}

/** The new price and why, in one white card. */
function Fields({ fix, page }: { fix: Fixing; page: NonNullable<Fixing["page"]> }) {
  return (
    <GroupCard>
      <InputRow
        icon="wallet"
        label={page.priceLabel}
        value={page.priceText && `$${page.priceText}`}
        placeholder="$0.00"
        readOnly={fix.saving}
        keyboardType="decimal-pad"
        ltr
        onChangeText={(typed) => fix.onPrice(typedAmount(typed))}
      />
      <InputRow
        icon="message"
        label={t("pastJob.fix.reason")}
        hint={page.reasonHint ?? undefined}
        value={fix.reason}
        onChangeText={fix.onReason}
        maxLength={REASON_MAX}
        multiline
        readOnly={fix.saving}
      />
    </GroupCard>
  );
}

/** Never blocks Save: the API splits the price again when it saves. */
function Split({ fix }: { fix: Fixing }) {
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
