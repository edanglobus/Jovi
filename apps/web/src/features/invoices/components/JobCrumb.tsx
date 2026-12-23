import { t } from "../../../i18n";
import { AppLink } from "../../ui";

/** Jobs and the job's number, over the page's title. */
export function JobCrumb({ number }: { number: number }) {
  return (
    <>
      <AppLink href="/jobs" style={{ color: "var(--color-text-link)", textDecoration: "none" }}>
        {t("nav.jobs")}
      </AppLink>
      {t("invoices.crumb", { number })}
    </>
  );
}
