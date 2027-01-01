// New job in the new look (B908, design/v4/servlex-look/2-web-uses-its-width.webp): the form beside the team's day.
// Its rules are today's (`useNewJob`); only what is drawn is new.
import {
  DrawerFields,
  FieldCard,
  FormSides,
  Input,
  Textarea,
  TextLink,
  useMedia,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useNow } from "../../ui";
import { usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import { useWhenAsked } from "../hooks/use-when-asked";
import { withWho } from "../who";
import { QuestionRows } from "./CustomFields";
import { JobTypeField } from "./JobTypeField";
import { MorePart } from "./MorePart";
import { ShareLine } from "./PriceAndNote";
import { TeamToday } from "./TeamToday";
import { WhenChoices } from "./WhenChoices";
import { WhoGetsIt } from "./WhoGetsIt";
import { WhoIsIt } from "./WhoIsIt";

/** The form and three people fit. */
const BESIDE = "(min-width: 1000px)";

/** Somebody can be picked: the caller may, and doesn't work alone. */
const hasTeam = ({ who }: NewJobForm) => who.card !== null && !who.card.isAlone;

export function LaterLink({ form }: { form: NewJobForm }) {
  const { who } = form;
  // The list says it itself.
  const isWide = useMedia(BESIDE);
  if (form.jobExists || !isWide || !hasTeam(form)) return null;
  const isLater = who.who === "none";
  return (
    <TextLink onClick={() => form.setWho(withWho(isLater ? "free" : "none"))}>
      {t(isLater ? "newJob.day.notLater" : "newJob.day.later")}
    </TextLink>
  );
}

/** What is not always said, in one card. */
function Details({ form }: { form: NewJobForm }) {
  const { draft, errors, jobType } = form;
  const range = usualPrice(jobType);
  return (
    <div style={{ display: "grid", gap: "var(--space-sm)" }}>
      <FieldCard>
        <div data-field="quotedPriceCents">
          <Input
            name="price"
            inputMode="decimal"
            autoComplete="off"
            label={t("newJob.priceToSay")}
            placeholder={t("newJob.price.placeholder")}
            {...(range && { hint: t("newJob.price.usual", { range }) })}
            value={draft.price}
            onChange={(event) => form.setField("price", event.target.value)}
            error={errors.quotedPriceCents}
            errorPath="quotedPriceCents"
          />
        </div>
        <QuestionRows
          fields={jobType?.fields ?? []}
          values={draft.customFields}
          errors={errors}
          onChange={form.setCustomField}
        />
        <div data-field="notes">
          <Textarea
            name="notes"
            label={t("newJob.beforeYouGoIn")}
            placeholder={t("newJob.note.placeholder")}
            value={draft.notes}
            onChange={(event) => form.setField("notes", event.target.value)}
            error={errors.notes}
            errorPath="notes"
          />
        </div>
      </FieldCard>
      <ShareLine form={form} />
    </div>
  );
}

export function NewJobSheet({ form }: { form: NewJobForm }) {
  const isWide = useMedia(BESIDE);
  const when = useWhenAsked(form, useNow());
  const isBeside = isWide && hasTeam(form);
  return (
    <FormSides side={isBeside ? <TeamToday form={form} when={when} /> : null}>
      <DrawerFields>
        <WhoIsIt form={form} />
        <JobTypeField form={form} label={t("newJob.what")} hasQuestionsBelow />
        <WhenChoices form={form} when={when} />
        {!isWide && hasTeam(form) ? <WhoGetsIt form={form} /> : null}
        <Details form={form} />
        <MorePart form={form} />
      </DrawerFields>
    </FormSides>
  );
}
