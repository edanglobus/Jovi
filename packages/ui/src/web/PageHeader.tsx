// Web PageHeader (Ledger v4.4): the page's one <h1>, a subtitle under it, actions at the end.
import type { ReactNode } from "react";

export type PageHeaderProps = {
  title: string;
  /** Above the title: the way back, e.g. "Jobs / #1042". */
  eyebrow?: ReactNode;
  /** Beside the title: a Badge. */
  badge?: ReactNode;
  subtitle?: string;
  /** Buttons in a row at the end, top aligned with the title; under it on a phone (B416) or with no room. */
  actions?: ReactNode;
};

export function PageHeader({ title, eyebrow, badge, subtitle, actions }: PageHeaderProps) {
  const heading = <h1 className="m-0 text-heading-1 text-text-primary">{title}</h1>;
  return (
    <header className="m-0 mb-8 box-border flex flex-wrap items-start justify-between gap-4 font-sans">
      <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1 max-[600px]:basis-full">
        {eyebrow ? <div className="text-body-small text-text-secondary">{eyebrow}</div> : null}
        {badge ? (
          <div className="flex flex-wrap items-center gap-x-5">
            {heading}
            {badge}
          </div>
        ) : (
          heading
        )}
        {subtitle ? <p className="m-0 text-body-small text-text-secondary">{subtitle}</p> : null}
      </div>
      {actions ? (
        <div className="flex max-w-full flex-wrap items-center gap-3">{actions}</div>
      ) : null}
    </header>
  );
}
