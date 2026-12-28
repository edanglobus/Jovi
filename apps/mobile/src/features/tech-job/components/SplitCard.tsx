// Close the job, the last card (design/v4/ux-review/phone-close-job.png): You keep and You give, as the
// API worked them out. Loading, failed and offline stay in the card and never block Close job.
import { tokens } from "@jovi/shared";
import { Button, Card, FormNote, MoneyLines } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { type PreviewView, splitCard } from "../close-preview";

export function SplitCard({
  view,
  techName,
  onRetry,
}: {
  view: PreviewView;
  techName: string | null;
  onRetry: () => void;
}) {
  const card = splitCard(view, techName);
  if (card.kind === "none") return null;
  return (
    <Card aria-live="polite">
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
}

const styles = StyleSheet.create({ message: { gap: tokens.space[3] } });
