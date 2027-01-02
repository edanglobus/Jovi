// Web RowButton (B1025, design/v4/servlex-look 75): the small button beside a row that changes it. A thin line, an
// icon and the word. With `href` a link, as TextLink. It takes the room of its words' line, so a row keeps its height.
import { cn } from "./cn";
import { TextLink, type TextLinkProps } from "./TextLink";

const LOOK =
  // The word gives the baseline, so it stands on one line with the value beside it. On a touch screen the box around
  // it is 44 high.
  "relative -my-1 inline-flex shrink-0 items-baseline gap-1.5 whitespace-nowrap rounded-full border border-solid border-border-strong bg-bg-card px-2.5 py-[3px] leading-5 font-[600] text-text-primary hover:bg-bg-selected hover:no-underline active:bg-bg-selected pointer-coarse:after:absolute pointer-coarse:after:-inset-2 pointer-coarse:after:content-[''] [&>svg]:size-4 [&>svg]:self-center";

/** `icon` says what the press does: a pencil (the default) changes, a plus adds, a check is done. */
export type RowButtonProps = TextLinkProps;

export const RowButton = ({ icon = "pencil", className, children, ...props }: RowButtonProps) => (
  <TextLink {...props} icon={icon} className={cn(LOOK, className)}>
    <span className="self-baseline">{children}</span>
  </TextLink>
);
