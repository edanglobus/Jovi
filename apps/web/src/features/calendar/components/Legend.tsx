import { t } from "../../../i18n";
import { text } from "../../ui";
import { legend, looks } from "./looks";

/** The five looks a block can have (design toolbar). */
export function Legend() {
  return (
    <ul
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "var(--space-md)",
        margin: 0,
        padding: 0,
        listStyle: "none",
      }}
    >
      {legend.map((look) => (
        <li
          key={look}
          style={{
            ...text("footnote"),
            display: "flex",
            alignItems: "center",
            gap: "var(--space-xs)",
            color: "var(--color-ink-muted)",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              inlineSize: 10,
              blockSize: 10,
              borderRadius: "var(--radius-sm)",
              background: looks[look].fill,
              border: `1px ${looks[look].dashed ? "dashed" : "solid"} ${looks[look].edge}`,
            }}
          />
          {t(`calendar.look.${look}`)}
        </li>
      ))}
    </ul>
  );
}
