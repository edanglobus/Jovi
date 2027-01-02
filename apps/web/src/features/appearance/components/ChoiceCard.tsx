import { type ReactNode, useId } from "react";
import "../appearance.css";

/** A card of Settings > Appearance (design/v4/backgrounds/web-appearance): its title, a line, its `PictureChoices`. */
export function ChoiceCard({
  title,
  line,
  children,
}: {
  title: string;
  line: string;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section className="appearance-card" aria-labelledby={titleId}>
      <div className="appearance-head">
        <h2 id={titleId}>{title}</h2>
        <p>{line}</p>
      </div>
      {children}
    </section>
  );
}
