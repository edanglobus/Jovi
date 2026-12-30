// Settle up with one person (B865), on the Money tab, a tech's balance and the jobs to settle: who
// gives whom, why, and after it "You and Mike are square". After a failure the main button is Try again.
import { tokens } from "@jovi/shared";
import { Avatar, Button, DonePage, FormNote, NewGroups, SheetPage, themed } from "@jovi/ui";
import { useEffect } from "react";
import { AccessibilityInfo, Modal, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import type { useSettle } from "../hooks/use-settle";
import type { SettleDialog } from "../settle";
import { SettleWhyCard } from "./SettleWhyCard";
import { WhyLines } from "./WhyLines";

type Settle = ReturnType<typeof useSettle>;

export function SettleConfirm({
  settle,
  canSend,
}: {
  settle: Settle;
  /** False on a saved list: the balance may have changed since. */
  canSend: boolean;
}) {
  const { businessId, dialog, square, cancel, confirm } = settle;
  const isNewLook = useIsNewLook();
  if (!dialog && !square) return null;
  const CheckPage = isNewLook ? NewCheck : Check;
  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={cancel}>
      {square ? <Square words={square} onDone={cancel} /> : null}
      {dialog ? (
        <CheckPage
          dialog={dialog}
          businessId={businessId}
          canSend={canSend}
          onCancel={cancel}
          onConfirm={() => void confirm()}
        />
      ) : null}
    </Modal>
  );
}

type CheckProps = {
  dialog: NonNullable<Settle["dialog"]>;
  businessId: string;
  canSend: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/** "Mike gives you $834.75", why line by line, and one button (B912, design/v4/servlex-look/7-money.webp). */
function NewCheck({ dialog, businessId, canSend, onCancel, onConfirm }: CheckProps) {
  const { techId, balanceCents, jobs, words, sending, failed } = dialog;
  const { bottom } = useSafeAreaInsets();
  return (
    <NewGroups>
      <SheetPage
        title={words.title}
        isSentence
        subtitle={
          jobs ? t("money.settle.jobsWhenDone", { count: jobs }) : t("money.settle.whenDone")
        }
        action={{ label: words.cancel, onPress: onCancel }}
        bottomInset={bottom}
        footer={
          <>
            {failed ? <FormNote tone="error">{failed}</FormNote> : null}
            <Button
              disabled={!canSend}
              loading={sending}
              loadingLabel={t("working.saving")}
              onPress={onConfirm}
            >
              {failed ? t("money.retry") : words.shortConfirm}
            </Button>
          </>
        }
      >
        <WhyLines
          businessId={businessId}
          techId={techId}
          look={{ techFirst: words.first, balance: balanceCents < 0 ? "you_owe" : "owed_to_you" }}
          settles={balanceCents}
        />
      </SheetPage>
    </NewGroups>
  );
}

function Check({
  dialog: { techId, balanceCents, words, sending, failed },
  businessId,
  canSend,
  onCancel,
  onConfirm,
}: CheckProps) {
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  return (
    <SheetPage
      title={t("money.owner.settleUpWith", { name: words.name })}
      action={{ label: words.cancel, onPress: onCancel }}
      bottomInset={bottom}
      footer={
        <>
          {failed ? <FormNote tone="error">{failed}</FormNote> : null}
          <Button
            disabled={!canSend}
            loading={sending}
            loadingLabel={t("working.saving")}
            onPress={onConfirm}
          >
            {failed ? t("money.retry") : words.confirm}
          </Button>
        </>
      }
    >
      <View style={styles.head}>
        <Avatar name={words.name} size="lg" />
        <View accessible aria-label={words.title} style={styles.who}>
          <Text style={styles.lead}>{words.lead}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.amount}>
            {words.amount}
          </Text>
        </View>
        <Text style={styles.body}>{words.body}</Text>
      </View>
      <SettleWhyCard businessId={businessId} techId={techId} balanceCents={balanceCents} />
    </SheetPage>
  );
}

function Square({ words, onDone }: { words: SettleDialog; onDone: () => void }) {
  const { bottom } = useSafeAreaInsets();
  // The page changes inside the open sheet, which a screen reader does not say by itself.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(words.square);
  }, [words.square]);
  return (
    <DonePage
      picture={<Avatar name={words.name} size="lg" />}
      title={words.square}
      subtitle={t("money.settle.squareBody", { amount: words.amount })}
      bottomInset={bottom}
      footer={<Button onPress={onDone}>{t("money.settle.done")}</Button>}
    >
      {null}
    </DonePage>
  );
}

const useStyles = themed((colors) => ({
  head: { alignItems: "center", gap: tokens.space[2], paddingVertical: tokens.space[4] },
  who: { alignItems: "center" },
  lead: { ...tokens.text.body, color: colors.text.secondary },
  amount: { ...tokens.text.display, fontVariant: ["tabular-nums"], color: colors.text.primary },
  body: { ...tokens.text.bodySmall, color: colors.text.tertiary, textAlign: "center" },
}));
