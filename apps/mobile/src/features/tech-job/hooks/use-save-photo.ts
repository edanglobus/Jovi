// Saves a picked job photo into the signed-in person's action list and starts a round (B171).
// No screen calls it: the close photo (B67) keeps at pick and lists at close (close-order.ts).
// Spec: agent-os/specs/2026-12-15-1510-photo-shrink
import { useQueryClient } from "@tanstack/react-query";
import { getRandomBytes } from "expo-crypto";
import { useCallback } from "react";
import { t } from "../../../i18n";
import type { PhotoResult } from "../../photos";
import type { SavedPhoto } from "../close-outbox";
import { type PhotoToSave, savePhoto } from "../save-photo";
import { sendRound, useCloseOutbox } from "./use-close-outbox";

export function useSavePhoto() {
  const saved = useCloseOutbox();
  const queryClient = useQueryClient();
  return useCallback(
    async (input: PhotoToSave): Promise<PhotoResult<SavedPhoto["body"]>> => {
      const outbox = saved?.outbox;
      const device = outbox?.device;
      if (!outbox || !device) {
        // Signed out, or a build without the shrinker: a raw photo is never sent.
        const code = "photo_needs_update";
        return { ok: false, error: { code, message: t(`errors.${code}`) } };
      }
      const answer = await savePhoto(input, { queue: outbox, device, randomBytes: getRandomBytes });
      if (answer.ok) sendRound(outbox, queryClient);
      return answer;
    },
    [saved, queryClient],
  );
}
