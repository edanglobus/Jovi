// Close job / Parts used: the lines on this job with a count stepper, and "Add a part". Van
// search, scan and recent parts wait on inventory (later versions). Rules: ../close-form.ts
import { type Cents, formatMoney, MAX_PART_NAME, type MoneyParty, oneLine } from "@jovi/shared";
import {
  LegacyButton as Button,
  ChoiceChips,
  colors,
  radius,
  space,
  TextField,
  textStyles,
} from "@jovi/ui";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import {
  addPart,
  changeCount,
  type PartDraft,
  partsTotals,
  priceCents,
  removePart,
} from "../close-form";

// Built on each render, so the words follow the locale (constants-and-text.md).
const payers = () =>
  (["business", "tech"] as const).map((value) => ({ value, label: t(`close.paidBy.${value}`) }));

export function PartsEditor({
  parts,
  onChange,
}: {
  parts: PartDraft[];
  onChange: (parts: PartDraft[]) => void;
}) {
  const totals = partsTotals(parts);
  return (
    <View style={styles.card}>
      <Text style={styles.heading}>{t("close.onThisJob")}</Text>
      <Text style={styles.muted}>
        {totals.lines === 0
          ? t("close.noParts")
          : t("close.partsCount", {
              count: totals.lines,
              cost: formatMoney(totals.totalCents as Cents),
            })}
      </Text>
      {parts.map((part, index) => (
        // Lines have no id: index keys are fine, a line only moves by being removed.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above
        <View key={index} style={styles.line}>
          <View style={styles.lineText}>
            <Text style={styles.name}>{part.name}</Text>
            <Text style={styles.muted}>
              {t("close.partEach", { price: formatMoney(part.eachCents as Cents) })}
            </Text>
            <Text style={part.paidBy === "tech" ? styles.techPaid : styles.businessPaid}>
              {t(`close.paidBy.${part.paidBy}`)}
            </Text>
          </View>
          <View style={styles.stepper}>
            <Step
              label="−"
              a11y={t("close.less")}
              onPress={() => onChange(changeCount(parts, index, -1))}
            />
            <Text style={styles.count}>{part.count}</Text>
            <Step
              label="+"
              a11y={t("close.more")}
              onPress={() => onChange(changeCount(parts, index, 1))}
            />
          </View>
          <Button
            variant="ghost"
            size="small"
            label={t("close.remove")}
            onPress={() => onChange(removePart(parts, index))}
          />
        </View>
      ))}
      <AddPart
        onAdd={(part) => {
          const next = addPart(parts, part);
          if (next === parts) return false;
          onChange(next);
          return true;
        }}
      />
    </View>
  );
}

function Step({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={styles.stepKey}
    >
      <Text style={styles.stepLabel}>{label}</Text>
    </Pressable>
  );
}

/** `onAdd` answers false when the line was refused (50 lines, or over the close limit). */
function AddPart({ onAdd }: { onAdd: (part: PartDraft) => boolean }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [paidBy, setPaidBy] = useState<MoneyParty>("business");
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState(false);
  if (!open) {
    return <Button variant="tinted" label={t("close.addPart")} onPress={() => setOpen(true)} />;
  }
  const eachCents = priceCents(price);
  return (
    <View style={styles.form}>
      <TextField
        label={t("close.partName")}
        value={name}
        onChangeText={setName}
        maxLength={MAX_PART_NAME}
      />
      <TextField
        label={t("close.partPrice")}
        value={price}
        onChangeText={setPrice}
        keyboardType="decimal-pad"
        prefix="$"
        error={tried && eachCents === null ? t("close.partPriceInvalid") : undefined}
      />
      <ChoiceChips
        label={t("close.partPaidBy")}
        choices={payers()}
        picked={paidBy}
        onPick={(value) => {
          if (value) setPaidBy(value);
        }}
      />
      {refused ? <Text style={styles.problem}>{t("close.partRefused")}</Text> : null}
      <Button
        variant="tinted"
        label={t("close.savePart")}
        disabled={oneLine(name) === ""}
        onPress={() => {
          setTried(true);
          if (eachCents === null) return;
          // Refused: keep what was typed and say why, so nothing vanishes.
          if (!onAdd({ name: oneLine(name), eachCents, count: 1, paidBy })) {
            setRefused(true);
            return;
          }
          setRefused(false);
          setName("");
          setPrice("");
          setTried(false);
          setOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  heading: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  line: { gap: space.sm },
  lineText: { gap: space.xs },
  name: { ...textStyles.headline, color: colors.ink },
  businessPaid: { ...textStyles.caption, color: colors.accent },
  techPaid: { ...textStyles.caption, color: colors.warning },
  stepper: { flexDirection: "row", alignItems: "center", gap: space.md },
  stepKey: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  stepLabel: { ...textStyles.title2, color: colors.ink },
  count: { ...textStyles.headline, color: colors.ink, minWidth: 32, textAlign: "center" },
  form: { gap: space.md },
  problem: { ...textStyles.footnote, color: colors.danger },
});
