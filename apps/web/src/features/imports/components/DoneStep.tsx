// After the import: where the jobs are, and the rows that didn't go in.
import type { ImportPicture, JobImport } from "@jovi/shared";
import { ButtonLink, Card, Icon } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink, Banner } from "../../ui";
import { downloadLeftOut } from "../left-out-file";
import { jobsText, many, monthsText } from "../words";

export function DoneStep({
  saved,
  picture,
  doneHref,
}: {
  saved: JobImport;
  picture: ImportPicture | null;
  doneHref: string;
}) {
  const months = monthsText(saved.firstDay, saved.lastDay);
  const year = saved.lastDay.slice(0, 4);
  return (
    <>
      <Card className="import-done">
        <span aria-hidden="true">
          <Icon name="check" size={24} />
        </span>
        <div>
          <h2 role="status">{t("imports.done.title", many(saved.jobs))}</h2>
          <p>
            {t("imports.done.line", { months })}{" "}
            {saved.newCustomers > 0 ? t("imports.done.customers", many(saved.newCustomers)) : null}
          </p>
          <div className="import-actions">
            <ButtonLink
              href={`/insights/history?year=${year}`}
              render={<AppLink href={`/insights/history?year=${year}`}>{null}</AppLink>}
            >
              {t("imports.done.history")}
            </ButtonLink>
            <ButtonLink
              variant="secondary"
              href={doneHref}
              render={<AppLink href={doneHref}>{null}</AppLink>}
            >
              {t("imports.done.close")}
            </ButtonLink>
          </div>
        </div>
      </Card>
      {picture && picture.leftOut.length > 0 ? (
        <Banner
          type="warning"
          title={t("imports.done.out", many(picture.leftOut.length))}
          body={t("imports.done.outLine", { jobs: jobsText(saved.jobs) })}
          action={{
            label: t("imports.download"),
            onPress: () => downloadLeftOut(document, picture),
          }}
        />
      ) : null}
    </>
  );
}
