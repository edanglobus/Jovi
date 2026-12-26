import { t } from "../../../i18n";
import { JobsLink } from "../../ui";

/** Jobs and the job's number, over the page's title. */
export function JobCrumb({ number }: { number: number }) {
  return (
    <>
      <JobsLink />
      {t("invoices.crumb", { number })}
    </>
  );
}
