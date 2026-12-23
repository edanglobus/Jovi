// Reads a person's own pay again each time the page shows (B462).
import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { ownPayKey } from "../own-pay";

/** Asks every read of the page that is on; one that is off stays off. */
export function useReadAgain(userId: string) {
  const client = useQueryClient();
  const readAgain = useCallback(() => {
    void client.refetchQueries({ queryKey: ownPayKey(userId), type: "active" });
  }, [client, userId]);
  useFocusEffect(readAgain);
  return readAgain;
}
