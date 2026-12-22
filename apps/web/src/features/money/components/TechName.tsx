import { Avatar } from "@jovi/ui/web";
import { oneLine } from "../../ui";

/** The avatar and the name on one line, cut with "…"; the whole name is its title. */
export function TechName({ name, shown = name }: { name: string; shown?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
      <Avatar name={name} size="sm" />
      <span style={{ ...oneLine, minInlineSize: 0, fontWeight: 500 }} title={shown}>
        {shown}
      </span>
    </div>
  );
}
