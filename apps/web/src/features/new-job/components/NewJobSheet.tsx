// New job in the new look (B908, design/v4/servlex-look/2-web-uses-its-width.webp): the form beside the team's day.
// Its rules are today's (`useNewJob`); only what is drawn is new.
import { centsOfText } from "@jovi/shared";
import {
  Button,
  DrawerFields,
  FieldBox,
  FieldCard,
  FormColumn,
  Input,
  Textarea,
  TextLink,
  useMedia,
} from "@jovi/ui/web";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { usualPrice } from "../form";
import type { NewJobForm } from "../hooks/use-new-job";
import type { WhenAsked } from "../hooks/use-when-asked";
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

type Asked = "price" | "note";

function Price({ form }: { form: NewJobForm }) {
  const { draft, errors, jobType } = form;
  const range = usualPrice(jobType);
  return (
    <div data-field="quotedPriceCents" style={{ display: "grid", gap: "var(--space-xs)" }}>
      <FieldBox icon="wallet" isDone={typeof centsOfText(draft.price) === "number"}>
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
      </FieldBox>
      <ShareLine form={form} />
    </div>
  );
}

const Note = ({ form }: { form: NewJobForm }) => (
  <div data-field="notes">
    <FieldBox icon="message">
      <Textarea
        name="notes"
        label={t("newJob.beforeYouGoIn")}
        placeholder={t("newJob.note.placeholder")}
        value={form.draft.notes}
        onChange={(event) => form.setField("notes", event.target.value)}
        error={form.errors.notes}
        errorPath="notes"
      />
    </FieldBox>
  </div>
);

/** What a job may also have: small buttons, each opens its field in place. One that is filled in, or has a problem, is open. */
function Extras({ form }: { form: NewJobForm }) {
  const { draft, errors } = form;
  const [asked, setAsked] = useState<readonly Asked[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const isOpen = {
    price: asked.includes("price") || draft.price !== "" || Boolean(errors.quotedPriceCents),
    note: asked.includes("note") || draft.notes !== "" || Boolean(errors.notes),
  };
  const last = asked.at(-1);
  useEffect(() => {
    // The button went away with the press: its field takes the focus.
    if (last)
      box.current
        ?.querySelector<HTMLElement>(`[data-extra="${last}"] :is(input, textarea)`)
        ?.focus();
  }, [last]);
  const add = (one: Asked) =>
    isOpen[one] ? null : (
      <Button
        key={one}
        size="sm"
        variant="soft"
        icon="plus"
        onClick={() => setAsked((now) => [...now, one])}
      >
        {t(`newJob.add.${one}`)}
      </Button>
    );
  const buttons = [add("price"), add("note")].filter((one) => one !== null);
  return (
    <div ref={box} style={{ display: "grid", gap: "var(--space-md)" }}>
      {isOpen.price ? (
        <div data-extra="price">
          <Price form={form} />
        </div>
      ) : null}
      {isOpen.note ? (
        <div data-extra="note">
          <Note form={form} />
        </div>
      ) : null}
      <MorePart form={form} beside={buttons.length > 0 ? buttons : undefined} />
    </div>
  );
}

/** What the picked job type asks, in one card. */
function Questions({ form }: { form: NewJobForm }) {
  const fields = form.jobType?.fields ?? [];
  if (fields.length === 0) return null;
  return (
    <FieldCard>
      <QuestionRows
        fields={fields}
        values={form.draft.customFields}
        errors={form.errors}
        onChange={form.setCustomField}
      />
    </FieldCard>
  );
}

type Props = { form: NewJobForm; when: WhenAsked };

/** What stands beside the form; null: nothing, the window is small or nobody else can go. */
export function useTeamBeside({ form, when }: Props) {
  const isWide = useMedia(BESIDE);
  return isWide && hasTeam(form) ? <TeamToday form={form} when={when} /> : null;
}

export function NewJobSheet({ form, when }: Props) {
  const isWide = useMedia(BESIDE);
  const isBeside = isWide && hasTeam(form);
  const fields = (
    <DrawerFields>
      <WhoIsIt form={form} />
      <JobTypeField form={form} label={t("newJob.what")} hasQuestionsBelow />
      <Questions form={form} />
      <WhenChoices form={form} when={when} />
      {!isWide && hasTeam(form) ? <WhoGetsIt form={form} /> : null}
      <Extras form={form} />
    </DrawerFields>
  );
  return isBeside ? <div>{fields}</div> : <FormColumn>{fields}</FormColumn>;
}
