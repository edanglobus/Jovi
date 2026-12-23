// Full size close photo over the page (B314, design 269:13899): title, Close, the photo and the
// caption. Esc or Close goes back to the drawer; focus returns to the photo. No zoom on web.
import type { JobListItem } from "@jovi/shared";
import { useEffect, useId, useRef } from "react";
import { t } from "../../../i18n";
import { drawerKeyDown, FOCUSABLE, Icon, muted, OverPanel, text } from "../../ui";
import { photoOverlay } from "../close-photo";
import type { ClosePhotoView } from "../hooks/use-close-photo";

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
    <OverPanel>
      <OpenOverlay
        view={photoOverlay(job, closePhoto.photo, timeZone)}
        onClose={closePhoto.onCloseOverlay}
      />
    </OverPanel>
  );
}

function OpenOverlay({
  view,
  onClose,
}: {
  view: ReturnType<typeof photoOverlay>;
  onClose: () => void;
}) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    return () => before?.focus();
  }, []);
  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={(event) =>
        drawerKeyDown(event, onClose, () => [
          ...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE),
        ])
      }
      style={{
        position: "fixed",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-lg)",
        padding: "var(--space-xl)",
        background: "var(--color-ink)",
        outline: "none",
      }}
    >
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 id={titleId} style={{ ...text("title2"), margin: 0, color: "var(--color-surface)" }}>
          {view.title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          style={{
            ...text("headline"),
            display: "flex",
            alignItems: "center",
            gap: "var(--space-xs)",
            border: "none",
            background: "none",
            color: "var(--color-surface)",
            cursor: "pointer",
          }}
        >
          <Icon name="x" size={16} />
          {t("jobs.closePhoto.close")}
        </button>
      </header>
      <img
        src={view.url}
        alt={t("jobs.closePhoto.title")}
        style={{ flex: 1, minBlockSize: 0, objectFit: "contain" }}
      />
      <p style={{ ...text("caption"), ...muted, margin: 0, textAlign: "center" }}>{view.caption}</p>
    </div>
  );
}
