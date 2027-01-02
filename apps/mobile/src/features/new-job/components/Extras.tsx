// What a job may also have (B1000, design/v4/servlex-look, picture 69): Price, Note and More as small buttons, each
// one opens its field in place. A field with something in it, or with a problem, is always open.
import { centsOfText, saidLength } from "@jovi/shared";
import { Button, FieldBox, space } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { lengthText } from "../../job-time";
import { draftLength, hasMore, type NewJobDraft, usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { MorePart } from "./MorePart";

type Fields = Pick<NewJobForm, "errors" | "jobType" | "more" | "update" | "savedRate">;
type Part = { form: Fields; draft: NewJobDraft; isAsked: boolean };

export function Extras({ form, draft }: { form: Fields; draft: NewJobDraft }) {
  const [asked, setAsked] = useState<readonly ("price" | "note")[]>([]);
  const { errors, more } = form;
  const isPrice = asked.includes("price") || draft.price !== "" || Boolean(errors.quotedPriceCents);
  const isNote = asked.includes("note") || draft.notes !== "" || Boolean(errors.notes);
  const isMore = more.isOpen || hasMore(draft);
  const ask = (one: "price" | "note") => setAsked((now) => [...now, one]);
  return (
    <>
      {isPrice ? <Price form={form} draft={draft} isAsked={asked.includes("price")} /> : null}
      {isNote ? <Note form={form} draft={draft} isAsked={asked.includes("note")} /> : null}
      {isPrice && isNote && isMore ? null : (
        <View style={styles.row}>
          {isPrice ? null : <Add label={t("newJob.add.price")} onPress={() => ask("price")} />}
          {isNote ? null : <Add label={t("newJob.add.note")} onPress={() => ask("note")} />}
          {isMore ? null : <Add label={t("newJob.add.more")} onPress={() => more.setOpen(true)} />}
        </View>
      )}
      {isMore ? <MorePart form={form} draft={draft} savedRate={form.savedRate} /> : null}
    </>
  );
}

const Add = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Button variant="soft" size="sm" icon="plus" onPress={onPress}>
    {label}
  </Button>
);

function Price({ form, draft, isAsked }: Part) {
  const { errors, jobType } = form;
  const said = jobType && saidLength(draftLength(draft, jobType), jobType.durationMinutes);
  return (
    <FieldBox
      icon="wallet"
      label={t("newJob.priceToSay")}
      labelNote={
        // Only a length the owner set: nobody has to say one (B1024).
        said ? t("newJob.priceToSay.about", { length: lengthText(said) }) : undefined
      }
      placeholder={usualPrice(jobType) || t("newJob.price.placeholder")}
      value={draft.price}
      onChangeText={(value) => form.update("price", value)}
      error={errors.quotedPriceCents}
      isDone={typeof centsOfText(draft.price) === "number"}
      autoFocus={isAsked}
      keyboardType="decimal-pad"
      ltr
    />
  );
}

function Note({ form, draft, isAsked }: Part) {
  return (
    <FieldBox
      icon="message"
      label={t("newJob.beforeYouGoIn")}
      placeholder={t("newJob.note.placeholder")}
      value={draft.notes}
      onChangeText={(value) => form.update("notes", value)}
      error={form.errors.notes}
      isDone={draft.notes !== ""}
      autoFocus={isAsked}
      multiline
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
