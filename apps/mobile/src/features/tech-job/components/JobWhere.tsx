// Where to go and who to call on the job page (B378), each copied by a press (B788), with the links out of
// the app under them.
import { callUrl, type JobWork, jobCopyText, smsUrl } from "@jovi/shared";
import { t } from "../../../i18n";
import { CopyCard } from "../../copy-details";
import { phoneZone } from "../when";

interface Props {
  work: JobWork;
  /** Opens a link in the phone's own app. */
  onOpen: (url: string) => void;
  /** Asks which map app. */
  onDirections: () => void;
}

export function JobWhere({ work, onOpen, onDirections }: Props) {
  const { job, jobType, customer } = work;
  const { number, scheduledAt, address } = job;
  const { name, phone } = customer;
  const { timeZone } = phoneZone();
  const all = jobCopyText({
    jobType: jobType.name,
    number,
    scheduledAt,
    timeZone,
    name,
    phone,
    address,
  });
  return (
    <CopyCard
      phone={phone}
      address={address}
      all={all}
      actions={[
        { label: t("techJob.directions"), icon: "directions", onPress: onDirections },
        { label: t("techJob.call"), icon: "phone", onPress: () => onOpen(callUrl(phone)) },
        // Nothing typed: the tech writes it, from their own phone.
        { label: t("techJob.text"), icon: "message", onPress: () => onOpen(smsUrl(phone, "")) },
      ]}
    />
  );
}
