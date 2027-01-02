// "Nice work" on a done job (B867, human-touches 3-nice-work): one press or own words to its tech, then what
// was said and whether they read it. Spec: agent-os/specs/2026-12-27-1520-nice-work
import {
  DEFAULT_LOCALE,
  firstNameOf,
  formatDate,
  type JobDetail,
  type JobThanks,
  MAX_THANKS,
} from "@jovi/shared";
import { Button, DrawerFacts, DrawerNote, DrawerSection, Textarea } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../new-look";
import { useGiveThanks } from "../hooks/use-give-thanks";

type Give = ReturnType<typeof useGiveThanks>;

/** Nothing without a business (the panel of a customer's page) or when there is nothing to say. */
export function ThanksPart({
  businessId,
  job,
  timeZone,
}: {
  businessId: string | undefined;
  job: JobDetail;
  timeZone: string;
}) {
  const { id: jobId, techName, thanks } = job;
  if (!businessId || !thanks) return null;
  return <Part {...{ businessId, jobId, techName, thanks, timeZone }} />;
}

function Part({
  businessId,
  jobId,
  techName,
  thanks,
  timeZone,
}: {
  businessId: string;
  jobId: string;
  techName: string | null;
  thanks: JobThanks;
  timeZone: string;
}) {
  const give = useGiveThanks(businessId, jobId);
  const name = firstNameOf(techName) || t("jobs.thanks.noName");
  const sent =
    thanks.sent ?? (give.sent && { ...give.sent, seenAt: null, isMine: true, byName: null });
  if (sent) {
    return (
      <DrawerSection title={sentTitle(sent, name)}>
        <DrawerFacts
          items={[
            {
              label: formatDate(sent.at, { locale: DEFAULT_LOCALE, timeZone }),
              value: t("jobs.thanks.quote", { text: sent.text ?? t("jobs.thanks.plain") }),
              wide: true,
            },
          ]}
        />
        <DrawerNote>
          {t(sent.seenAt ? "jobs.thanks.read" : "jobs.thanks.notRead", { name })}
        </DrawerNote>
      </DrawerSection>
    );
  }
  const count = thanks.jobsDone;
  return (
    <DrawerSection
      title={count ? t("jobs.thanks.milestone", { name, count }) : t("jobs.thanks.title", { name })}
    >
      <div className="grid gap-3">
        <DrawerNote>{t("jobs.thanks.line", { name })}</DrawerNote>
        {give.isWriting ? <Words give={give} name={name} /> : <Choices give={give} name={name} />}
        {give.hasFailed ? <DrawerNote role="alert">{t("jobs.thanks.failed")}</DrawerNote> : null}
      </div>
    </DrawerSection>
  );
}

function Choices({ give, name }: { give: Give; name: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        // Mark paid can stand beside it: one solid button a page (B1020).
        variant={useIsNewLook() ? "soft" : "primary"}
        disabled={give.isSending}
        onClick={give.onNiceWork}
      >
        {t("jobs.thanks.plain")}
      </Button>
      <Button size="sm" variant="secondary" disabled={give.isSending} onClick={give.onWrite}>
        {t("jobs.thanks.write", { name })}
      </Button>
    </div>
  );
}

function Words({ give, name }: { give: Give; name: string }) {
  return (
    <>
      <Textarea
        label={t("jobs.thanks.field", { name })}
        placeholder={t("jobs.thanks.placeholder")}
        rows={2}
        maxLength={MAX_THANKS}
        value={give.words}
        onChange={(event) => give.onWords(event.target.value)}
        disabled={give.isSending}
      />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={!give.canSend} onClick={give.onSend}>
          {t("jobs.thanks.send")}
        </Button>
        <Button size="sm" variant="secondary" disabled={give.isSending} onClick={give.onBack}>
          {t("jobs.thanks.back")}
        </Button>
      </div>
    </>
  );
}

function sentTitle(sent: { isMine: boolean; byName: string | null }, name: string): string {
  if (sent.isMine) return t("jobs.thanks.youTold", { name });
  return sent.byName
    ? t("jobs.thanks.someoneTold", { by: firstNameOf(sent.byName), name })
    : t("jobs.thanks.told", { name });
}
