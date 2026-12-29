// Closing a job in the new look (B903, design/v4/servlex-look 9-tech): it asks only how the customer paid,
// and the answer closes it. Everything else (another amount, tax, parts, photo, note, email, who has the
// money) is on the full form, one press away.
import { AnswerTiles, BottomSheet, Button, FormNote, GroupCard, ListRow, TextLink } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage, t } from "../../../i18n";
import { askLine, askTitle } from "../close-ask";
import type { ClosePage } from "../hooks/use-close-page";
import { PartsConfirm } from "./PartsConfirm";

const FIRST = ["cash", "card", "zelle", "other"] as const;
const OTHERS = ["check", "venmo"] as const;
const tiles = <Id extends "cash" | "card" | "zelle" | "other" | "check" | "venmo">(
  ids: readonly Id[],
) => ids.map((id) => ({ id, label: t(`close.method.${id}`) }));

export function CloseSheet({
  page,
  onMore,
  onBack,
}: {
  page: ClosePage;
  /** Opens the full form; `parts`: at the parts. */
  onMore: (at: "all" | "parts") => void;
  onBack: () => void;
}) {
  const { top, bottom } = useSafeAreaInsets();
  const { sending, isReading, outcome } = page;
  if (outcome?.kind === "changed" || page.preview.view.kind === "changed") {
    return (
      <BottomSheet
        title={t("close.title")}
        close={{ label: t("close.cancel"), onPress: onBack }}
        insets={{ top, bottom }}
      >
        <FormNote tone="error">{t("close.changed")}</FormNote>
        <Button variant="secondary" onPress={onBack}>
          {t("close.backToJob")}
        </Button>
      </BottomSheet>
    );
  }
  const isBusy = sending || isReading || page.tax.isReading;
  return (
    <>
      <BottomSheet
        title={isReading ? t("close.ask.reading") : askTitle(page.customerName, page.filled)}
        line={isReading ? undefined : askLine(page.preview.view)}
        close={{ label: t("close.cancel"), onPress: onBack, disabled: sending }}
        insets={{ top, bottom }}
      >
        <Problem outcome={outcome} />
        <HowPaid page={page} isBusy={isBusy} />
        <AnswerTiles
          label={t("close.notPaid")}
          answers={[{ id: "not_paid", label: t("close.notPaid") }]}
          disabled={isBusy}
          working={sending && page.form.notPaid ? "not_paid" : null}
          onAnswer={page.onNotPaid}
        />
        <GroupCard>
          <ListRow
            title={t("close.ask.partsUsed")}
            line={t("close.ask.noParts")}
            end={
              <TextLink
                aria-label={`${t("close.rowAdd")}: ${t("close.ask.partsUsed")}`}
                disabled={isBusy}
                onPress={() => onMore("parts")}
              >
                {t("close.rowAdd")}
              </TextLink>
            }
          />
          <ListRow
            title={t("close.ask.more")}
            line={t("close.optional")}
            end={
              <TextLink
                aria-label={`${t("close.rowAdd")}: ${t("close.ask.more")}`}
                disabled={isBusy}
                onPress={() => onMore("all")}
              >
                {t("close.rowAdd")}
              </TextLink>
            }
          />
        </GroupCard>
        <View style={styles.different}>
          <TextLink disabled={isBusy} onPress={() => onMore("all")}>
            {t("close.ask.different")}
          </TextLink>
        </View>
      </BottomSheet>
      <PartsConfirm page={page} />
    </>
  );
}

function HowPaid({ page, isBusy }: { page: ClosePage; isBusy: boolean }) {
  const [isOther, setIsOther] = useState(false);
  const shared = { disabled: isBusy, working: page.sending ? page.form.paymentMethod : null };
  if (!isOther) {
    return (
      <AnswerTiles
        {...shared}
        label={t("close.method")}
        answers={tiles(FIRST)}
        onAnswer={(how) => (how === "other" ? setIsOther(true) : page.onPaid(how))}
      />
    );
  }
  return (
    <>
      <FormNote>{t("close.otherMethod")}</FormNote>
      <AnswerTiles
        {...shared}
        label={t("close.otherMethod")}
        answers={tiles(OTHERS)}
        onAnswer={page.onPaid}
      />
      <TextLink disabled={isBusy} onPress={() => setIsOther(false)}>
        {t("close.ask.back")}
      </TextLink>
    </>
  );
}

function Problem({ outcome }: Pick<ClosePage, "outcome">) {
  if (outcome?.kind === "offline") return <FormNote tone="error">{t("close.offline")}</FormNote>;
  if (outcome?.kind !== "failed") return null;
  return <FormNote tone="error">{errorMessage(outcome.error)}</FormNote>;
}

const styles = StyleSheet.create({ different: { alignItems: "center" } });
