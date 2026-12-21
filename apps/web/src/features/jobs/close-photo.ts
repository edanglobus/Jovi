// The job drawer's close photo (B314, designs 269:13625 card, 269:13899 full size, phone 268:9584
// did not load): the card's state and words, and the overlay's. The API signs the link.
// Spec: agent-os/specs/2026-12-21-0631-close-photo-view
import { type ClosePhoto, DEFAULT_LOCALE, type JobListItem, type JobStatus } from "@jovi/shared";
import { t } from "../../i18n";
import { jobTitle, shortDateTime } from "./jobs";

/** Only a done job has a close photo, so open and canceled jobs ask nothing. */
export const asksClosePhoto = (status: JobStatus | undefined) => status === "done";

export type ClosePhotoCardView =
  | { kind: "none" }
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "photo"; takenLine: string; url: string };

const timeOf = (at: string, timeZone: string) =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone, hour: "numeric", minute: "2-digit" })
    .format(new Date(at))
    .replace(/\s/g, " ");

/** imageFailedFor: the url whose image failed to load; a new link clears it. */
export function closePhotoCard(
  read: { isPending: boolean; isError: boolean; data: ClosePhoto | null | undefined },
  imageFailedFor: string | null,
  timeZone: string,
): ClosePhotoCardView {
  if (read.isError) return { kind: "failed" };
  if (read.data === null) return { kind: "none" };
  if (read.isPending || read.data === undefined) return { kind: "loading" };
  const photo = read.data;
  if (imageFailedFor === photo.url) return { kind: "failed" };
  const time = timeOf(photo.takenAt, timeZone);
  return {
    kind: "photo",
    takenLine: photo.takenBy
      ? t("jobs.closePhoto.takenBy", { name: photo.takenBy, time })
      : t("jobs.closePhoto.taken", { time }),
    url: photo.url,
  };
}

/** The full size overlay: the job title ("AC service call · #" and its number) and the caption. */
export function photoOverlay(
  job: Pick<JobListItem, "number" | "jobType">,
  photo: ClosePhoto,
  timeZone: string,
) {
  const when = shortDateTime(photo.takenAt, timeZone).replace(/\s/g, " ");
  return {
    title: jobTitle(job),
    caption: photo.takenBy
      ? t("jobs.closePhoto.caption", { name: photo.takenBy, when })
      : t("jobs.closePhoto.captionNoName", { when }),
    url: photo.url,
  };
}
