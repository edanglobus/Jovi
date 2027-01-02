// The last group of New job's one page (B1033): the price, where they found the business, and one row for the note
// and what most jobs don't need. Each is kept as it is typed.
import { centsOfText, leadSources, saidLength, taxRateText } from "@jovi/shared";
import {
  ChoiceChips,
  FieldGroup,
  FieldRow,
  GroupCard,
  SideField,
  SideRow,
  SwitchRow,
  ValueRow,
} from "@jovi/ui";
import { useState } from "react";
import { t } from "../../../i18n";
import { lengthText } from "../../job-time";
import { BottomSheet } from "../../shell";
import { draftLength, type NewJobDraft, tidyPrice, usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { hasMoreTrouble, moreWords } from "../page";
import { LengthChips } from "./LengthChips";

type Fields = Pick<NewJobForm, "errors" | "jobType" | "edit" | "update" | "savedRate">;
type Props = {
  form: Fields;
  draft: NewJobDraft;
  /** With the price and the source the page filled in by itself. */
  shown: NewJobDraft;
};
type Source = (typeof leadSources)[number];

/** "Came back" is said of a person; the saved word is a report's. */
const sourceLabel = (source: Source): string =>
  source === "repeat" ? t("newJob.page.fromRepeat") : t(`newJob.source.${source}`);

export function RestPart({ form, draft, shown }: Props) {
  const { errors, jobType } = form;
  const [sheet, setSheet] = useState<"source" | "more" | null>(null);
  const [isTyping, setTyping] = useState(false);
  const typePrice = (price: string) =>
    form.edit((current) => ({ ...current, price, isOwnPrice: true }), ["quotedPriceCents"]);
  const isOdd = !isTyping && centsOfText(shown.price) === undefined;
  return (
    <>
      <FieldGroup>
        <FieldRow
          key="price"
          icon="tag"
          label={t("newJob.price")}
          usual={usualPrice(jobType) || undefined}
          add={t("newJob.page.add")}
          value={shown.price}
          onChangeText={typePrice}
          onFocus={() => setTyping(true)}
          onBlur={() => {
            setTyping(false);
            form.edit((current) => ({ ...current, price: tidyPrice(current.price) }));
          }}
          error={errors.quotedPriceCents ?? (isOdd ? t("newJob.problem.priceInvalid") : undefined)}
          selectTextOnFocus
          keyboardType="decimal-pad"
          ltr
        />
        <ValueRow
          key="source"
          icon="megaphone"
          label={t("newJob.page.source")}
          value={shown.leadSource ? sourceLabel(shown.leadSource) : ""}
          add={t("newJob.page.add")}
          error={errors.leadSource}
          onPress={() => setSheet("source")}
        />
        <ValueRow
          key="more"
          icon="message"
          label={t("newJob.page.more")}
          value={moreWords(draft, jobType)}
          add={t("newJob.page.add")}
          error={hasMoreTrouble(errors) ? t("newJob.page.moreCheck") : undefined}
          onPress={() => setSheet("more")}
        />
      </FieldGroup>
      <BottomSheet
        title={t("newJob.source")}
        closeLabel={t("newJob.page.close")}
        isOpen={sheet === "source"}
        onClose={() => setSheet(null)}
      >
        <ChoiceChips
          label={t("newJob.source")}
          hideLabel
          choices={leadSources.map((value) => ({ value, label: sourceLabel(value) }))}
          picked={shown.leadSource}
          onPick={(leadSource) => {
            form.edit((current) => ({ ...current, leadSource, isOwnSource: true }), ["leadSource"]);
            setSheet(null);
          }}
        />
      </BottomSheet>
      <MoreSheet
        form={form}
        draft={draft}
        isOpen={sheet === "more"}
        onClose={() => setSheet(null)}
      />
    </>
  );
}

function MoreSheet({
  form,
  draft,
  isOpen,
  onClose,
}: Omit<Props, "shown"> & { isOpen: boolean; onClose: () => void }) {
  const { errors, jobType, savedRate } = form;
  const [isLength, setLength] = useState(false);
  const length = jobType && saidLength(draftLength(draft, jobType), jobType.durationMinutes);
  return (
    <BottomSheet
      title={t("newJob.page.more")}
      closeLabel={t("newJob.page.close")}
      isOpen={isOpen}
      onClose={onClose}
    >
      <GroupCard>
        <SideField
          label={t("newJob.page.note")}
          placeholder={t("newJob.page.add")}
          value={draft.notes}
          onChangeText={(value) => form.update("notes", value)}
          error={errors.notes}
          multiline
        />
        <SwitchRow
          label={t("newJob.urgent")}
          hint={t("newJob.more.urgent")}
          value={draft.urgent}
          onValueChange={(value) => form.update("urgent", value)}
        />
        <SideField
          label={t("newJob.more.apt")}
          placeholder={t("newJob.page.add")}
          value={draft.aptNote}
          onChangeText={(value) => form.update("aptNote", value)}
        />
        <SideField
          label={t("newJob.page.email")}
          placeholder={t("newJob.page.add")}
          value={draft.customerEmail}
          onChangeText={(value) => form.update("customerEmail", value)}
          error={errors.customerEmail}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={254}
        />
        <SideField
          label={t("newJob.page.tax")}
          placeholder={t("priced.noTax")}
          value={draft.tax ?? taxRateText(savedRate)}
          onChangeText={(value) => form.update("tax", value)}
          error={errors.taxBasisPoints}
          keyboardType="decimal-pad"
        />
        {jobType ? (
          <SideRow
            label={t("newJob.page.length")}
            value={length ? lengthText(length) : ""}
            placeholder={t("newJob.page.add")}
            isOpen={isLength}
            onPress={() => setLength((now) => !now)}
          />
        ) : null}
      </GroupCard>
      {jobType && (isLength || errors.durationMinutes) ? (
        // A new job type starts again, so a box left open for the old one closes.
        <LengthChips
          key={jobType.id}
          isInSheet
          minutes={draftLength(draft, jobType)}
          error={errors.durationMinutes}
          onChange={(minutes) => form.update("durationMinutes", minutes)}
        />
      ) : null}
    </BottomSheet>
  );
}
