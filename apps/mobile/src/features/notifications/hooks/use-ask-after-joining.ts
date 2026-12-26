// Opens "Don't miss a job" when Today is in front of a person in a business, once (B790). Rule in ../ask-once.ts.
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback } from "react";
import { deviceStorage, useSignedIn } from "../../auth";
import { askOnce } from "../ask-once";
import { hearRows } from "../hear";
import { phonePermission } from "./use-phone-permission";

/** `isBusy`: something is open over the screen, so the page waits. */
export function useAskAfterJoining(isBusy: boolean) {
  const router = useRouter();
  const signedIn = useSignedIn();
  const userId = signedIn?.userId;
  const hearsNothing = hearRows(signedIn?.businesses ?? {}).length === 0;
  useFocusEffect(
    useCallback(() => {
      if (isBusy || hearsNothing || userId === undefined) return;
      let isInFront = true;
      void askOnce({
        phone: phonePermission,
        storage: deviceStorage,
        userId,
        isInFront: () => isInFront,
        open: () => router.push("/notifications/permission"),
      });
      return () => {
        isInFront = false;
      };
    }, [isBusy, hearsNothing, userId, router]),
  );
}
