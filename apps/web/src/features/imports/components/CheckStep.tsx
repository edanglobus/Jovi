// Step 4: everything that comes in, before a thing is saved.
import type { ImportCheck, ImportPicture } from "@jovi/shared";
import { Button, Card, GroupCard } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { Banner } from "../../ui";
import type { ImportView } from "../hooks/use-import";
import {
  count,
  dayText,
  jobsText,
  many,
  money,
  monthsText,
  reasonsText,
  rowText,
  shortMonth,
} from "../words";
import { StepFoot } from "./StepFrame";

function Totals({ check }: { check: ImportCheck }) {
  const { jobs, keptCents, keptUnknownJobs } = check;
  const known = jobs - keptUnknownJobs;
  const stats = [
    {
      name: t("imports.total.jobs"),
      value: count(jobs),
      line: monthsText(check.firstDay, check.lastDay),
    },
    {
      name: t("imports.total.charged"),
      value: money(check.chargedCents),
      line: t("imports.total.average", { amount: money(Math.round(check.chargedCents / jobs)) }),
    },
    {
      name: t("imports.total.kept"),
      value: keptCents === null ? t("imports.notKnown") : money(keptCents),
      line:
        keptCents === null
          ? t("imports.total.keptNone")
          : keptUnknownJobs > 0
            ? t("imports.total.keptSome", { known: count(known), jobs: count(jobs) })
            : t("imports.total.keptAll"),
    },
    {
      name: t("imports.total.customers"),
      value: count(check.customers),
      line: t("imports.total.known", { count: check.knownCustomers }),
    },
  ];
  return (
    <dl className="import-totals">
      {stats.map(({ name, value, line }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
          <dd>{line}</dd>
        </div>
      ))}
    </dl>
  );
}

/** "330 rows in your file: 312 jobs, 18 stay out." Every row is counted. */
function LeftOutBanner({ view, picture }: { view: ImportView; picture: ImportPicture }) {
  const { leftOut, rows, check } = picture;
  if (leftOut.length === 0) return null;
  const toFix = leftOut.filter((row) => row.needsFix);
  const rest = leftOut.length - toFix.length;
  return (
    <Banner
      type={toFix.length > 0 ? "warning" : "info"}
      title={t("imports.out.title", {
        rows: count(rows),
        jobs: jobsText(check?.jobs ?? 0),
        out: count(leftOut.length),
      })}
      body={[
        toFix.length > 0
          ? t("imports.out.fix", { count: toFix.length, reasons: reasonsText(toFix) })
          : null,
        rest > 0
          ? t("imports.out.rest", { reasons: reasonsText(leftOut.filter((row) => !row.needsFix)) })
          : null,
      ]
        .filter((part) => part !== null)
        .join(" ")}
      action={{ label: t("imports.seeRows"), onPress: () => view.goTo("rows") }}
    />
  );
}

const TWICE_SHOWN = 5;
function MaybeTwice({ check }: { check: ImportCheck }) {
  const { maybeTwice } = check;
  if (maybeTwice.length === 0) return null;
  const more = maybeTwice.length - TWICE_SHOWN;
  return (
    <GroupCard
      title={t("imports.twice.title", { count: maybeTwice.length })}
      line={t("imports.twice.line")}
      {...(more > 0 && { note: t("imports.more", { count: more }) })}
    >
      {maybeTwice.slice(0, TWICE_SHOWN).map((one) => (
        <li key={one.row} className="import-line">
          <span>
            <b>{one.customer}</b>
            <small>
              {rowText({ sheet: "", row: one.row }, 1)}, {dayText(one.day)}
            </small>
          </span>
          <span>
            {t("imports.twice.prices", {
              file: money(one.amountCents),
              saved: money(one.savedAmountCents),
            })}
          </span>
        </li>
      ))}
    </GroupCard>
  );
}

function Months({ check }: { check: ImportCheck }) {
  const years = [...new Set(check.months.map((one) => one.month.slice(0, 4)))];
  const most = Math.max(...check.months.map((one) => one.jobs));
  return (
    <Card className="import-card">
      <h2>{t("imports.byMonth")}</h2>
      <div className="import-years">
        {years.map((year) => {
          const months = check.months.filter((one) => one.month.startsWith(year));
          const sum = (of: (one: (typeof months)[number]) => number) =>
            months.reduce((total, one) => total + of(one), 0);
          return (
            <section key={year} aria-label={year}>
              <p className="import-year">
                <b>{year}</b>
                <span>
                  {jobsText(sum((one) => one.jobs))}, {money(sum((one) => one.chargedCents))}
                </span>
              </p>
              <ul className="import-bars">
                {months.map((one) => (
                  <li key={one.month}>
                    <span>{one.jobs}</span>
                    <i
                      aria-hidden="true"
                      style={{ blockSize: `${(one.jobs / most) * 72 + 4}px` }}
                    />
                    <span>{shortMonth(one.month)}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Card>
  );
}

function FirstJobs({ check }: { check: ImportCheck }) {
  return (
    <GroupCard
      title={t("imports.look.title")}
      line={t("imports.look.line", { shown: check.firstJobs.length, jobs: count(check.jobs) })}
    >
      {check.firstJobs.map((job, index) => (
        <li
          // biome-ignore lint/suspicious/noArrayIndexKey: the first rows of the file never move.
          key={index}
          className="import-line import-job"
        >
          <span>
            <b>{job.customer ?? t("imports.look.noName")}</b>
            <small>{[job.jobType, job.address].filter(Boolean).join(", ")}</small>
          </span>
          <span>{dayText(job.day)}</span>
          <span>{job.tech ?? t("imports.look.noTech")}</span>
          <b>{money(job.amountCents)}</b>
        </li>
      ))}
    </GroupCard>
  );
}

export function CheckStep({
  view,
  picture,
  check,
}: {
  view: ImportView;
  picture: ImportPicture;
  check: ImportCheck;
}) {
  return (
    <>
      {view.problem ? (
        <Banner
          type="error"
          title={
            view.problem === "import_changed" ? t("imports.changed") : t("imports.failed.title")
          }
          body={
            view.problem === "import_changed" ? t("imports.changedBody") : t("imports.failed.body")
          }
        />
      ) : null}
      <Totals check={check} />
      <LeftOutBanner view={view} picture={picture} />
      <MaybeTwice check={check} />
      <Months check={check} />
      <FirstJobs check={check} />
      <StepFoot line={t("imports.nothingYet")} onBack={() => view.goTo(view.beforeCheck())}>
        <Button
          loading={view.busy}
          loadingLabel={t("imports.saving")}
          onClick={() => void view.save()}
        >
          {t("imports.import", many(check.jobs))}
        </Button>
      </StepFoot>
    </>
  );
}
