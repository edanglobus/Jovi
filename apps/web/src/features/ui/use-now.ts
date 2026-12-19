import { useEffect, useState } from "react";

/** Milliseconds to the next whole minute, so minute counts move when the clock does. */
export const msToNextMinute = (now: Date): number => 60_000 - (now.getTime() % 60_000);

/** The time now, moved on at each whole minute, so counts and the now line tick while data is unchanged. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), msToNextMinute(now));
    return () => clearTimeout(timer);
  }, [now]);
  return now;
}
