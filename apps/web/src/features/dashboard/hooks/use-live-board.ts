// Watches the business's job changes (B122) and asks the dashboard's queries again on a change,
// throttled, and once when the watch comes back live. Returns the watch status for the poll.
import { isGoneCode } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { getWebAuth, type LiveStatus } from "../../auth";
import { codeOf } from "../api";
import { onJobChange, onLiveStatus } from "../live";

export function useLiveBoard(businessId: string | null, visible: boolean): LiveStatus {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<LiveStatus>("connecting");
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const askWhenVisible = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (businessId === null) return;
    let lastAskAt: number | null = null;
    let pending: { at: number; timer: ReturnType<typeof setTimeout> } | null = null;
    let current: LiveStatus = "connecting";
    const errorCode = () =>
      codeOf(queryClient.getQueryState(["dashboard", "board", businessId])?.error) ?? null;
    // Only marks the queries stale; nothing from the event is read.
    const refresh = () => void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    // The throttle counts asks for events only, not the one for coming back live.
    const ask = () => {
      lastAskAt = Date.now();
      refresh();
    };
    const onChange = () => {
      const next = onJobChange({
        visible: visibleRef.current,
        errorCode: errorCode(),
        now: Date.now(),
        lastAskAt,
        pendingAt: pending?.at ?? null,
      });
      if (next.ask === "now") ask();
      else if (next.ask === "when_visible") askWhenVisible.current = ask;
      else if (next.ask === "at") {
        const timer = setTimeout(() => {
          pending = null;
          // The tab may have hidden or lost access since the event came.
          if (isGoneCode(errorCode())) return;
          if (visibleRef.current) ask();
          else askWhenVisible.current = ask;
        }, next.at - Date.now());
        pending = { at: next.at, timer };
      }
    };
    const onStatus = (next: LiveStatus) => {
      if (onLiveStatus(current, next) && visibleRef.current && !isGoneCode(errorCode())) refresh();
      current = next;
      setStatus(next);
    };
    const stop = getWebAuth().liveJobs.watch(businessId, { onChange, onStatus });
    return () => {
      stop();
      if (pending) clearTimeout(pending.timer);
      askWhenVisible.current = null;
      setStatus("connecting");
    };
  }, [businessId, queryClient]);

  useEffect(() => {
    if (!visible || !askWhenVisible.current) return;
    const ask = askWhenVisible.current;
    askWhenVisible.current = null;
    ask();
  }, [visible]);

  return status;
}
