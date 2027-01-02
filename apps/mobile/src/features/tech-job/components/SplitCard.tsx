// Close the job, the last card (design/v4/ux-review/phone-close-job.png): You keep and You owe, as the
// API worked them out. Loading, failed and offline stay in the card and never block Close job.
import { tokens } from "@jovi/shared";
import { Button, Card, FormNote, MoneyLines } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { type PreviewView, type SplitCard as Shown, splitCard } from "../close-preview";

type SplitLines = Extract<Shown, { kind: "split" }> & { view: PreviewView };

export function SplitCard({
  view,
  techName,
  title,
  onRetry,
}: {
  view: PreviewView;
  techName: string | null;
  /** Set under the customer's card (B1010), which has the tax and the total: who sees this one. */
  title?: string;
  onRetry: () => void;
}) {
  const now = splitCard(view, techName, title !== undefined);
  const [last, setLast] = useState<SplitLines | null>(null);
  if (now.kind === "split" && last?.view !== view) setLast({ ...now, view });
  else if (now.kind !== "split" && now.kind !== "loading" && last) setLast(null);
  // The last lines stay until the new ones are here: the page under the card must not jump.
  const isOld = now.kind === "loading" && last !== null;
  const card = isOld ? last : now;
  if (card.kind === "none") return null;
  const body = (
    <Card aria-live="polite" aria-busy={isOld} style={isOld && styles.old}>
      {card.kind === "split" ? <MoneyLines lines={card.lines} note={card.note} /> : null}
      {card.kind === "loading" ? <FormNote>{t("close.preview.loading")}</FormNote> : null}
      {card.kind === "message" ? (
        <View style={styles.message}>
          <FormNote>{t(card.textKey)}</FormNote>
          {card.retry ? (
            <Button variant="secondary" size="md" onPress={onRetry}>
              {t("close.preview.retry")}
            </Button>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
  if (title === undefined) return body;
  return (
    <View style={styles.titled}>
      <FormNote>{title}</FormNote>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  message: { gap: tokens.space[3] },
  old: { opacity: 0.5 },
  titled: { gap: tokens.space[2] },
});
