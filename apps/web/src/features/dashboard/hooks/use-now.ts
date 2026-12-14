import { useEffect, useState } from "react";
import { msToNextMinute } from "../dashboard";

/** The time now, moved on at each whole minute, so "M min" counts tick while data is unchanged. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), msToNextMinute(now));
    return () => clearTimeout(timer);
  }, [now]);
  return now;
}
