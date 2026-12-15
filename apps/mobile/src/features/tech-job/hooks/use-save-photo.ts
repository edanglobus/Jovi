// Saves a picked job photo into the signed-in person's action list and starts a round (B171).
// No screen calls it yet: the close photo has no approved phone design (B67).
// Spec: agent-os/specs/2026-12-15-1510-photo-shrink
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useCallback } from "react";
import type { PhotoResult } from "../../photos";
import type { SavedPhoto } from "../close-outbox";
import { type PhotoToSave, savePhoto } from "../save-photo";
import { sendRound, useCloseOutbox } from "./use-close-outbox";

export function useSavePhoto() {
  const saved = useCloseOutbox();
  const queryClient = useQueryClient();
  return useCallback(
    async (input: PhotoToSave): Promise<PhotoResult<SavedPhoto["body"]>> => {
      if (!saved?.outbox.device) {
        // Signed out, or a build without the shrinker: a raw photo is never sent.
        return { ok: false, error: { code: "photo_not_saved", message: "Photos need an update" } };
      }
      const { outbox } = saved;
      const answer = await savePhoto(input, {
        queue: outbox,
        device: outbox.device as NonNullable<typeof outbox.device>,
        newId: randomUUID,
      });
      if (answer.ok) sendRound(outbox, queryClient);
      return answer;
    },
    [saved, queryClient],
  );
}
