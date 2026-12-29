// After the import: where the jobs are, and the rows that didn't go in.
import type { ImportPicture, JobImport } from "@jovi/shared";
import { ButtonLink, Card, EmptyState, Icon } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { objects } from "../../brand";
import { useIsNewLook } from "../../new-look";
import { AppLink, Banner } from "../../ui";
import { downloadLeftOut } from "../left-out-file";
import { jobsText, many, monthsText } from "../words";

type DoneProps = { title: string; line: string; children: ReactNode };

function DoneCard({ title, line, children }: DoneProps) {
  return (
    <Card className="import-done">
      <span aria-hidden="true">
        <Icon name="check" size={24} />
      </span>
      <div>
        <h2 role="status">{title}</h2>
        <p>{line}</p>
        <div className="import-actions">{children}</div>
      </div>
    </Card>
  );
}

/** The new look: a cup of coffee, the work is done (design/v4/servlex-look 17). */
function DonePicture({ title, line, children }: DoneProps) {
  return (
    <div role="status" className="import-picture">
      <EmptyState title={title} body={line} object={objects.done}>
        {children}
      </EmptyState>
    </div>
  );
}

export function DoneStep({
  saved,
  picture,
  doneHref,
}: {
  saved: JobImport;
  picture: ImportPicture | null;
  doneHref: string;
}) {
  const Done = useIsNewLook() ? DonePicture : DoneCard;
  const months = monthsText(saved.firstDay, saved.lastDay);
  const year = saved.lastDay.slice(0, 4);
  return (
    <>
      <Done
        title={t("imports.done.title", many(saved.jobs))}
        line={[
          t("imports.done.line", { months }),
          ...(saved.newCustomers > 0
            ? [t("imports.done.customers", many(saved.newCustomers))]
            : []),
        ].join(" ")}
      >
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
      </Done>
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
