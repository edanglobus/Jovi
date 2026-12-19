// The "Job given back" note the hand-back leaves for Today (B115): one at a time, gone after 4 s.
const SHOW_MS = 4000;

let text: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};

export const handBackToast = {
  show(note: string) {
    text = note;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      text = null;
      tell();
    }, SHOW_MS);
    tell();
  },
  read: () => text,
  listen(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
