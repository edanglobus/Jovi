// Close the job / parts: the lines on this job with a count, and the part being typed. Van search,
// scan and recent parts wait on inventory (later versions). Rules: ../close-form.ts
import { type Cents, formatMoney, MAX_PART_NAME } from "@jovi/shared";
import { Button, CountRow, FormNote, Input, Segmented, space } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import {
  addPart,
  changeCount,
  noPart,
  type PartDraft,
  priceCents,
  removePart,
  type TypedPart,
} from "../close-form";

// Built on each render, so the words follow the locale (constants-and-text.md).
const payers = () =>
  (["business", "tech"] as const).map((value) => ({ value, label: t(`close.paidBy.${value}`) }));

export function PartsEditor({
  parts,
  part,
  disabled,
  onChange,
  onPart,
}: {
  parts: PartDraft[];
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
          disabled={disabled}
          onCount={(by) => onChange(changeCount(parts, index, by))}
          onRemove={() => onChange(removePart(parts, index))}
        />
      ))}
      <AddPart
        part={part}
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
  disabled,
  onCount,
  onRemove,
}: {
  part: PartDraft;
  disabled: boolean;
  onCount: (by: 1 | -1) => void;
  onRemove: () => void;
}) {
  const { name } = part;
  const each = t("close.partEach", { price: formatMoney(part.eachCents as Cents) });
  return (
    <CountRow
      title={name}
      line={`${each} · ${t(`close.paidBy.${part.paidBy}`)}`}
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
  disabled,
  onPart,
  onAdd,
}: {
  part: TypedPart;
  disabled: boolean;
  onPart: (part: TypedPart) => void;
  onAdd: (part: PartDraft) => boolean;
}) {
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState(false);
  const eachCents = priceCents(part.price);
  const name = part.name.trim();
  const isTyped = name !== "" || part.price.trim() !== "";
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
        value={part.price}
        disabled={disabled}
        inputMode="decimal"
        onChangeText={(text) => onPart({ ...part, price: text })}
        {...(tried && eachCents === null && { error: t("close.partPriceInvalid") })}
      />
      <Segmented
        field
        label={t("close.partPaidBy")}
        options={payers()}
        value={part.paidBy}
        disabled={disabled}
        onValueChange={(paidBy) => onPart({ ...part, paidBy })}
      />
      {refused ? <FormNote tone="error">{t("close.partRefused")}</FormNote> : null}
      <Button variant="secondary" size="md" disabled={disabled} onPress={add}>
        {t("close.savePart")}
      </Button>
      {isTyped ? (
        <Button variant="tertiary" size="md" disabled={disabled} onPress={start}>
          {t("close.clearPart")}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  lines: { gap: space.lg, paddingHorizontal: space.lg, paddingBottom: space.lg },
  fields: { gap: space.md },
});
