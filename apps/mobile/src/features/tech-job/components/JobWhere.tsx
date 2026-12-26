// Where to go and who to call on the job page (B378), each copied by a press (B772).
import { type JobWork, jobCopyText } from "@jovi/shared";
import { CopyCard } from "../../copy-details";
import { phoneZone } from "../when";

export function JobWhere({ work }: { work: JobWork }) {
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
  return <CopyCard phone={phone} address={address} all={all} />;
}
