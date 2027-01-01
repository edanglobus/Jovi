// The new owner's checklist over a business's board (B330, design/v4/v0-release/phone-get-started.png).
import { tokens } from "@jovi/shared";
import { Button, Card, IconButton, ProgressBar, StepRow, space, themed } from "@jovi/ui";
import { type Href, router } from "expo-router";
import { Text, View } from "react-native";
import { useIsNewLook } from "../../appearance";
import { MascotPeek } from "../../brand";
import { useGetStarted } from "../hooks/use-get-started";
import { FirstSteps } from "./FirstSteps";

export function GetStartedCard({
  businessId,
  welcome = null,
}: {
  businessId: string;
  /** In the new look, on a day with nothing else yet: who is welcomed. */
  welcome?: { name: string | null } | null;
}) {
  const styles = useStyles();
  const isNewLook = useIsNewLook();
  const { card, failed, hiding, hide, onOpenStep } = useGetStarted(businessId);
  if (!card) return null;
  if (isNewLook) {
    return <FirstSteps {...{ card, welcome, failed, onOpenStep }} onHide={hiding ? null : hide} />;
  }
  return (
    <MascotPeek>
      <Card>
        <View style={styles.head}>
          <View style={styles.words}>
            <Text accessibilityRole="header" style={styles.title}>
              {card.title}
            </Text>
            <Text style={styles.line}>{card.line}</Text>
          </View>
          <View style={styles.hide}>
            <IconButton
              icon="x"
              look="bare"
              size={44}
              accessibilityLabel={card.hideLabel}
              busy={hiding}
              onPress={hide}
            />
          </View>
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
          const open = opens
            ? () => {
                onOpenStep(key);
                router.push(opens as Href);
              }
            : undefined;
          return (
            <StepRow
              key={key}
              {...step}
              onPress={open}
              end={
                start ? (
                  <Button variant="secondary" size="sm" aria-label={start.label} onPress={open}>
                    {start.text}
                  </Button>
                ) : null
              }
            />
          );
        })}
      </Card>
    </MascotPeek>
  );
}

const useStyles = themed((colors) => ({
  head: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  words: { flex: 1, gap: space.xs },
  title: { ...tokens.text.body, fontWeight: "600", color: colors.text.primary },
  line: { ...tokens.text.bodySmall, color: colors.text.tertiary },
  // Its icon in line with the title and the rows' ends.
  hide: { marginTop: -space.sm, marginEnd: -space.md },
  failed: { ...tokens.text.bodySmall, color: colors.status.danger, marginTop: space.sm },
  bar: { marginTop: space.md, marginBottom: space.sm },
}));
