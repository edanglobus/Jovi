// Web HeadlinePanel (design/v4/bax/web-log-in.png): big words over a picture that stands on the
// mascot's yellow. For log in, beside the form.
import type { ReactNode } from "react";

export type HeadlinePanelProps = {
  /** A line break in it stays. */
  title: string;
  /** One image; it shrinks to the room that is left. */
  children: ReactNode;
};

export function HeadlinePanel({ title, children }: HeadlinePanelProps) {
  return (
    <div className="@container w-full font-sans">
      <div className="box-border flex h-full flex-col overflow-hidden rounded-[28px] bg-bg-mascot p-[7cqw]">
        <p className="m-0 shrink-0 whitespace-pre-line font-[700] text-[clamp(32px,7.8cqw,72px)] text-text-primary leading-[1.04] tracking-[-0.04em]">
          {title}
        </p>
        <div className="flex min-h-0 flex-1 items-center justify-center [&>img]:h-auto [&>img]:max-h-full [&>img]:max-w-full [&>img]:object-contain">
          {children}
        </div>
      </div>
    </div>
  );
}
