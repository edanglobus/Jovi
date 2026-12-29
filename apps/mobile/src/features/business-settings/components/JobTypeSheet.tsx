// The sheet of one job type, or of a new one (B582, grown from B299's share sheet): name, usual price,
// what to ask, tech share, Save and Stop offering. State and calls: ../hooks/use-job-type-sheet.ts; words: ../job-types.ts.
import { tokens } from "@jovi/shared";
import { Button, Dialog, FormNote, Input, ShareChoices, SheetPage, TextLink } from "@jovi/ui";
import { Modal, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { type OpenedJobType, useJobTypeSheet } from "../hooks/use-job-type-sheet";
import type { JobTypesList } from "../hooks/use-job-types";
import { codeText, stopBody } from "../job-types";
import { QuestionFields } from "./QuestionFields";

type Sheet = ReturnType<typeof useJobTypeSheet>;

export function JobTypeSheet({
  businessId,
  opened,
  list,
  onClose,
}: {
  businessId: string;
  opened: OpenedJobType;
  list: JobTypesList;
  onClose: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const sheet = useJobTypeSheet({ businessId, opened, list, onClose });
  const { share, failure } = sheet;
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={sheet.close}>
      <SheetPage
        title={sheet.jobType?.name ?? t("businessSettings.jobType.add")}
        action={{ label: t("businessSettings.jobType.cancel"), onPress: sheet.close }}
        bottomInset={bottom}
        footer={
          <>
            {failure ? <FormNote tone="error">{codeText(failure)}</FormNote> : null}
            <Button disabled={sheet.isOver} loading={sheet.busy} onPress={sheet.save}>
              {t("businessSettings.jobType.save")}
            </Button>
          </>
        }
      >
        <View style={styles.content}>
          {list.canEdit ? <Fields sheet={sheet} /> : null}
          <ShareChoices
            label={t("businessSettings.share.title")}
            follow={share.ownChoice}
            custom={share.customChoice}
            onPick={(choice) =>
              sheet.choose(
                choice === "follow"
                  ? { kind: "own" }
                  : { kind: "custom", percent: share.customChoice.percent },
              )
            }
            onStep={sheet.step}
            disabled={sheet.busy}
          />
          <FormNote>{t("businessSettings.share.body")}</FormNote>
          {list.canEdit ? <StopOffering sheet={sheet} /> : null}
        </View>
      </SheetPage>
    </Modal>
  );
}

function Fields({ sheet: { typed, lines, busy, type } }: { sheet: Sheet }) {
  const price = lines.price && codeText(lines.price);
  return (
    <>
      <Input
        label={t("businessSettings.jobType.name")}
        value={typed.name}
        disabled={busy}
        onChangeText={(name) => type({ name })}
        {...(lines.name && { error: codeText(lines.name) })}
      />
      <View style={styles.prices}>
        <Input
          label={t("businessSettings.jobType.from")}
          style={styles.price}
          inputMode="decimal"
          value={typed.min}
          disabled={busy}
          onChangeText={(min) => type({ min })}
          {...(price && { error: price })}
        />
        <Input
          label={t("businessSettings.jobType.to")}
          style={styles.price}
          inputMode="decimal"
          value={typed.max}
          disabled={busy}
          onChangeText={(max) => type({ max })}
        />
      </View>
      <FormNote>{t("businessSettings.jobType.priceHint")}</FormNote>
      <QuestionFields
        questions={typed.questions ?? []}
        lines={lines.questions ?? {}}
        disabled={busy}
        onChange={(questions) => type({ questions })}
      />
    </>
  );
}

function StopOffering({ sheet }: { sheet: Sheet }) {
  const { jobType, stopCheck, busy } = sheet;
  const isNewLook = useIsNewLook();
  if (!jobType) return null;
  const failure = stopCheck?.failure;
  const keep = {
    label: t("businessSettings.jobType.keep"),
    onPress: sheet.keep,
    disabled: busy,
  };
  const stop = {
    label: t("businessSettings.jobType.stopConfirm"),
    danger: true,
    loading: busy,
    onPress: sheet.stop,
  };
  return (
    <View style={styles.stop}>
      <TextLink tone="danger" disabled={busy} onPress={sheet.askStop}>
        {t("businessSettings.jobType.stop")}
      </TextLink>
      <FormNote>{t("businessSettings.jobType.stopNote")}</FormNote>
      <Dialog
        visible={stopCheck !== null}
        title={t("businessSettings.jobType.stopTitle", { name: jobType.name })}
        body={stopBody(jobType)}
        failed={failure ? codeText(failure) : null}
        {...(isNewLook ? { main: stop, second: keep } : { main: keep, second: stop })}
        onClose={sheet.keep}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: tokens.space[4] },
  // Large text: the second price goes under the first.
  prices: { flexDirection: "row", flexWrap: "wrap", gap: tokens.space[3] },
  price: { flexGrow: 1, flexBasis: 130 },
  stop: { alignItems: "center", gap: tokens.space[2] },
});
