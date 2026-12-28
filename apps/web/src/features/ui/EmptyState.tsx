import { Icon, type IconName } from "@jovi/ui/web";
import { type Action, Button } from "./Button";
import { iconTile, text } from "./styles";

/** Nothing to show yet (section 14): optional round icon, title, body, optional action. */
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: IconName;
  title: string;
  body: string;
  action?: Action;
}) {
  return (
    <section
      className="on-page"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "var(--space-md)",
        padding: "var(--space-xxxl)",
        textAlign: "center",
      }}
    >
      {icon ? (
        <div style={iconTile("var(--color-accent-soft)", "var(--color-accent)")}>
          <Icon name={icon} size={28} />
        </div>
      ) : null}
      <h2 style={{ ...text("title2"), margin: 0, color: "var(--color-ink)" }}>{title}</h2>
      <p style={{ ...text("callout"), margin: 0, color: "var(--color-ink-muted)" }}>{body}</p>
      {action ? <Button onPress={action.onPress}>{action.label}</Button> : null}
    </section>
  );
}
