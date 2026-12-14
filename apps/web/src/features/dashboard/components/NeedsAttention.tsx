import type { BoardJob } from "@jovi/shared";
import { t } from "../../../i18n";
import { text } from "../../ui";
import { elapsedText } from "../dashboard";
import { card } from "./styles";

function waitLine(job: BoardJob, now: Date): string {
  const time = elapsedText(job.since, now);
  return job.offeredTo === 0
    ? t("dashboard.noTechYet", { time })
    : t("dashboard.offeredTo", { count: job.offeredTo, time });
}

/** Jobs no tech took yet, oldest first (design web 01 "Needs attention"). Read-only for now. */
export function NeedsAttention({ jobs, now }: { jobs: BoardJob[]; now: Date }) {
  return (
    <section style={{ ...card, gap: "var(--space-md)" }}>
      <div>
        <h2 style={{ ...text("headline"), margin: 0, color: "var(--color-ink)" }}>
          {t("dashboard.needsAttention")}
        </h2>
        <p style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>
          {t("dashboard.needsAttentionHint")}
        </p>
      </div>
      {jobs.length === 0 ? (
        <p style={{ ...text("callout"), margin: 0, color: "var(--color-ink-muted)" }}>
          {t("dashboard.nothingNeeded")}
        </p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {jobs.map((job) => (
            <li
              key={job.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "var(--space-md)",
                paddingBlock: "var(--space-md)",
                borderBlockEnd: "1px solid var(--color-separator)",
              }}
            >
              <div style={{ flex: 1 }}>
                <p style={{ ...text("body"), margin: 0, color: "var(--color-ink)" }}>
                  {job.jobType.name}
                </p>
                <p style={{ ...text("footnote"), margin: 0, color: "var(--color-ink-muted)" }}>
                  {waitLine(job, now)}
                </p>
              </div>
              {job.urgent ? (
                <span
                  style={{
                    ...text("caption"),
                    padding: "var(--space-xs) var(--space-sm)",
                    borderRadius: "var(--radius-full)",
                    background: "var(--color-danger-soft)",
                    color: "var(--color-danger)",
                  }}
                >
                  {t("dashboard.urgent")}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
