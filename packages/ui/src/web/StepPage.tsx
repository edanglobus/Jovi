// Web StepPage (design v4 onboarding, web-setup-*): one step of a setup from the top, its buttons at the
// bottom, beside a picture from 900 px.
import type { ReactNode } from "react";
import { cn } from "./cn";
import { useMedia } from "./use-media";

type StepBars = {
  /** From 1. */
  step: number;
  stepCount: number;
  /** "Step 2 of 4": the bars are only for the eye. */
  stepLabel: string;
};

/** The page after the last step leaves the three out: no bars. */
export type StepPageBars = StepBars | { [Key in keyof StepBars]?: undefined };

export type StepPageProps = StepPageBars & {
  logo: ReactNode;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  /** The way back, then the way on. A lone one stands at the end. */
  actions: ReactNode;
  /** Across from the logo: the way out. */
  corner?: ReactNode;
  /** Only a picture: screen readers skip it, and under 900 px it is not in the page. */
  aside?: ReactNode;
};

function Bars({ step, stepCount }: Pick<StepBars, "step" | "stepCount">) {
  return (
    <div aria-hidden="true" className="flex gap-1.5">
      {Array.from({ length: stepCount }, (_, index) => index + 1).map((bar) => (
        <span
          key={bar}
          data-step={bar <= step ? "done" : "open"}
          className={cn(
            "h-1 flex-1 rounded-full",
            bar <= step ? "bg-text-primary look:bg-step-accepted" : "bg-border-default",
          )}
        />
      ))}
    </div>
  );
}

export function StepPage(props: StepPageProps) {
  const { logo, title, subtitle, children, actions, corner, aside } = props;
  const isWide = useMedia("(min-width: 900px)");
  return (
    <div className="box-border flex min-h-svh gap-3 bg-bg-surface p-3 look:bg-(--setup-page,var(--color-bg-surface)) font-sans text-text-primary">
      <div className="box-border flex min-w-0 flex-1 flex-col px-3 pt-6 pb-8 min-[900px]:px-7">
        <div className="flex items-center justify-between gap-3">
          {logo}
          {corner}
        </div>
        <main className="mx-auto box-border flex w-full max-w-[480px] flex-1 flex-col pt-8 min-[900px]:pt-11">
          {props.step === undefined ? null : (
            <div className="mb-5">
              <Bars step={props.step} stepCount={props.stepCount} />
              <p className="m-0 mt-3 text-caption font-[400] text-text-tertiary">
                {props.stepLabel}
              </p>
            </div>
          )}
          <h1 className="m-0 text-balance text-heading-1">{title}</h1>
          {subtitle ? (
            <p className="m-0 mt-1.5 text-pretty text-body text-text-tertiary">{subtitle}</p>
          ) : null}
          <div className="mt-6 flex flex-1 flex-col">{children}</div>
          <div className="flex items-center justify-between gap-4 pt-10 [&>:only-child]:ms-auto">
            {actions}
          </div>
        </main>
      </div>
      {aside && isWide ? (
        // Sticks to the window, so a long list scrolls and the picture stays.
        <div
          aria-hidden="true"
          className="sticky top-3 flex h-[calc(100svh-24px)] w-[52%] shrink-0"
        >
          {aside}
        </div>
      ) : null}
    </div>
  );
}
