// Web FilterPills (design/v4/servlex-look, Jobs): what a list shows, one pick, the picked one in solid blue.
// Base UI's radio group brings the arrow keys and one tab stop.
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";

export type FilterPillsProps<T extends string> = {
  /** Names the group for screen readers. */
  label: string;
  options: readonly { value: T; label: string }[];
  /** Null: the list is filtered in a way none of them says. */
  value: T | null;
  onValueChange: (value: T) => void;
};

export function FilterPills<T extends string>({
  label,
  options,
  value,
  onValueChange,
}: FilterPillsProps<T>) {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      className="flex flex-wrap gap-1.5 font-sans"
    >
      {options.map((option) => (
        <Radio.Root
          key={option.value}
          value={option.value}
          className="m-0 box-border inline-flex min-h-9 cursor-pointer select-none items-center whitespace-nowrap rounded-full border border-solid border-transparent bg-(--pill-fill,var(--color-bg-selected)) px-3 text-label text-text-primary outline-none focus-visible:ring-4 focus-visible:ring-focus-ring data-checked:bg-action-primary data-checked:text-text-on-action"
        >
          {option.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
