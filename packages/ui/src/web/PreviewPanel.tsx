// Web PreviewPanel (design v4 login and onboarding): a headline over a picture on the warm panel, cut by
// its bottom edge.
import type { ReactNode } from "react";

export type PreviewPanelProps = {
  title: string;
  /** The picture: a PhonePreview's image, a PhoneFrame, a receipt. */
  children: ReactNode;
};

export function PreviewPanel({ title, children }: PreviewPanelProps) {
  return (
    <div className="relative box-border flex w-full flex-col items-center gap-12 overflow-hidden rounded-[28px] bg-bg-selected px-8 pt-16 font-sans">
      <p className="m-0 max-w-[420px] shrink-0 text-balance text-center text-heading-1 text-text-primary">
        {title}
      </p>
      {children}
    </div>
  );
}
