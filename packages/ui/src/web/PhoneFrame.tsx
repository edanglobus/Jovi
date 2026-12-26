// Web PhoneFrame (design v4 onboarding): a phone drawn on the PreviewPanel, for a picture made of parts.
// Its own file: log in shows the panel in the first load, and no phone made of parts.
import type { ReactNode } from "react";

export type PhoneFrameProps = {
  /** The screen under the status bar. */
  children: ReactNode;
};

export function PhoneFrame({ children }: PhoneFrameProps) {
  return (
    <div className="box-border flex min-h-[924px] w-[438px] max-w-full shrink-0 flex-col rounded-[66px] border-[11px] border-solid border-text-primary dark:border-border-strong bg-bg-page px-[18px] pb-10 font-sans text-text-primary">
      <div className="flex h-[61px] shrink-0 items-center justify-between px-4 pt-2">
        <span className="text-body font-[600]">9:41</span>
        <span className="h-3 w-[26px] rounded-[4px] bg-text-primary" />
      </div>
      {children}
    </div>
  );
}
