// Full size close photo over the panel (B314, B549): the job's title, the photo, its caption and Close.
// Its size: ../jobs.css. No zoom on web.
import type { JobListItem } from "@jovi/shared";
import { Button, Dialog } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { muted, text, useOpenerFocus } from "../../ui";
import { photoOverlay } from "../close-photo";
import type { ClosePhotoView } from "../hooks/use-close-photo";
import "../jobs.css";

export function PhotoOverlay({
  job,
  closePhoto,
  timeZone,
}: {
  job: JobListItem;
  closePhoto: ClosePhotoView | undefined;
  timeZone: string;
}) {
  if (!closePhoto?.overlayOpen || !closePhoto.photo) return null;
  return (
    <OpenOverlay
      view={photoOverlay(job, closePhoto.photo, timeZone)}
      onClose={closePhoto.onCloseOverlay}
    />
  );
}

function OpenOverlay({
  view,
  onClose,
}: {
  view: ReturnType<typeof photoOverlay>;
  onClose: () => void;
}) {
  const returnTo = useOpenerFocus();
  return (
    <Dialog
      open
      returnTo={returnTo}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={view.title}
      className="photo-dialog"
      footer={
        <Button size="sm" variant="secondary" onClick={onClose}>
          {t("jobs.closePhoto.close")}
        </Button>
      }
    >
      <img src={view.url} alt={t("jobs.closePhoto.title")} className="photo-full" />
      <p style={{ ...text("caption"), ...muted, margin: 0 }}>{view.caption}</p>
    </Dialog>
  );
}
