// The draft of an estimate or an invoice saves itself (B959, picture 40): a moment after the last key, and Send waits
// for a save on its way.
import { useEffect, useRef, useState } from "react";

const PAUSE_MS = 900;

export function useSavesItself({
  typed,
  canSave,
  isStopped,
  busy,
  onSave,
  onSend,
}: {
  /** What is typed: a new one after every key. */
  typed: object;
  /** Something is unsaved and can be saved as it is. */
  canSave: boolean;
  /** The last save was refused: it waits until something else is typed. */
  isStopped: boolean;
  busy: boolean;
  onSave: () => void;
  onSend: () => void;
}) {
  const calls = useRef({ onSave, onSend });
  calls.current = { onSave, onSend };
  const refused = useRef<object | null>(null);
  if (!isStopped) refused.current = null;
  else refused.current ??= typed;
  const waits = canSave && !busy && refused.current !== typed;
  // `typed`: each key starts the pause again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    if (!waits) return;
    const timer = setTimeout(() => calls.current.onSave(), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [waits, typed]);

  const [isSending, setSending] = useState(false);
  useEffect(() => {
    if (!isSending || busy) return;
    setSending(false);
    calls.current.onSend();
  }, [isSending, busy]);
  return { send: () => setSending(true) };
}
