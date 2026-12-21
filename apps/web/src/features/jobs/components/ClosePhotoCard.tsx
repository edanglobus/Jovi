// Close photo card under Money (B314, design 269:13625); did not load as the phone's 268:9584.
import { t } from "../../../i18n";
import { Button, muted, text } from "../../ui";
import type { ClosePhotoView } from "../hooks/use-close-photo";
import { card, cardTitle, line } from "./cards";

const PHOTO_HEIGHT = 220;

const box = {
  blockSize: PHOTO_HEIGHT,
  borderRadius: "var(--radius-md)",
  background: "var(--color-separator)",
} as const;

export function ClosePhotoCard({ closePhoto }: { closePhoto: ClosePhotoView | undefined }) {
  const view = closePhoto?.card;
  if (!closePhoto || !view || view.kind === "none") return null;
  return (
    <section data-card="close-photo" style={card}>
      <h3 style={cardTitle}>{t("jobs.closePhoto.title")}</h3>
      {view.kind === "loading" ? <div style={box} /> : null}
      {view.kind === "failed" ? (
        <div
          style={{
            ...box,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "var(--space-sm)",
          }}
        >
          <p style={{ ...line, ...muted, ...text("body") }}>{t("jobs.closePhoto.failed")}</p>
          <Button variant="ghost" onPress={closePhoto.onRetry}>
            {t("jobs.closePhoto.retry")}
          </Button>
        </div>
      ) : null}
      {view.kind === "photo" ? (
        <>
          <p style={{ ...line, ...muted, ...text("body") }}>{view.takenLine}</p>
          <button
            type="button"
            onClick={(event) => {
              // The overlay gives focus back to what had it: the photo (not every browser
              // focuses a clicked button).
              event.currentTarget.focus();
              closePhoto.onOpen();
            }}
            style={{ padding: 0, border: "none", background: "none", cursor: "zoom-in" }}
          >
            <img
              src={view.url}
              alt={t("jobs.closePhoto.title")}
              onError={() => closePhoto.onImageFailed(view.url)}
              style={{
                display: "block",
                inlineSize: "100%",
                blockSize: PHOTO_HEIGHT,
                objectFit: "cover",
                borderRadius: "var(--radius-md)",
              }}
            />
          </button>
          <p style={{ ...line, ...muted, ...text("caption") }}>{t("jobs.closePhoto.hint")}</p>
        </>
      ) : null}
    </section>
  );
}
