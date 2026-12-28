// The one hint that a job can be swiped (B925): until Got it or the first swipe, then never again on this phone.
import { useCallback, useEffect, useState } from "react";
import { type TextKey, t } from "../../../i18n";
import { deviceStorage } from "../../auth";
import type { DayHint } from "../../board";

const KEY = "jovi.swipe-hint";
/** The first job opened by itself once; from then on only the line shows. */
const SEEN = "seen";
const DONE = "done";

/** The row is closed again by then: a row that takes its place must not open too. */
const PEEK_MS = 3_000;

const keep = (value: string) => void deviceStorage.setItem(KEY, value).catch(() => undefined);

/** `isShown`: there is a job on the page to swipe. Null: nothing to say, or this phone can't remember that it was said. */
export function useSwipeHint(words: TextKey, isShown: boolean): DayHint | null {
  const [hint, setHint] = useState<{ isPeeking: boolean } | null>(null);
  useEffect(() => {
    let isOpen = true;
    const show = (kept: string | null) => {
      if (isOpen && kept !== DONE) setHint({ isPeeking: kept === null });
    };
    deviceStorage.getItem(KEY).then(show, () => undefined);
    return () => {
      isOpen = false;
    };
  }, []);

  const isFirst = isShown && hint?.isPeeking === true;
  useEffect(() => {
    if (!isFirst) return;
    keep(SEEN);
    const timer = setTimeout(() => setHint((now) => now && { isPeeking: false }), PEEK_MS);
    return () => clearTimeout(timer);
  }, [isFirst]);

  const onDone = useCallback(() => {
    setHint(null);
    keep(DONE);
  }, []);
  return isShown && hint ? { words: t(words), isPeeking: hint.isPeeking, onDone } : null;
}
