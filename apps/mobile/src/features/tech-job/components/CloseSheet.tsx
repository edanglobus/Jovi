// Closing a job in the new look (B903, design/v4/servlex-look 9-tech): it asks only how the customer paid,
// and the answer closes it. Everything else (another amount, tax, parts, photo, note, email, who has the
// money) is on the full form, one press away.
import {
  AnswerTiles,
  BottomSheet,
  Button,
  FormNote,
  GroupCard,
  ListRow,
  RowButton,
  TextLink,
} from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage, t } from "../../../i18n";
import { SourceRow } from "../../job-source";
import { askLine, askTitle } from "../close-ask";
import type { ClosePage } from "../hooks/use-close-page";
import { payAnswers } from "./PaidPart";
import { PartsConfirm } from "./PartsConfirm";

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
        <AnswerTiles
          label={t("close.method")}
          answers={payAnswers()}
          disabled={isBusy}
          working={workingOf(page)}
          onAnswer={(how) => (how === "not_paid" ? page.onNotPaid() : page.onPaid(how))}
        />
        <GroupCard>
          <ListRow
            title={t("close.ask.partsUsed")}
            line={t("close.ask.noParts")}
            end={
              <RowButton
                icon="plus"
                aria-label={`${t("close.rowAdd")}: ${t("close.ask.partsUsed")}`}
                disabled={isBusy}
                onPress={() => onMore("parts")}
              >
                {t("close.rowAdd")}
              </RowButton>
            }
          />
          {page.source ? (
            <SourceRow source={page.source} empty={t("close.optional")} disabled={isBusy} />
          ) : null}
          <ListRow
            title={t("close.ask.more")}
            line={t("close.optional")}
            end={
              <RowButton
                icon="plus"
                aria-label={`${t("close.rowAdd")}: ${t("close.ask.more")}`}
                disabled={isBusy}
                onPress={() => onMore("all")}
              >
                {t("close.rowAdd")}
              </RowButton>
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

const workingOf = ({ sending, form }: ClosePage) => {
  if (!sending) return null;
  return form.notPaid ? "not_paid" : form.paymentMethod;
};

function Problem({ outcome }: Pick<ClosePage, "outcome">) {
  if (outcome?.kind === "offline") return <FormNote tone="error">{t("close.offline")}</FormNote>;
  if (outcome?.kind !== "failed") return null;
  return <FormNote tone="error">{errorMessage(outcome.error)}</FormNote>;
}

const styles = StyleSheet.create({ different: { alignItems: "center" } });
