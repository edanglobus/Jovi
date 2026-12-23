import { Input } from "@jovi/ui/web";

/** As wide as the list beside an open panel (design/v4/side-panel). */
const SEARCH_WIDTH = 576;

/** The search box over a page's list; the label is the placeholder too. */
export function PageSearch({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (text: string) => void;
}) {
  return (
    <div style={{ maxInlineSize: SEARCH_WIDTH, marginBlockEnd: "var(--space-xl)" }}>
      <Input
        type="search"
        label={label}
        hideLabel
        icon="search"
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
