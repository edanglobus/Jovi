// The price in the new look (B907, design/v4/servlex-look/1-smart-fields.webp): big once it is typed, with Change;
// before that a field. Beside its title: how long the job takes.
import { centsOfText, tokens } from "@jovi/shared";
import { GroupCard, InputRow, space, TextLink, themed } from "@jovi/ui";
import { useState } from "react";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import { lengthText } from "../../job-time";
import { moneyText } from "../../job-words";
import { draftLength, type NewJobDraft, usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";

type Fields = Pick<NewJobForm, "errors" | "jobType" | "update">;

export function PriceToSay({ form, draft }: { form: Fields; draft: NewJobDraft }) {
  const styles = useStyles();
  const { errors, jobType, update } = form;
  const [isTyping, setTyping] = useState(false);
  const cents = centsOfText(draft.price);
  const isShown = !isTyping && !errors.quotedPriceCents && typeof cents === "number";
  return (
    <GroupCard
      title={t("newJob.priceToSay")}
      count={jobType && t("newJob.what.takes", { length: lengthText(draftLength(draft, jobType)) })}
    >
      {isShown ? (
        <View style={styles.row}>
          <Text style={styles.amount}>{moneyText(cents)}</Text>
          <TextLink aria-label={t("newJob.changePrice")} onPress={() => setTyping(true)}>
            {t("newJob.change")}
          </TextLink>
        </View>
      ) : (
        <InputRow
          icon="wallet"
          label={t("newJob.price")}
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
      )}
    </GroupCard>
  );
}

const useStyles = themed((colors) => ({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  amount: { ...tokens.text.heading2, color: colors.text.primary },
}));
