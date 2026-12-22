import { Icon } from "@jovi/ui/web";
import { text } from "./styles";

/** The search box's width (design web 03). */
const SEARCH_WIDTH = 320;

/** A table's search box (design web 03): icon and text, the label is the placeholder. */
export function SearchBox({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (text: string) => void;
}) {
  return (
    <label
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--space-sm)",
        inlineSize: SEARCH_WIDTH,
        // Less its own side padding, so it ends with the page on a phone.
        maxInlineSize: "calc(100% - var(--space-md) * 2)",
        padding: "var(--space-sm) var(--space-md)",
        borderRadius: "var(--radius-md)",
        background: "var(--color-soft)",
        color: "var(--color-ink-muted)",
      }}
    >
      <Icon name="search" size={18} />
      <input
        type="search"
        value={value}
        placeholder={label}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        style={{
          ...text("subhead"),
          flex: 1,
          minInlineSize: 0,
          border: "none",
          background: "none",
          color: "var(--color-ink)",
        }}
      />
    </label>
  );
}
