// Web ScenePanel (design/v4/bax/web-log-in.png, Figma 413:1006): one line over a whole picture that
// stands under its middle, on the warm panel. For log in, beside the form.
import type { ReactNode } from "react";

export type ScenePanelProps = {
  /** Short: it stays on one line. */
  title: string;
  /** One wide image; it shrinks to the room that is left. */
  children: ReactNode;
};

export function ScenePanel({ title, children }: ScenePanelProps) {
  return (
    <div className="@container w-full font-sans">
      <div className="box-border flex h-full flex-col items-center justify-center gap-[7cqw] overflow-hidden rounded-[28px] bg-bg-selected p-8 [&>img]:h-auto [&>img]:min-h-0 [&>img]:w-full [&>img]:max-w-[900px] [&>img]:object-contain [&>img]:transition-[opacity,translate] [&>img]:duration-700 [&>img]:ease-out [&>img]:motion-reduce:transition-none [&>img]:starting:translate-y-6 [&>img]:starting:opacity-0">
        <p className="m-0 shrink-0 whitespace-nowrap font-[600] text-[clamp(16px,4.1cqw,40px)] text-text-primary leading-[1.2] tracking-[-0.02em]">
          {title}
        </p>
        {children}
      </div>
    </div>
  );
}
