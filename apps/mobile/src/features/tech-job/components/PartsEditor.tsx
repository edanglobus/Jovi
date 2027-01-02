// Close the job / parts: the lines on this job with a count, and the part being typed. Van search,
// scan and recent parts wait on inventory (later versions). Rules: ../close-form.ts
import { type Cents, formatMoney, MAX_PART_NAME, tokens } from "@jovi/shared";
import { Button, CountRow, FormNote, Input, Segmented } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import {
  addPart,
  changeCount,
  isPartTyped,
  noPart,
  type PartDraft,
  partName,
  priceCents,
  removePart,
  type TypedPart,
} from "../close-form";

// Built on each render, so the words follow the locale (constants-and-text.md).
const payerName = (payer: PartDraft["paidBy"], techName: string | null) =>
  payer === "tech" && techName
    ? t("close.owner.paidIt", { name: techName })
    : t(`close.paidBy.${payer}`);
const payers = (techName: string | null) =>
  (["business", "tech"] as const).map((value) => ({ value, label: payerName(value, techName) }));

export function PartsEditor({
  parts,
  part,
  techName,
  asksWho,
  disabled,
  onChange,
  onPart,
}: {
  parts: PartDraft[];
  /** The tech's, when an owner closes (B522); null: the tech closes. */
  techName: string | null;
  asksWho: boolean;
  /** The part being typed: the page holds it, so Close job can't lose it. */
  part: TypedPart;
  /** While the close is being sent, nothing changes. */
  disabled: boolean;
  onChange: (parts: PartDraft[]) => void;
  onPart: (part: TypedPart) => void;
}) {
  return (
    <View style={styles.lines}>
      {parts.map((line, index) => (
        <PartLine
          // Lines have no id: index keys are fine, a line only moves by being removed.
          // biome-ignore lint/suspicious/noArrayIndexKey: see above
          key={index}
          part={line}
          techName={techName}
          disabled={disabled}
          onCount={(by) => onChange(changeCount(parts, index, by))}
          onRemove={() => onChange(removePart(parts, index))}
        />
      ))}
      <AddPart
        part={part}
        techName={techName}
        asksWho={asksWho}
        disabled={disabled}
        onPart={onPart}
        onAdd={(added) => {
          const next = addPart(parts, added);
          if (next === parts) return false;
          onChange(next);
          return true;
        }}
      />
    </View>
  );
}

function PartLine({
  part,
  techName,
  disabled,
  onCount,
  onRemove,
}: {
  part: PartDraft;
  techName: string | null;
  disabled: boolean;
  onCount: (by: 1 | -1) => void;
  onRemove: () => void;
}) {
  const { name } = part;
  const each = t("close.partEach", { price: formatMoney(part.eachCents as Cents) });
  return (
    <CountRow
      title={name}
      line={`${each}, ${payerName(part.paidBy, techName)}`}
      count={part.count}
      disabled={disabled}
      onLess={() => onCount(-1)}
      onMore={() => onCount(1)}
      onRemove={onRemove}
      words={{
        remove: t("close.remove"),
        less: t("close.less", { name }),
        more: t("close.more", { name }),
        removeNamed: t("close.removeNamed", { name }),
      }}
    />
  );
}

/** `onAdd` answers false when the line was refused (50 lines, or over the close limit). */
function AddPart({
  part,
  techName,
  asksWho,
  disabled,
  onPart,
  onAdd,
}: {
  part: TypedPart;
  techName: string | null;
  asksWho: boolean;
  disabled: boolean;
  onPart: (part: TypedPart) => void;
  onAdd: (part: PartDraft) => boolean;
}) {
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState(false);
  const eachCents = priceCents(part.price);
  const name = partName(part);
  const start = () => {
    setTried(false);
    setRefused(false);
    onPart({ ...noPart(), paidBy: part.paidBy });
  };
  const add = () => {
    setTried(true);
    if (name === "" || eachCents === null) return;
    // Refused: keep what was typed and say why, so nothing vanishes.
    if (onAdd({ name, eachCents, count: 1, paidBy: part.paidBy })) start();
    else setRefused(true);
  };
  return (
    <View style={styles.fields}>
      <Input
        label={t("close.partName")}
        value={part.name}
        disabled={disabled}
        maxLength={MAX_PART_NAME}
        onChangeText={(text) => onPart({ ...part, name: text })}
        {...(tried && name === "" && { error: t("close.partNameNeeded") })}
      />
      <Input
        label={t("close.partPrice")}
        hint={t("close.partPriceHint")}
        value={part.price}
        disabled={disabled}
        inputMode="decimal"
        onChangeText={(text) => onPart({ ...part, price: text })}
        {...(tried && eachCents === null && { error: t("close.partPriceInvalid") })}
      />
      {asksWho ? (
        <Segmented
          field
          label={t("close.partPaidBy")}
          options={payers(techName)}
          value={part.paidBy}
          disabled={disabled}
          onValueChange={(paidBy) => onPart({ ...part, paidBy })}
        />
      ) : null}
      {refused ? <FormNote tone="error">{t("close.partRefused")}</FormNote> : null}
      <Button variant="secondary" size="md" disabled={disabled} onPress={add}>
        {t("close.savePart")}
      </Button>
      {isPartTyped(part) ? (
        <Button variant="tertiary" size="md" disabled={disabled} onPress={start}>
          {t("close.clearPart")}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  lines: {
    gap: tokens.space[4],
    paddingHorizontal: tokens.space[4],
    paddingBottom: tokens.space[4],
  },
  fields: { gap: tokens.space[3] },
});
