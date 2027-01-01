// What the customer still owes, first on a closed job that isn't paid (B957, design/v4/servlex-look, picture 17).
import type { JobDetail } from "@jovi/shared";
import { tokens } from "@jovi/shared";
import { themed } from "@jovi/ui";
import { Text, View } from "react-native";
import { InvoiceButton } from "../../invoices";
import type { Zone } from "../../job-page";
import { owedWords } from "../closed-job-tabs";

export function OwedCard({
  businessId,
  job,
  zone,
}: {
  businessId: string;
  job: JobDetail;
  zone: Zone;
}) {
  const styles = useStyles();
  const words = owedWords(job, zone);
  if (!words) return null;
  return (
    <View style={styles.card}>
      <View accessible style={styles.words}>
        <Text style={styles.line}>{words.title}</Text>
        <Text style={styles.amount}>{words.amount}</Text>
        <Text style={styles.line}>{words.line}</Text>
      </View>
      <InvoiceButton businessId={businessId} job={job} />
    </View>
  );
}

const useStyles = themed((colors) => ({
  card: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: tokens.space[3],
    padding: tokens.space[4],
    borderRadius: tokens.radius.sheet,
    backgroundColor: colors.bg.card,
  },
  words: { flexShrink: 1 },
  line: { ...tokens.text.bodySmall, color: colors.text.tertiary },
  amount: {
    ...tokens.text.heading2,
    fontVariant: ["tabular-nums"],
    color: colors.step.lateText,
  },
}));
