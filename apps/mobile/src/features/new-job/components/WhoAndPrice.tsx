// Who goes and the price in one card of the new look (B956, design/v4/servlex-look, picture 29): the two things
// said on the phone, each one line with Change. Who goes opens the list; the price is typed in its place.
import { centsOfText } from "@jovi/shared";
import { Button, FormNote, GroupCard, InputRow, ListRow, space, TextLink } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { lengthText } from "../../job-time";
import { moneyText } from "../../job-words";
import { draftLength, type NewJobDraft, usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { type WhoView, whoGoes } from "../who";

type Fields = Pick<NewJobForm, "errors" | "jobType" | "update">;

export function WhoAndPrice({
  form,
  draft,
  view,
  onWho,
}: {
  form: Fields & Pick<NewJobForm, "techsLoading" | "zone">;
  draft: NewJobDraft;
  view: WhoView;
  onWho: () => void;
}) {
  const goes = whoGoes(view, form.techsLoading);
  const isFailed = view.techs === null && view.can.canList && !form.techsLoading;
  return (
    <GroupCard>
      {goes ? (
        <ListRow
          key="who"
          title={goes.title}
          line={goes.line}
          tone={goes.isWarning ? "warning" : "neutral"}
          end={
            <TextLink aria-label={t("newJob.goes.change")} onPress={onWho}>
              {t("newJob.change")}
            </TextLink>
          }
        />
      ) : null}
      {goes && isFailed ? (
        <View key="failed" style={styles.note}>
          <FormNote tone="error">{t("newJob.who.failed")}</FormNote>
          <Button variant="secondary" size="sm" style={styles.start} onPress={form.zone.readAgain}>
            {t("newJob.retry")}
          </Button>
        </View>
      ) : null}
      <PriceRow key="price" form={form} draft={draft} />
    </GroupCard>
  );
}

export function PriceRow({ form, draft }: { form: Fields; draft: NewJobDraft }) {
  const { errors, jobType, update } = form;
  const [isTyping, setTyping] = useState(false);
  const cents = centsOfText(draft.price);
  const isShown = !isTyping && !errors.quotedPriceCents && typeof cents === "number";
  const about =
    jobType && t("newJob.priceToSay.about", { length: lengthText(draftLength(draft, jobType)) });
  if (isShown) {
    return (
      <ListRow
        title={moneyText(cents)}
        line={[t("newJob.priceToSay"), about].filter(Boolean).join(", ")}
        end={
          <TextLink aria-label={t("newJob.changePrice")} onPress={() => setTyping(true)}>
            {t("newJob.change")}
          </TextLink>
        }
      />
    );
  }
  return (
    <InputRow
      icon="wallet"
      label={t("newJob.priceToSay")}
      labelNote={about}
      placeholder={usualPrice(jobType) || t("newJob.price.placeholder")}
      value={draft.price}
      onChangeText={(value) => update("price", value)}
      onFocus={() => setTyping(true)}
      onBlur={() => setTyping(false)}
      autoFocus={isTyping}
      error={errors.quotedPriceCents}
      keyboardType="decimal-pad"
      ltr
    />
  );
}

const styles = StyleSheet.create({
  note: { padding: space.md, gap: space.sm },
  start: { alignSelf: "flex-start" },
});
