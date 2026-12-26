// The customer got no message that somebody is on the way (B686): the panel says it, with Text and Call.
import type { JobDetail } from "@jovi/shared";
import { ButtonLink, DrawerNote, DrawerSection } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { notTold } from "../not-told";

export function NotToldPart({
  job,
  userId,
  businessName,
}: {
  job: JobDetail;
  userId: string | null;
  /** Null until read: the text leaves it out. */
  businessName: string | null;
}) {
  const told = notTold(job, userId, businessName);
  if (told === null) return null;
  const { title, line, text, call } = told;
  const look = { size: "sm", variant: "secondary" } as const;
  return (
    <DrawerSection title={title}>
      <DrawerNote>{line}</DrawerNote>
      {text && call ? (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "var(--space-sm)",
            marginBlockStart: "var(--space-md)",
          }}
        >
          <ButtonLink {...look} href={text.href} icon="message" aria-label={text.name}>
            {t("jobs.panel.text")}
          </ButtonLink>
          <ButtonLink {...look} href={call.href} icon="phone" aria-label={call.name}>
            {t("jobs.panel.call")}
          </ButtonLink>
        </div>
      ) : null}
    </DrawerSection>
  );
}
