import { t } from "../../../i18n";
import { AppLink } from "../../ui";

/** "Jobs / #1042", over the page's title. */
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
