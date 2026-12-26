// The look of an offer and of the next job on a tech's Today (design/v4/ux-review/phone-tech-today.png):
// a label, the words (a tap opens the page), then the buttons, under each other when there is no room.
import { tokens } from "@jovi/shared";
import { Card, themed, useRoomy } from "@jovi/ui";
import { type Href, router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

export function TodayCard({
  label,
  tone,
  end,
  title,
  line,
  href,
  children,
}: {
  label: string;
  tone: "offer" | "job";
  /** At the end of the label's line: "Sent 2 min ago". */
  end: string | null;
  title: string;
  line: string;
  href: Href;
  /** What the last press answered, then `CardButtons`. */
  children?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[label, end, title, line].filter(Boolean).join(", ")}
        onPress={() => router.push(href)}
        style={({ pressed }) => [styles.words, pressed && styles.pressed]}
      >
        <CardWords label={label} tone={tone} end={end} title={title} line={line} />
      </Pressable>
      {children ? <CardUnder>{children}</CardUnder> : null}
    </Card>
  );
}

/** The words of the card, also for a page that shows it with no press (OfferScreen, Message). */
export function CardWords({
  label,
  tone,
  end,
  title,
  line,
  isHeading = false,
  isUrgent = false,
}: {
  label?: string;
  tone?: "offer" | "job";
  end?: string | null;
  title: string;
  line?: string | undefined;
  /** The title names the page. */
  isHeading?: boolean;
  /** The line is red. */
  isUrgent?: boolean;
}) {
  const styles = useStyles();
  return (
    <View style={styles.gap}>
      {label ? (
        <View style={styles.top}>
          <Text style={[styles.label, tone === "offer" && styles.offer]}>{label}</Text>
          {end ? <Text style={styles.end}>{end}</Text> : null}
        </View>
      ) : null}
      <Text role={isHeading ? "heading" : undefined} style={styles.title}>
        {title}
      </Text>
      {line ? <Text style={[styles.line, isUrgent && styles.urgent]}>{line}</Text> : null}
    </View>
  );
}

/** What stands under the words: notes, then the buttons. */
export function CardUnder({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.under}>{children}</View>;
}

/** The main button takes the room that is left; `side` is as wide as its words. */
export function CardButtons({
  main,
  side,
  sideFirst = false,
}: {
  main: ReactNode;
  side: ReactNode;
  sideFirst?: boolean;
}) {
  const styles = useStyles();
  const roomy = useRoomy();
  const wide = main ? <View style={roomy ? styles.main : null}>{main}</View> : null;
  // Under each other the main button comes first, near the words.
  return (
    <View style={roomy ? styles.row : styles.column}>
      {roomy && sideFirst ? side : null}
      {wide}
      {roomy && sideFirst ? null : side}
    </View>
  );
}

const useStyles = themed((colors) => ({
  words: { minHeight: 44 },
  gap: { gap: tokens.space[1] },
  pressed: { opacity: 0.6 },
  top: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: tokens.space[3],
    marginBottom: tokens.space[2],
  },
  label: {
    ...tokens.text.caption,
    fontWeight: "600",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: colors.text.link,
  },
  offer: { color: colors.status.warning },
  end: { ...tokens.text.bodySmall, color: colors.text.tertiary },
  title: { ...tokens.text.heading2, color: colors.text.primary },
  line: { ...tokens.text.body, color: colors.text.tertiary },
  urgent: { color: colors.status.danger },
  under: { gap: tokens.space[2], marginTop: tokens.space[4] },
  row: { flexDirection: "row", gap: tokens.space[2] },
  column: { gap: tokens.space[2] },
  main: { flex: 1 },
}));
