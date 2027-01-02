// Web LiveDot (B999): a green dot with a soft ring that grows and fades, on a job that is under way right now.

/** `words`: what a screen reader says, "Live now". */
export function LiveDot({ words }: { words: string }) {
  return (
    <span className="relative mx-1 inline-flex size-2 shrink-0 rounded-full bg-fg-live">
      <span
        aria-hidden="true"
        className="absolute inset-0 animate-[live-pulse_1800ms_ease-out_infinite] rounded-full bg-fg-live opacity-45 motion-reduce:animate-none"
      />
      <span className="sr-only">{words}</span>
    </span>
  );
}
