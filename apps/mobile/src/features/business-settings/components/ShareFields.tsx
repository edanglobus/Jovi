// Tech share (B476, design/v4/onboarding/phone-tech-share.png): the percent, big, between − and +, and what
// it means on one example job. Words and money come from ../tech-share.ts.
import { SHARE_STEP, tokens } from "@jovi/shared";
import {
  Card,
  FormNote,
  Icon,
  PageSection,
  radius,
  space,
  textStyles,
  themed,
  useColors,
} from "@jovi/ui";
import { Pressable, Text, TextInput, useWindowDimensions, View } from "react-native";
import { t } from "../../../i18n";
import type { ShareExample, SharePartKey } from "../tech-share";
import type { FieldsProps } from "./EditFields";

export function ShareFields({
  view,
  onChange,
  onStep,
}: FieldsProps<"share"> & { onStep: (by: 1 | -1) => void }) {
  const styles = useStyles();
  const { values, errors, locked, example, note } = view;
  return (
    <>
      <Card>
        <View style={styles.stepper}>
          <Step by={-1} disabled={locked} onStep={onStep} />
          <Percent value={values.percent} disabled={locked} onChange={onChange} />
          <Step by={1} disabled={locked} onStep={onStep} />
        </View>
      </Card>
      {errors.percent ? <FormNote tone="error">{errors.percent}</FormNote> : null}
      {example ? <Example {...example} /> : null}
      <Text style={styles.note}>{note}</Text>
    </>
  );
}

function Percent({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled: boolean;
  onChange: (values: { percent: string }) => void;
}) {
  const styles = useStyles();
  const fontSize = useWindowDimensions().width < NARROW ? SMALL : BIG;
  // As wide as its digits, so "45%" stays in the middle.
  const width = Math.max(1, value.length) * DIGIT * fontSize;
  return (
    <View style={styles.percent}>
      <TextInput
        aria-label={t("businessSettings.techShare.title")}
        value={value}
        onChangeText={(percent) => onChange({ percent })}
        editable={!disabled}
        inputMode="numeric"
        selectTextOnFocus
        maxLength={4}
        allowFontScaling={false}
        style={[styles.big, styles.digits, { fontSize, width }]}
      />
      <Text aria-hidden allowFontScaling={false} style={[styles.big, { fontSize }]}>
        {t("businessSettings.percentSign")}
      </Text>
    </View>
  );
}

function Step({
  by,
  disabled,
  onStep,
}: {
  by: 1 | -1;
  disabled: boolean;
  onStep: (by: 1 | -1) => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const name = by === 1 ? "businessSettings.techShare.more" : "businessSettings.techShare.less";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(name, { step: SHARE_STEP })}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => onStep(by)}
      style={({ pressed }) => [styles.step, pressed && styles.pressed]}
    >
      <Icon name={by === 1 ? "plus" : "minus"} color={colors.text.secondary} />
    </Pressable>
  );
}

function Example({ title, bar, lines }: ShareExample) {
  const PART_COLORS = usePART_COLORS();
  const styles = useStyles();
  return (
    <PageSection title={title}>
      <Card>
        <View style={styles.lines}>
          {/* The lines under it say the same in words. */}
          <View aria-hidden style={styles.bar}>
            {bar.map(({ key, cents }) => (
              <View key={key} style={[styles.barPart, { flexGrow: cents }, PART_COLORS[key]]} />
            ))}
          </View>
          {lines.map(({ key, label, amount }) => (
            <View key={key} accessible style={styles.line}>
              <View style={[styles.dot, PART_COLORS[key]]} />
              <Text style={styles.lineLabel}>{label}</Text>
              <Text style={styles.lineAmount}>{amount}</Text>
            </View>
          ))}
        </View>
      </Card>
    </PageSection>
  );
}

/** The number is large already: with large text it would push − and + off the card. */
const BIG = 56;
const SMALL = 44;
/** Under this width "100%" needs the small one. */
const NARROW = 360;
/** A digit's width beside its size, the same for all with tabular numbers. */
const DIGIT = 0.64;

const usePART_COLORS = themed(
  (colors) =>
    ({
      parts: { backgroundColor: colors.chart.parts },
      tech: { backgroundColor: colors.chart.light },
      business: { backgroundColor: colors.chart.kept },
    }) satisfies Record<SharePartKey, { backgroundColor: string }>,
);

const useStyles = themed((colors) => ({
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  percent: { flexDirection: "row", alignItems: "center" },
  big: {
    ...textStyles.numberXl,
    color: colors.text.primary,
  },
  digits: { padding: 0, textAlign: "center" },
  step: {
    width: 52,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border.strong,
  },
  pressed: { backgroundColor: colors.bg.selected },
  lines: { gap: space.lg },
  bar: { flexDirection: "row", gap: space.xs, height: 28 },
  barPart: { flexBasis: 0, borderRadius: tokens.radius.badge },
  line: { flexDirection: "row", alignItems: "center", gap: space.md },
  dot: { width: 12, height: 12, borderRadius: space.xs },
  lineLabel: { ...textStyles.callout, color: colors.text.tertiary, flex: 1 },
  lineAmount: { ...tokens.text.body, fontWeight: "600", color: colors.text.primary },
  note: { ...textStyles.callout, color: colors.text.tertiary, paddingHorizontal: space.xs },
}));
