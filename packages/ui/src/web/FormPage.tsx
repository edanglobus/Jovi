// Web FormPage (design v4 login, Figma 362:4870): a page with one form, and a panel beside it from
// 900 px. Any `<form>` inside is laid out here: an app's own classes make no CSS.
import type { ReactNode } from "react";
import { cn } from "./cn";

export type FormPageProps = {
  logo: ReactNode;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  /** The panel, seen from 900 px. */
  aside?: ReactNode;
  /** A wide picture at the end of the logo's line under 900 px, where the panel has no room. */
  smallPicture?: ReactNode;
  /** Small gray links at the bottom of the form's side. */
  foot?: ReactNode;
};

export function FormPage({
  logo,
  title,
  subtitle,
  children,
  aside,
  smallPicture,
  foot,
}: FormPageProps) {
  const hasFoot = foot !== undefined;
  const hasSmallPicture = smallPicture !== undefined;
  return (
    <div className="@container bg-bg-surface font-sans text-text-primary">
      <div className="box-border flex min-h-svh gap-3 p-3">
        <div
          className={cn(
            "box-border flex min-w-0 flex-1 flex-col px-3 pt-5 pb-10 @min-[900px]:px-7",
            hasFoot && "pb-6",
          )}
        >
          <div
            className={cn(
              "flex items-start justify-between",
              hasSmallPicture && "mx-auto w-full max-w-[400px] @min-[900px]:max-w-none",
            )}
          >
            {logo}
            {hasSmallPicture ? (
              <div className="w-[52%] max-w-[260px] shrink-0 @min-[900px]:hidden [&>img]:block [&>img]:h-auto [&>img]:w-full">
                {smallPicture}
              </div>
            ) : null}
          </div>
          <main
            className={cn(
              "mx-auto box-border flex w-full max-w-[400px] flex-1 flex-col gap-7 pt-11 @min-[900px]:justify-center @min-[900px]:pt-6",
              hasSmallPicture && "pt-2",
            )}
          >
            <div className="flex flex-col gap-1.5">
              <h1 className="m-0 text-balance text-heading-1 @min-[900px]:text-display">{title}</h1>
              {subtitle ? (
                <p className="m-0 text-pretty text-body text-text-tertiary">{subtitle}</p>
              ) : null}
            </div>
            <div className="flex flex-col gap-6 [&_form]:m-0 [&_form]:flex [&_form]:flex-col [&_form]:gap-5">
              {children}
            </div>
          </main>
          {hasFoot ? (
            <footer className="flex gap-1.5 pt-10 text-caption text-text-tertiary [&_a]:text-caption [&_a]:text-text-tertiary">
              {foot}
            </footer>
          ) : null}
        </div>
        {aside ? (
          // Sticks to the window, so a long form scrolls and the picture stays.
          <div className="sticky top-3 hidden h-[calc(100svh-24px)] w-[52%] shrink-0 @min-[900px]:flex">
            {aside}
          </div>
        ) : null}
      </div>
    </div>
  );
}
