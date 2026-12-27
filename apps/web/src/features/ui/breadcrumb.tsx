// The links over an inner page's title. They stand on a background's own color (B673), where the link
// blue is too weak to read (4.1 to 1), so they take the text colors and a line under them.
import { Fragment } from "react";
import { t } from "../../i18n";
import { jobHref } from "./jobs-drill";
import { AppLink } from "./link";

export type Crumb = { label: string; href: string };

/** Where an inner page belongs: the pages above it, then its own name, e.g. "Money / History". */
export function Breadcrumb({ above, here }: { above: Crumb[]; here: string }) {
  return (
    <nav aria-label={t("ui.breadcrumb")}>
      {above.map((one) => (
        <Fragment key={one.href}>
          <AppLink
            href={one.href}
            style={{ color: "var(--color-text-primary)", textDecoration: "underline" }}
          >
            {one.label}
          </AppLink>
          <span aria-hidden="true">{" / "}</span>
        </Fragment>
      ))}
      <span aria-current="page">{here}</span>
    </nav>
  );
}

/** A page of one job: Jobs, its number, then the page. The number opens the job. */
export function JobBreadcrumb({
  job,
  here,
}: {
  job: { id: string; number: number };
  here: string;
}) {
  return (
    <Breadcrumb
      above={[
        { label: t("nav.jobs"), href: "/jobs" },
        { label: t("ui.jobCrumb", { number: job.number }), href: jobHref(job.id) },
      ]}
      here={here}
    />
  );
}
