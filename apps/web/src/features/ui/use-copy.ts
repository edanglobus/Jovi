// Copies one text at a time and says how it went (B789): "copied" for 2 seconds, or that the browser refused.
import { useEffect, useState } from "react";

const SHOWN_MS = 2_000;

type CopyState<Key> = { key: Key; isRefused: boolean } | null;

export function useCopy<Key extends string>() {
  const [last, setLast] = useState<CopyState<Key>>(null);
  useEffect(() => {
    if (!last || last.isRefused) return;
    const timer = setTimeout(() => setLast(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [last]);

  const copy = async (key: Key, text: string) => {
    // No clipboard on a page without https, or the browser refuses.
    const isRefused = await Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => false,
        () => true,
      );
    setLast({ key, isRefused });
    return !isRefused;
  };
  return {
    /** The `key` that was just copied. */
    copied: last && !last.isRefused ? last.key : null,
    isRefused: last?.isRefused ?? false,
    copy,
  };
}
