// The cards of a draft in the new look (B936, design/v4/servlex-look 32, "New estimate"), of an estimate and an
// invoice: its items, what they come to, what goes with it and the one blue button.
import {
  estimateLimits,
  isBlankPricedLine,
  type PricedForm,
  type PricedFormField,
} from "@jovi/shared";
import {
  Button,
  FactRows,
  FormNote,
  GroupCard,
  InfoRow,
  InputRow,
  ListRow,
  TextLink,
} from "@jovi/ui";
import type { ReactElement, ReactNode } from "react";
import { t } from "../../../i18n";
import {
  centsText,
  itemRows,
  lineCents,
  type PricedPage,
  problemText,
  totalLines,
} from "../priced-view";
import { type ItemFlow, ItemSheet } from "./ItemSheet";

type Draft = Pick<PricedPage, "form" | "problems">;
type OnType = (field: PricedFormField, typed: Partial<PricedForm>) => void;

/** `openItem`: the one the person opened; a new page's first item is not, or its sheet would cover the page. */
export function NewItems({
  view,
  flow,
  openItem,
}: {
  view: PricedPage;
  flow: ItemFlow;
  openItem: number | null;
}) {
  const { lines } = view.form;
  const blank = lines.findIndex(isBlankPricedLine);
  const add = () => (blank === -1 ? flow.addItem() : flow.openItem(blank));
  return (
    <>
      <GroupCard>
        {itemRows(view).map((row, at) => {
          const line = lines[at];
          if (!line || isBlankPricedLine(line)) return null;
          const cents = lineCents(line);
          return (
            <ListRow
              key={row.id}
              title={row.name}
              line={row.line}
              tone={row.hasProblem ? "error" : "neutral"}
              amount={cents === null ? row.amount : centsText(cents)}
              isInPlace
              onPress={() => flow.openItem(at)}
            />
          );
        })}
        <ListRow
          key="add"
          icon="plus"
          title={t("priced.addAnItem")}
          disabled={blank === -1 && lines.length >= estimateLimits.maxLines}
          isInPlace
          onPress={add}
        />
      </GroupCard>
      {openItem === null ? null : <ItemSheet view={view} flow={flow} at={openItem} />}
    </>
  );
}

const LABELS: Record<string, () => string> = { subtotal: () => t("priced.beforeTax") };

/** `total`: what the last line is called ("To pay"). `before`: the rows over it. */
export function Totals({ view, total }: { view: PricedPage; total?: string }) {
  return (
    <>
      <FactRows
        rows={totalLines(view).map(({ key, label, amount }) => ({
          key,
          label: key === "total" ? (total ?? label) : (LABELS[key]?.() ?? label),
          value: amount,
          isTotal: key === "total",
        }))}
      />
      {view.isStale ? <FormNote>{t("priced.saveForTotal")}</FormNote> : null}
    </>
  );
}

/** How long it is good for (`children`), where it goes, and the tax. */
export function GoesWith({
  view: { form, problems },
  email,
  onType,
  children,
}: {
  view: Draft;
  /** null: they have none; undefined: not known, or not theirs to see. */
  email: string | null | undefined;
  onType: OnType;
  children?: ReactNode;
}) {
  return (
    <GroupCard>
      {children}
      {email === undefined ? null : (
        <InfoRow label={t("priced.goesTo")} value={email ?? t("priced.noEmailYet")} />
      )}
      <InputRow
        icon="wallet"
        label={t("priced.taxPercent")}
        inputMode="decimal"
        placeholder={t("priced.noTax")}
        value={form.taxPercent}
        onChangeText={(taxPercent) => onType("taxPercent", { taxPercent })}
        error={problemText("taxPercent", problems.taxPercent)}
      />
    </GroupCard>
  );
}

export function DraftNote({
  view: { form, problems },
  who,
  onType,
}: {
  view: Draft;
  who: string;
  onType: OnType;
}) {
  return (
    <GroupCard>
      <InputRow
        icon="list"
        label={t("priced.noteTo", { who })}
        placeholder={t("priced.noteHint")}
        multiline
        value={form.note}
        onChangeText={(note) => onType("note", { note })}
        error={problemText("note", problems.note)}
      />
    </GroupCard>
  );
}

/** Across from the way back. */
export function SaveDraft({
  canSave,
  isSaving,
  onSave,
}: {
  canSave: boolean;
  isSaving: boolean;
  onSave: () => void;
}) {
  return (
    <TextLink disabled={!canSave} onPress={onSave}>
      {t(isSaving ? "working.saving" : "priced.save")}
    </TextLink>
  );
}

/** Why it can't go yet, over the button that sends it. */
export function DraftFooter({
  view,
  who,
  said,
  noEmail,
  canSend,
  isSending,
  onSend,
}: {
  view: Pick<PricedPage, "problems"> & { hasItems: boolean };
  who: string;
  /** What the last press did (LastPress). */
  said: ReactElement;
  /** They have no email, in the page's words. */
  noEmail: string | null;
  canSend: boolean;
  isSending: boolean;
  onSend: () => void;
}) {
  const hasProblems = Object.keys(view.problems).length > 0;
  return (
    <>
      {hasProblems ? <FormNote tone="error">{t("priced.problems")}</FormNote> : null}
      {noEmail && view.hasItems ? <FormNote>{noEmail}</FormNote> : null}
      {said}
      <Button loading={isSending} disabled={!canSend} onPress={onSend}>
        {t("priced.sendTo", { who })}
      </Button>
    </>
  );
}
