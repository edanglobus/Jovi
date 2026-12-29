import { Input } from "@jovi/ui/web";

/** As wide as the list beside an open panel (design/v4/side-panel). */
const SEARCH_WIDTH = 576;

/** The search box of a page's list, a tool of its PageHeader; the label is the placeholder too. */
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
    <div style={{ maxInlineSize: SEARCH_WIDTH }}>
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
