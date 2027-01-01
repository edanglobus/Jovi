// "How did Lucy pay?" for a job closed as not paid (B933): the price it closed with, how it was paid and who has
// the money, as Close the job asks them. Shown while it is open, so each opening starts clean.
import {
  PAY_WAYS,
  type PaidDraft,
  type PaymentMethod,
  paymentMethods,
  pickMethod,
  pickPaidTo,
  seesOwnOnly,
  typedAmount,
} from "@jovi/shared";
import {
  AmountInput,
  AnswerTiles,
  Button,
  ChoiceChips,
  FormNote,
  Segmented,
  space,
} from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { BottomSheet } from "../../shell";
import { type PaidNote, useMarkJobPaid } from "../hooks/use-mark-job-paid";
import {
  askTitle,
  countedLine,
  sendLabel,
  sheetTitle,
  taxLine,
  techOf,
  type UnpaidJob,
} from "../mark-paid";
import { PaidAsk } from "./PaidAsk";

export interface MarkJobPaidProps {
  businessId: string;
  job: UnpaidJob;
  /** False on a saved list: the job may have changed since. */
  canSend: boolean;
  onClose: (note: PaidNote | null) => void;
}

interface Typing {
  draft: PaidDraft;
  disabled: boolean;
  onChange: (next: (draft: PaidDraft) => PaidDraft) => void;
}

export function MarkJobPaid({ businessId, job, canSend, onClose }: MarkJobPaidProps) {
  const me = useSignedIn();
  const hasShare = seesOwnOnly(me?.businesses[businessId] ?? []);
  const techName = techOf(job, me?.userId ?? null);
  // An owner's own job is all the business's, whoever has the money (B641).
  const asksWho = techName !== null || hasShare;
  const paid = useMarkJobPaid({ businessId, job, asksWho, onClose });
  const { draft, busy } = paid;
  // Its sheet has an X.
  const isNewLook = useIsNewLook();
  const question = isNewLook ? askTitle(job) : null;
  // With no price there is one to type first.
  const [isAsking, setIsAsking] = useState(question !== null);
  if (question && isAsking) {
    return (
      <BottomSheet
        title={question}
        line={countedLine(techName, hasShare)}
        closeLabel={t("close.cancel")}
        isBusy={busy}
        onClose={paid.onCancel}
      >
        <PaidAsk
          paid={paid}
          techName={techName}
          asksWho={asksWho}
          canSend={canSend}
          onMore={() => setIsAsking(false)}
        />
      </BottomSheet>
    );
  }
  return (
    <BottomSheet
      title={sheetTitle(job)}
      line={countedLine(techName, hasShare)}
      closeLabel={t("close.cancel")}
      isBusy={busy}
      onClose={paid.onCancel}
    >
      <Price draft={draft} job={job} disabled={busy} onChange={paid.change} />
      <Ways draft={draft} disabled={busy} onChange={paid.change} />
      {draft.paymentMethod !== null && asksWho ? (
        <WhoHasIt draft={draft} techName={techName} disabled={busy} onChange={paid.change} />
      ) : null}
      <Said paid={paid} />
      <View style={styles.buttons}>
        <Button
          {...(!isNewLook && { icon: "check" as const })}
          loading={busy}
          loadingLabel={t("working.saving")}
          disabled={!canSend || !paid.canSend}
          onPress={paid.asksParts ? paid.onSendAnyway : paid.onSend}
        >
          {paid.asksParts ? t("notPaid.sendAnyway") : sendLabel(draft, job.notPaid)}
        </Button>
        {isNewLook ? null : (
          <Button variant="secondary" disabled={busy} onPress={paid.onCancel}>
            {t("close.cancel")}
          </Button>
        )}
      </View>
    </BottomSheet>
  );
}

function Ways({ draft, disabled, onChange }: Typing) {
  // Pressing the picked one again keeps it.
  const pick = (method: PaymentMethod | null) =>
    method && onChange((now) => pickMethod(now, method));
  const label = t("close.method");
  if (useIsNewLook()) {
    return (
      <AnswerTiles
        label={label}
        answers={PAY_WAYS.map((id) => ({ id, label: t(`close.method.${id}`) }))}
        picked={draft.paymentMethod}
        onAnswer={pick}
        disabled={disabled}
      />
    );
  }
  return (
    <ChoiceChips
      label={label}
      choices={paymentMethods.map((value) => ({ value, label: t(`close.method.${value}`) }))}
      picked={draft.paymentMethod}
      onPick={pick}
      disabled={disabled}
    />
  );
}

function WhoHasIt({ draft, techName, disabled, onChange }: Typing & { techName: string | null }) {
  const isRound = useIsNewLook();
  return (
    <Segmented
      field
      isRound={isRound}
      label={t("close.paidTo")}
      options={[
        {
          value: "tech",
          label: techName ? t("close.owner.hasIt", { name: techName }) : t("close.paidTo.tech"),
        },
        { value: "business", label: t("close.paidTo.business") },
      ]}
      value={draft.paidTo}
      disabled={disabled}
      onValueChange={(who) => onChange((now) => pickPaidTo(now, who))}
    />
  );
}

/** What stands in the way: parts over the price, a failed try, or what is still to fill in. */
function Said({ paid }: { paid: ReturnType<typeof useMarkJobPaid> }) {
  const { asksParts, problem, missing } = paid;
  if (asksParts) return <FormNote announce>{t("notPaid.partsCostMore")}</FormNote>;
  if (problem) {
    return (
      <FormNote announce tone="error">
        {problem}
      </FormNote>
    );
  }
  return missing ? <FormNote align="center">{t(`close.missing.${missing}`)}</FormNote> : null;
}

function Price({ draft, job, disabled, onChange }: Typing & { job: UnpaidJob }) {
  const tax = taxLine(draft, job.notPaid);
  // The new look has the price at the start of the line.
  const align = useIsNewLook() ? "start" : "center";
  return (
    <View>
      <AmountInput
        label={t("newJob.price")}
        value={draft.amount && `$${draft.amount}`}
        placeholder="$0.00"
        disabled={disabled}
        onChangeText={(typed) => onChange((now) => ({ ...now, amount: typedAmount(typed) }))}
      />
      {tax ? <FormNote align={align}>{tax}</FormNote> : null}
    </View>
  );
}

const styles = StyleSheet.create({ buttons: { gap: space.sm } });
