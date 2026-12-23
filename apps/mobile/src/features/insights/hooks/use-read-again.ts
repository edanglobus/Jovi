// Reads a person's own pay again each time the page shows (B462).
import { type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { readPayAgain } from "../own-pay";

/** `also`: more reads of the page. The same object each time, or it reads on every render. */
export function useReadAgain(userId: string, also?: QueryKey) {
  const client = useQueryClient();
  const readAgain = useCallback(() => {
    void readPayAgain(client, userId, also);
  }, [client, userId, also]);
  useFocusEffect(readAgain);
  return readAgain;
}
