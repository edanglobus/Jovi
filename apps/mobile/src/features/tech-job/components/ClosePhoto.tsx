// Close the job, the photo row (B67, B353): Add, or what is added with Change; a press on the row then
// shows it. The words come from ../close-photo.ts.
import { ListRow, RowButton } from "@jovi/ui";
import { useState } from "react";
import { errorMessage, t } from "../../../i18n";
import { type ClosePhotoState, photoLine, sheetRows, showOfflineNote } from "../close-photo";
import type { ClosePage } from "../hooks/use-close-page";
import { PhotoFull } from "./PhotoFull";
import { PhotoSheet } from "./PhotoSheet";

export function PhotoRow({ page }: { page: ClosePage }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [fullUri, setFullUri] = useState<string | null>(null);
  const { photo, preview, sending } = page;
  const { state } = photo;
  const isAdded = state.kind === "added";
  const word = t(isAdded ? "close.photo.change" : "close.photo.addShort");
  return (
    <>
      <ListRow
        icon="camera"
        title={t(isAdded ? "close.photo.added" : "close.photo.title")}
        line={lineOf(state, preview.view.kind === "offline")}
        tone={state.kind === "failed" ? "error" : "neutral"}
        {...(isAdded && { onPress: () => setFullUri(state.uri) })}
        // A close took it into the action list: it can no longer change.
        {...(!photo.listed && {
          end: (
            <RowButton
              icon={isAdded ? "pencil" : "plus"}
              aria-label={`${word}: ${t("close.photo.title")}`}
              disabled={sending || state.kind === "working"}
              onPress={() => setSheetOpen(true)}
            >
              {word}
            </RowButton>
          ),
        })}
      />
      <PhotoSheet
        rows={sheetRows(state)}
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onPick={(row) => void (row === "remove" ? photo.remove() : photo.pick(row))}
      />
      <PhotoFull uri={fullUri} onClose={() => setFullUri(null)} />
    </>
  );
}

/** Under the rows: the job closes now, the photo goes later. */
export const photoWaitsNote = ({ photo, preview }: ClosePage): string | null =>
  showOfflineNote(photo.state, preview.view) ? t("close.photo.offlineNote") : null;

function lineOf(state: ClosePhotoState, offline: boolean): string {
  switch (state.kind) {
    case "added":
      return photoLine(state.sizeBytes, offline);
    case "working":
      return t("close.photo.working");
    case "failed":
      return errorMessage({ code: state.code, message: "" });
    case "none":
      return t("close.optional");
  }
}
