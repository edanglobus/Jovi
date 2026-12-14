import { text } from "../../ui";
import { card } from "./styles";

/** One stat card (design web 01): label, big value, optional line under it. */
export function StatCard({ label, value, line }: { label: string; value: string; line?: string }) {
  return (
    <section style={{ ...card, flex: "1 1 0", minInlineSize: 180 }}>
      <p style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>{label}</p>
      <p style={{ ...text("title1"), margin: 0, color: "var(--color-ink)" }}>{value}</p>
      {line ? (
        <p style={{ ...text("footnote"), margin: 0, color: "var(--color-ink-muted)" }}>{line}</p>
      ) : null}
    </section>
  );
}
