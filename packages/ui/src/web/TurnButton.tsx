// Web TurnButton (B1004): an amount that a press turns into the same money said another way. The small arrows say
// that it can be pressed. Its parent is `relative`: the whole of it takes the press.
import { Icon } from "./Icon";

export function TurnButton({
  spoken,
  onPress,
  size = 13,
  children,
}: {
  spoken: string;
  onPress: () => void;
  /** Of the arrows. */
  size?: number;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={spoken}
      onClick={onPress}
      className="group m-0 inline-flex max-w-full cursor-pointer items-center gap-[0.3em] border-0 bg-transparent p-0 text-start [font:inherit] tracking-[inherit] text-inherit outline-none after:absolute after:-inset-1 after:rounded-control focus-visible:after:ring-4 focus-visible:after:ring-focus-ring"
    >
      {children}
      <span className="inline-flex shrink-0 text-text-link opacity-80 group-hover:opacity-100">
        <Icon name="swap" size={size} />
      </span>
    </button>
  );
}
