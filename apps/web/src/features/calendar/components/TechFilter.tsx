import type { Calendar } from "@jovi/shared";
import { personName, t } from "../../../i18n";
import { buttonStyle } from "../../ui";

/** "All techs" or one tech's week. A native select styled as the design's button. */
export function TechFilter({
  techs,
  techId,
  onTech,
}: {
  techs: Calendar["techs"];
  /** null = All techs. */
  techId: string | null;
  onTech: (techId: string | null) => void;
}) {
  return (
    <select
      aria-label={t("calendar.techFilter")}
      value={techId ?? ""}
      onChange={(event) => onTech(event.currentTarget.value || null)}
      style={{ ...buttonStyle("ghost"), padding: "var(--space-xs) var(--space-md)" }}
    >
      <option value="">{t("calendar.allTechs")}</option>
      {techs.map((tech) => (
        <option key={tech.id} value={tech.id}>
          {personName(tech.name)}
        </option>
      ))}
    </select>
  );
}
