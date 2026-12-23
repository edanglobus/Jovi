// The picture beside Ready (B472): Today on a phone, with what is left of Get started.
import {
  businessClock,
  DEFAULT_LOCALE,
  formatDay,
  type GetStartedStepKey,
  getStartedStepKeys,
} from "@jovi/shared";
import { Icon, PhoneFrame, ProgressBar } from "@jovi/ui/web";
import { t } from "../../../i18n";

const NEXT: GetStartedStepKey = "create_job";

export function TodayPreview({ timeZone, isInvited }: { timeZone: string; isInvited: boolean }) {
  const day = formatDay(businessClock(new Date(), timeZone).day, DEFAULT_LOCALE);
  const done: GetStartedStepKey[] = [
    "job_types_and_split",
    ...(isInvited ? ["invite_tech" as const] : []),
  ];
  const total = getStartedStepKeys.length;
  return (
    <PhoneFrame>
      <p className="setup-phone-title">{t("nav.today")}</p>
      <p className="setup-phone-note">{t("setUpReady.noJobs", { day })}</p>
      <div className="setup-phone-card">
        <div className="setup-started">
          <p>{t("dashboard.getStarted")}</p>
          <p>{t("setUpReady.done", { done: done.length, total })}</p>
          <ProgressBar label={t("dashboard.getStarted")} value={done.length} max={total} />
        </div>
        {getStartedStepKeys.map((key, index) => (
          <div key={key} className="setup-started-step" data-done={done.includes(key) || undefined}>
            <i>{done.includes(key) ? <Icon name="check" size={20} /> : index + 1}</i>
            <span>{t(`dashboard.getStarted.title.${key}`)}</span>
            {key === NEXT ? <b>{t("dashboard.getStarted.start")}</b> : null}
          </div>
        ))}
      </div>
    </PhoneFrame>
  );
}
