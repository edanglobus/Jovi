// The close form's one photo (B321): getting it ready, and what shows. Only the newest pick counts.
import { useRef, useState } from "react";
import { type FinishedPhoto, preparePhoto } from "../finished-photo";

export function useFinishedPhoto() {
  const [photo, setPhoto] = useState<FinishedPhoto | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [unread, setUnread] = useState(false);
  const newest = useRef(0);

  const clear = () => {
    newest.current += 1;
    setPhoto(null);
    setPreparing(false);
    setUnread(false);
  };
  const pick = async (file: File) => {
    newest.current += 1;
    const ticket = newest.current;
    setPreparing(true);
    setUnread(false);
    const ready = await preparePhoto(file);
    if (newest.current !== ticket) return;
    setPreparing(false);
    // A file that can't be read leaves the photo picked before.
    if (ready) setPhoto(ready);
    else setUnread(true);
  };
  return {
    photo,
    preparing,
    unread,
    clear,
    onPick: (file: File) => void pick(file),
    markSent: (id: string) => setPhoto((now) => (now?.id === id ? { ...now, sent: true } : now)),
  };
}
