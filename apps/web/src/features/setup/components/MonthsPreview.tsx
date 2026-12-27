// The picture beside setup step 6 (B857): old jobs, each in its own month. Example numbers.
import { type Cents, DEFAULT_LOCALE, formatMoney } from "@jovi/shared";
import { t } from "../../../i18n";

const EXAMPLE = [
  { back: 1, jobs: 16, cents: 433_000 },
  { back: 2, jobs: 17, cents: 469_000 },
  { back: 3, jobs: 16, cents: 435_000 },
  { back: 4, jobs: 19, cents: 523_000 },
  { back: 5, jobs: 20, cents: 561_000 },
  { back: 6, jobs: 18, cents: 505_000 },
] as const;

const monthName = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function MonthsPreview({ now }: { now: Date }) {
  return (
    <ul className="setup-months">
      {EXAMPLE.map(({ back, jobs, cents }) => (
        <li key={back}>
          <b>{monthName.format(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back))}</b>
          <span>{t("imports.jobs", { count: jobs, shown: String(jobs) })}</span>
          <b>{formatMoney(cents as Cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true })}</b>
        </li>
      ))}
    </ul>
  );
}
