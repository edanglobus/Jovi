// The head card of the job page (B378): the steps, the job type, who and when, and the links out of
// the app. The words come from ../job-page.ts.
import { callUrl, type JobStatus, type JobWork, smsUrl } from "@jovi/shared";
import { HeadCard } from "@jovi/ui";
import { Platform } from "react-native";
import { t } from "../../../i18n";
import { headLine, jobSteps } from "../job-page";
import { phoneZone } from "../when";
import { directionsUrl } from "../work";

interface Props {
  work: JobWork;
  /** Where the tech is: a saved move's status wins over the job's own. */
  status: JobStatus;
  /** Opens a link in the phone's own app. */
  onOpen: (url: string) => void;
}

export function JobHead({ work, status, onOpen }: Props) {
  const { job, jobType, customer } = work;
  const os = Platform.OS === "ios" ? "ios" : "android";
  return (
    <HeadCard
      steps={jobSteps(status) ?? undefined}
      title={jobType.name}
      line={headLine(work, phoneZone, new Date())}
      actions={[
        {
          label: t("techJob.directions"),
          icon: "directions",
          onPress: () => onOpen(directionsUrl(job.address, os)),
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
