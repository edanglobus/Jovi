// The new owner's checklist over a business's board (B330, design/v4/v0-release/phone-get-started.png).
import { Button, Card, colors, Icon, ProgressBar, StepRow, space, textStyles } from "@jovi/ui";
import { type Href, router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useGetStarted } from "../hooks/use-get-started";

export function GetStartedCard({ businessId }: { businessId: string }) {
  const { card, failed, hide } = useGetStarted(businessId);
  if (!card) return null;
  return (
    <Card>
      <View style={styles.head}>
        <View style={styles.words}>
          <Text accessibilityRole="header" style={styles.title}>
            {card.title}
          </Text>
          <Text style={styles.line}>{card.line}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={card.hideLabel}
          onPress={hide}
          style={({ pressed }) => [styles.hide, pressed && styles.pressed]}
        >
          <Icon name="x" color={colors.inkMuted} />
        </Pressable>
      </View>
      {failed ? (
        <Text accessibilityRole="alert" style={styles.failed}>
          {failed}
        </Text>
      ) : null}
      <View style={styles.bar}>
        <ProgressBar label={card.title} {...card.progress} />
      </View>
      {card.steps.map(({ key, start, opens, ...step }) => {
        const open = opens ? () => router.push(opens as Href) : undefined;
        return (
          <StepRow
            key={key}
            {...step}
            onPress={open}
            end={
              start ? (
                <Button size="sm" aria-label={start.label} onPress={open}>
                  {start.text}
                </Button>
              ) : null
            }
          />
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  words: { flex: 1, gap: space.xs },
  title: { ...textStyles.headline, color: colors.ink },
  line: { ...textStyles.callout, color: colors.inkMuted },
  // 44 by 44, its icon in line with the rows' ends.
  hide: {
    width: 44,
    height: 44,
    marginTop: -space.sm,
    marginEnd: -space.md,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.5 },
  failed: { ...textStyles.callout, color: colors.danger, marginTop: space.sm },
  bar: { marginTop: space.md, marginBottom: space.sm },
});
