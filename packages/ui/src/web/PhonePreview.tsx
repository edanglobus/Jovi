// Web PhonePreview (design v4 login, Figma 362:4869 and 413:1006): a headline over the phone app, cut by the
// panel's bottom edge. Decoration: the picture is silent, and lazy so a hidden panel never loads it.
import type { ReactNode } from "react";
import { cn } from "./cn";
import { PreviewPanel } from "./PreviewPanel";

export type PhonePreviewProps = {
  title: string;
  /** The phone's picture, with a clear background. */
  src: string;
  /** Its size on the page in px. */
  width: number;
  height: number;
  /** One square image that stands in front of the phone's foot; the phone moves right for it. */
  beside?: ReactNode;
};

const COME_IN =
  "transition-[opacity,translate] duration-700 ease-out motion-reduce:transition-none starting:opacity-0";
// Its place follows the phone's middle, so the two stay together on a wide panel. Its empty foot is cut.
const BESIDE =
  "absolute bottom-0 left-[max(1%,calc(50%-368px))] w-[59%] max-w-[440px] translate-y-[8%] delay-150 starting:translate-y-[14%] [&>img]:block [&>img]:h-auto [&>img]:w-full";

export function PhonePreview({ title, src, width, height, beside }: PhonePreviewProps) {
  return (
    <PreviewPanel title={title}>
      <img
        src={src}
        alt=""
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        className={cn(
          "h-auto max-w-full shrink-0 [filter:drop-shadow(0_24px_40px_color-mix(in_oklab,var(--color-text-primary)_16%,transparent))] starting:translate-y-6",
          COME_IN,
          beside !== undefined && "relative left-[min(10%,70px)] max-w-[88%]",
        )}
      />
      {beside !== undefined ? <div className={cn(COME_IN, BESIDE)}>{beside}</div> : null}
    </PreviewPanel>
  );
}
