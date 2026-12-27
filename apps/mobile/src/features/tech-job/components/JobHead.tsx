// The head card of the job page (B378): the steps, the job type, who, when and where, and the links out of
// the app. The words come from ../job-page.ts.
import { callUrl, type JobStatus, type JobWork, smsUrl } from "@jovi/shared";
import { HeadCard } from "@jovi/ui";
import { t } from "../../../i18n";
import { headLine, jobSteps, placeOf } from "../job-page";
import { phoneZone } from "../when";

interface Props {
  work: JobWork;
  /** Where the tech is: a saved move's status wins over the job's own. */
  status: JobStatus;
  /** Opens a link in the phone's own app. */
  onOpen: (url: string) => void;
  /** Asks which map app. */
  onDirections: () => void;
}

export function JobHead({ work, status, onOpen, onDirections }: Props) {
  const { jobType, customer } = work;
  return (
    <HeadCard
      steps={jobSteps(status) ?? undefined}
      title={jobType.name}
      line={headLine(work, phoneZone(), new Date())}
      place={placeOf(work.job.address)}
      actions={[
        {
          label: t("techJob.directions"),
          icon: "directions",
          onPress: onDirections,
        },
        {
          label: t("techJob.call"),
          icon: "phone",
          onPress: () => onOpen(callUrl(customer.phone)),
        },
        {
          label: t("techJob.text"),
          icon: "message",
          // Nothing typed: the tech writes it, from their own phone.
          onPress: () => onOpen(smsUrl(customer.phone, "")),
        },
      ]}
    />
  );
}
