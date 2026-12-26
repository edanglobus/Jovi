import { PictureChoices, type PictureChoicesProps } from "@jovi/ui/web";
import { useId } from "react";
import "../appearance.css";

/** A card of Settings > Appearance (design/v4/backgrounds/web-appearance): its title, a line, pictures. */
export function ChoiceCard<T extends string>({
  title,
  line,
  ...pictures
}: { title: string; line: string } & Omit<PictureChoicesProps<T>, "label">) {
  const titleId = useId();
  return (
    <section className="appearance-card" aria-labelledby={titleId}>
      <div className="appearance-head">
        <h2 id={titleId}>{title}</h2>
        <p>{line}</p>
      </div>
      <PictureChoices label={title} {...pictures} />
    </section>
  );
}
