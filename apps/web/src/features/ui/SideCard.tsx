import { Card } from "@jovi/ui/web";
import { type ReactNode, useId } from "react";
import { text } from "./styles";

/** A small card beside a page's main part (B334, B336), a group named by its title. */
export function SideCard({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <Card role="group" aria-labelledby={titleId} className="side-card p-6">
      <h2 id={titleId} style={{ ...text("headline"), margin: 0 }}>
        {title}
      </h2>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-md)",
          marginBlockStart: "var(--space-md)",
        }}
      >
        {children}
      </div>
    </Card>
  );
}
