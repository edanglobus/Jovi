// The photo step of Check and close (B67), wired to the phone: pick, keep, change, remove. The
// kept file is deleted when the screen leaves without closing; once the close took it, it belongs
// to the action list. Rules live in ../close-photo.ts. Spec: agent-os/specs/2026-12-21-0230-close-photo
import { getRandomBytes } from "expo-crypto";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type PhotoErrorCode, photoPickerFor } from "../../photos";
import {
  type AddedPhoto,
  type ClosePhotoState,
  leaveClosePhoto,
  noPhoto,
  type PhotoSource,
  pickClosePhoto,
  removeClosePhoto,
} from "../close-photo";
import { useCloseOutbox } from "./use-close-outbox";

export function useClosePhoto() {
  const device = useCloseOutbox()?.outbox.device ?? null;
  // Null on a build without expo-image-picker: the step says to update the app.
  const picker = useMemo(() => photoPickerFor(), []);
  const [state, setState] = useState<ClosePhotoState>(noPhoto);
  // True once a close took the photo into the action list: no Change, no delete on leave.
  const [listed, setListed] = useState(false);
  const latest = useRef({ state, listed, device });
  latest.current = { state, listed, device };

  // False once the screen is gone: a pick still running then deletes what it kept.
  const shown = useRef(true);

  useEffect(
    () => () => {
      shown.current = false;
      const last = latest.current;
      if (!last.listed) void leaveClosePhoto(last.state, last.device);
    },
    [],
  );

  const pick = useCallback(
    async (from: PhotoSource) => {
      const before = latest.current.state;
      setState({ kind: "working" });
      const next = await pickClosePhoto(before, from, {
        picker,
        device,
        randomBytes: getRandomBytes,
      });
      // The leave cleanup saw only "working": this pick's photo (or the old one) goes now.
      if (!shown.current) {
        void leaveClosePhoto(next, device);
        return;
      }
      setState(next);
    },
    [picker, device],
  );

  const remove = useCallback(async () => {
    setState(await removeClosePhoto(latest.current.state, device));
  }, [device]);

  /** The photo for the close, the first time only: later sends find it in the list. */
  const takeForClose = useCallback((): AddedPhoto | null => {
    const { state: now, listed: already } = latest.current;
    if (now.kind !== "added" || already) return null;
    latest.current.listed = true;
    setListed(true);
    return now;
  }, []);

  /** The close failed on the photo: the step shows why. */
  const lost = useCallback((code: PhotoErrorCode) => {
    latest.current.listed = false;
    setListed(false);
    setState({ kind: "failed", code });
  }, []);

  return { state, listed, pick, remove, takeForClose, lost };
}
