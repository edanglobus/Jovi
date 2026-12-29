// "Taking jobs" on Today in the new look (B900, design/v4/servlex-look/5-offers.webp): one switch per business,
// always there. It waits for the API's answer.
import { tokens } from "@jovi/shared";
import { FormNote, StepGroup, themed, useColors } from "@jovi/ui";
import { Switch, Text, View } from "react-native";
import { useTakingSwitch, type useTakingSwitches } from "../hooks/use-taking-jobs";

type Row = ReturnType<typeof useTakingSwitches>[number];

export function TakingSwitches({ rows }: { rows: readonly Row[] }) {
  if (rows.length === 0) return null;
  return (
    <StepGroup>
      {rows.map((row) => (
        <TakingRow key={row.businessId} row={row} />
      ))}
    </StepGroup>
  );
}

function TakingRow({ row: { businessId, title, line, on } }: { row: Row }) {
  const { status } = useColors();
  const styles = useStyles();
  const { sending, failed, press } = useTakingSwitch(businessId);
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <View style={styles.words}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.line}>{line}</Text>
        </View>
        <Switch
          accessibilityLabel={title}
          accessibilityHint={line}
          value={on}
          disabled={sending}
          onValueChange={press}
          trackColor={{ true: status.success }}
        />
      </View>
      {failed ? <FormNote tone="error">{failed}</FormNote> : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  box: {
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[2],
    gap: tokens.space[2],
  },
  row: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: tokens.space[3] },
  words: { flex: 1 },
  title: { ...tokens.text.body, fontWeight: "600", color: colors.text.primary },
  line: { ...tokens.text.bodySmall, color: colors.text.tertiary },
}));
