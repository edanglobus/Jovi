// New job on one page in the new look (B1034, design/v4/servlex-look/new-job-and-who-goes, 4): the form beside the
// team's day. Its rules are `useNewJob`'s.
import { DrawerFields, FormColumn, TextLink, useMedia } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";
import { JobPart } from "./JobPart";
import { RestPart } from "./RestPart";
import { WhenPart } from "./WhenPart";
import { WhoGetsIt } from "./WhoGetsIt";
import { WhoIsIt } from "./WhoIsIt";

/** The form and three people fit. */
export const BESIDE = "(min-width: 1000px)";

type Props = { form: NewJobForm };

/** Somebody can be picked: the caller may, and doesn't work alone. */
export const hasTeam = ({ who }: NewJobForm) => who.card !== null && !who.card.isAlone;

/** Makes the job with nobody on it, with one press. */
export function LaterLink({ form }: Props) {
  // The list says it itself.
  const isWide = useMedia(BESIDE);
  if (form.jobExists || !isWide || !hasTeam(form)) return null;
  return (
    <TextLink disabled={form.sending || !form.jobTypes.isSuccess} onClick={form.decideLater}>
      {t("newJob.who.none")}
    </TextLink>
  );
}

export function NewJobSheet({ form }: Props) {
  const isWide = useMedia(BESIDE);
  return (
    <FormColumn isBeside={isWide && hasTeam(form)}>
      <DrawerFields>
        <WhoIsIt form={form} />
        <JobPart form={form} />
        <WhenPart form={form} />
        <RestPart form={form} />
        {!isWide && hasTeam(form) ? <WhoGetsIt form={form} /> : null}
      </DrawerFields>
    </FormColumn>
  );
}
