// Photo of the finished work under Money (B314, look: design/v4/side-panel/web-job-done.png).
import { Button, DrawerPhoto, DrawerSection } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { ClosePhotoView } from "../hooks/use-close-photo";

export function ClosePhotoCard({ closePhoto }: { closePhoto: ClosePhotoView | undefined }) {
  const view = closePhoto?.card;
  if (!closePhoto || !view || view.kind === "none") return null;
  return (
    <DrawerSection title={t("jobs.closePhoto.title")} data-card="close-photo">
      {view.kind === "loading" ? <DrawerPhoto /> : null}
      {view.kind === "failed" ? (
        <DrawerPhoto
          line={t("jobs.closePhoto.failed")}
          action={
            <Button variant="secondary" size="sm" onClick={closePhoto.onRetry}>
              {t("jobs.closePhoto.retry")}
            </Button>
          }
        />
      ) : null}
      {view.kind === "photo" ? (
        <DrawerPhoto
          title={view.takenLine}
          line={t("jobs.closePhoto.hint")}
          photo={{
            src: view.url,
            alt: t("jobs.closePhoto.title"),
            onOpen: closePhoto.onOpen,
            onError: () => closePhoto.onImageFailed(view.url),
          }}
        />
      ) : null}
    </DrawerSection>
  );
}
