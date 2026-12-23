// The tech panel's first two parts (B469): the balance with Settle up, and today's jobs.
import {
  ButtonLink,
  DrawerAmount,
  DrawerNote,
  DrawerOpenRow,
  DrawerPeople,
  DrawerSection,
  TextLink,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { headStatus } from "../../jobs";
import { AppLink } from "../../ui";
import type { BalancePart, TodayPart } from "../hooks/use-tech-facts";
import { balanceText, todayAmount, todayLine, todayTitle } from "../member";

function Failed({ words, onRetry }: { words: string; onRetry: () => void }) {
  return (
    <DrawerNote role="alert" action={<TextLink onClick={onRetry}>{t("ui.error.retry")}</TextLink>}>
      {words}
    </DrawerNote>
  );
}

export function BalanceSection({
  balance,
  name,
  settleHref,
}: {
  balance: BalancePart;
  name: string;
  /** Money's confirm step for this tech; null when it can't be settled from here. */
  settleHref: string | null;
}) {
  if (balance === null) return null;
  return (
    <DrawerSection title={t("team.member.balance")}>
      {balance.state === "loading" ? (
        <DrawerNote role="status">{t("team.member.balanceLoading")}</DrawerNote>
      ) : balance.state === "failed" ? (
        <Failed words={t("team.member.balanceFailed")} onRetry={balance.onRetry} />
      ) : (
        <BalanceWords cents={balance.balanceCents} name={name} settleHref={settleHref} />
      )}
    </DrawerSection>
  );
}

function BalanceWords({
  cents,
  name,
  settleHref,
}: {
  cents: number;
  name: string;
  settleHref: string | null;
}) {
  const { amount, who } = balanceText(cents, name);
  const label = t("team.member.settleUp");
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "var(--space-md)",
      }}
    >
      <div>
        <DrawerAmount>{amount}</DrawerAmount> <DrawerNote>{who}</DrawerNote>
      </div>
      {settleHref !== null && cents !== 0 ? (
        <ButtonLink
          href={settleHref}
          size="sm"
          variant="secondary"
          render={<AppLink href={settleHref}>{label}</AppLink>}
        >
          {label}
        </ButtonLink>
      ) : null}
    </div>
  );
}

export function TodaySection({
  today,
  onOpenJob,
}: {
  today: TodayPart;
  onOpenJob: (jobId: string) => void;
}) {
  if (today === null || today.state === "loading") return null;
  if (today.state === "failed") {
    return (
      <DrawerSection title={t("team.member.today")}>
        <Failed words={t("team.member.todayFailed")} onRetry={today.onRetry} />
      </DrawerSection>
    );
  }
  if (today.jobs.length === 0) return null;
  return (
    <DrawerSection
      title={t("team.member.today")}
      aside={
        today.count > today.jobs.length
          ? t("team.member.todaySome", { shown: today.jobs.length, count: today.count })
          : t("team.member.todayJobs", { count: today.count })
      }
    >
      <DrawerPeople>
        {today.jobs.map((job) => (
          <DrawerOpenRow
            key={job.id}
            title={todayTitle(job)}
            line={todayLine(job, today.timeZone)}
            amount={todayAmount(job)}
            badge={headStatus(job)}
            onOpen={() => onOpenJob(job.id)}
          />
        ))}
      </DrawerPeople>
    </DrawerSection>
  );
}
