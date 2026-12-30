// A screen's loading, empty, failed or offline card, with at most one button under it (designs
// states-today and states-search-and-filters). The screen picks the words; this draws them.
import { Text, View } from "react-native";
import { useNewGroups } from "../group-look";
import { themed } from "../look";
import { radius, space, textStyles } from "../tokens";
import { Button } from "./Button";
import { ProblemCard } from "./ProblemCard";

export type StateCardTone = "neutral" | "danger" | "warning";

export interface StateCardProps {
  tone: StateCardTone;
  title: string;
  /** No body (loading): the title shows muted. */
  body?: string | null;
  action?: { label: string; onPress: () => void } | null;
  /** Inside a scroll under other content: no full-height layout. */
  inline?: boolean;
}

const useFills = themed(
  (colors): Record<StateCardTone, string> => ({
    neutral: colors.legacy.surface,
    danger: colors.legacy.dangerSoft,
    warning: colors.legacy.warningSoft,
  }),
);

export function StateCard(props: StateCardProps) {
  const { title, body, action } = props;
  return useNewGroups() ? <ProblemCard {...{ title, body, action }} /> : <BoxedState {...props} />;
}

function BoxedState({ tone, title, body, action, inline = false }: StateCardProps) {
  const styles = useStyles();
  const fill = useFills()[tone];
  return (
    <View style={inline ? styles.inline : styles.wrap}>
      <View style={[styles.card, { backgroundColor: fill }]} accessible>
        <Text style={body ? styles.headline : styles.muted}>{title}</Text>
        {body ? <Text style={styles.muted}>{body}</Text> : null}
      </View>
      {action ? (
        <Button variant="secondary" onPress={action.onPress}>
          {action.label}
        </Button>
      ) : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  wrap: { flex: 1, justifyContent: "space-between", gap: space.lg },
  inline: { gap: space.lg },
  card: {
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
  },
  headline: { ...textStyles.headline, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));
