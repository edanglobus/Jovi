// Web PhonePreview (design v4 login, Figma 362:4869): a headline over the phone app, cut by the
// panel's bottom edge. Decoration: the picture is silent, and lazy so a hidden panel never loads it.
import { PreviewPanel } from "./PreviewPanel";

export type PhonePreviewProps = {
  title: string;
  /** The phone's picture, with a clear background. */
  src: string;
  /** Its size on the page in px. */
  width: number;
  height: number;
};

export function PhonePreview({ title, src, width, height }: PhonePreviewProps) {
  return (
    <PreviewPanel title={title}>
      <img
        src={src}
        alt=""
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        className="h-auto max-w-full shrink-0 transition-[opacity,translate] duration-700 ease-out [filter:drop-shadow(0_24px_40px_color-mix(in_oklab,var(--color-text-primary)_16%,transparent))] motion-reduce:transition-none starting:translate-y-6 starting:opacity-0"
      />
    </PreviewPanel>
  );
}
