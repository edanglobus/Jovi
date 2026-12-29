// Web PreviewPanel (design v4 onboarding): a headline over a picture on the warm panel, cut by
// its bottom edge. The new look has the day's blue in place of the warm one.
import type { ReactNode } from "react";

export type PreviewPanelProps = {
  title: string;
  /** The picture: a PhoneFrame, a receipt. */
  children: ReactNode;
};

export function PreviewPanel({ title, children }: PreviewPanelProps) {
  return (
    <div className="box-border flex w-full flex-col items-center gap-12 overflow-hidden rounded-[28px] bg-bg-selected look:rounded-sheet look:bg-day-middle look:bg-linear-[135deg] look:from-day-from look:via-day-middle look:via-45% look:to-day-to px-8 pt-16 font-sans">
      <p className="m-0 max-w-[420px] shrink-0 text-balance text-center text-heading-1 text-text-primary look:text-day-text">
        {title}
      </p>
      {children}
    </div>
  );
}
