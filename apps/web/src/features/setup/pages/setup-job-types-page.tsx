// `/setup/job-types`, business setup step 2 (B285). Thin: the steps are `job-types-steps.ts`, the
// state `use-setup-job-types.ts`. Design: design/web/new-business-setup-team-and-roles/
// setup-job-types-and-prices-step-2.png (154:9180). B300 percent column:
// design/web/new-job-type-share-big-exports-and-past-members-web/ (253:12562, 253:12797).
import { Navigate } from "@tanstack/react-router";
import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";
import { type TextKey, t } from "../../../i18n";
import {
  Button,
  type Column,
  ErrorState,
  LoadingState,
  lineText,
  PageHeader,
  Table,
  text,
} from "../../ui";
import { useSetupJobTypes } from "../hooks/use-setup-job-types";
import type { JobTypeRow, RowLines, RowText } from "../job-types-steps";

type View = ReturnType<typeof useSetupJobTypes>;

const inputStyle = (bad: boolean): CSSProperties => ({
  ...text("body"),
  padding: "var(--space-sm) var(--space-md)",
  borderRadius: "var(--radius-md)",
  border: `1px solid ${bad ? "var(--color-danger)" : "var(--color-separator)"}`,
  background: "var(--color-surface)",
  color: "var(--color-ink)",
  minInlineSize: 0,
});

const lineStyle: CSSProperties = {
  ...text("footnote"),
  margin: 0,
  color: "var(--color-danger)",
};

function Line({ line }: { line: TextKey | null | undefined }) {
  return line ? (
    <p role="alert" style={lineStyle}>
      {lineText(line)}
    </p>
  ) : null;
}

function Cell({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}>
      {children}
    </div>
  );
}

function Input({
  label,
  value,
  bad,
  focus = false,
  placeholder,
  onChange,
}: {
  label: TextKey;
  value: string;
  bad: boolean;
  focus?: boolean;
  placeholder?: TextKey;
  onChange: (value: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  // Only a row just added asks for focus, once, when it shows.
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  return (
    <input
      ref={ref}
      type="text"
      aria-label={t(label)}
      aria-invalid={bad || undefined}
      placeholder={placeholder && t(placeholder)}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      style={inputStyle(bad)}
    />
  );
}

/** B300: the owner's percent box, with Clear while it holds text. */
function shareColumn(view: View, lines: (row: JobTypeRow) => RowLines): Column<JobTypeRow> {
  return {
    key: "share",
    header: t("setUpJobTypes.share"),
    cell: (row) => (
      <Cell>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
          <Input
            label="setUpJobTypes.shareLabel"
            placeholder="setUpJobTypes.shareEmpty"
            value={row.typed.share}
            bad={Boolean(lines(row).share)}
            onChange={(value) => view.change(row.key, "share", value)}
          />
          {row.typed.share.trim() !== "" && (
            <Button variant="ghost" onPress={() => view.change(row.key, "share", "")}>
              {t("setUpJobTypes.clear")}
            </Button>
          )}
        </div>
        <Line line={lines(row).share} />
      </Cell>
    ),
  };
}

function columns(view: View): Column<JobTypeRow & { id: string }>[] {
  const lines = (row: JobTypeRow): RowLines => view.lines[row.key] ?? {};
  const typed = (row: JobTypeRow, field: keyof RowText) => (value: string) =>
    view.change(row.key, field, value);
  const share = view.withShare ? [shareColumn(view, lines)] : [];
  return [
    {
      key: "name",
      header: t("setUpJobTypes.jobType"),
      cell: (row) => (
        <Cell>
          <Input
            label="setUpJobTypes.name"
            value={row.typed.name}
            bad={Boolean(lines(row).name)}
            focus={row.key === view.focusKey}
            onChange={typed(row, "name")}
          />
          <Line line={lines(row).name} />
        </Cell>
      ),
    },
    {
      key: "price",
      header: t("setUpJobTypes.price"),
      cell: (row) => (
        <Cell>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
            <Input
              label="setUpJobTypes.min"
              value={row.typed.min}
              bad={Boolean(lines(row).price)}
              onChange={typed(row, "min")}
            />
            <span style={{ ...text("subhead"), color: "var(--color-ink-muted)" }}>
              {t("setUpJobTypes.to")}
            </span>
            <Input
              label="setUpJobTypes.max"
              value={row.typed.max}
              bad={Boolean(lines(row).price)}
              onChange={typed(row, "max")}
            />
          </div>
          <Line line={lines(row).price} />
        </Cell>
      ),
    },
    ...share,
  ];
}

function ShareInfo({ view }: { view: View }) {
  if (!view.withShare) return null;
  const percent = view.defaultPercent;
  return (
    <p style={{ ...text("footnote"), margin: 0, color: "var(--color-ink-muted)" }}>
      {percent === null
        ? t("setUpJobTypes.shareInfoNoDefault")
        : t("setUpJobTypes.shareInfo", { percent: `${percent}%` })}
    </p>
  );
}

function Body({ view }: { view: View }) {
  if (view.loading) return <LoadingState label={t("setUpJobTypes.loading")} />;
  if (view.failed) return <ErrorState onRetry={view.retry} />;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
      <Table columns={columns(view)} rows={view.rows.map((row) => ({ ...row, id: row.key }))} />
      <ShareInfo view={view} />
      <div>
        <Button variant="ghost" onPress={view.add}>
          {t("setUpJobTypes.add")}
        </Button>
      </div>
      <Line line={view.error} />
    </div>
  );
}

export function SetupJobTypesPage() {
  const view = useSetupJobTypes();
  // No business this person manages: the web home (display only; the API checks every call).
  if (view.businessId === null) return <Navigate to="/" replace />;
  return (
    <>
      <PageHeader
        title={t("setUpJobTypes.title")}
        subtitle={t("setUpJobTypes.subtitle")}
        actions={
          <Button
            onPress={() => void view.save()}
            disabled={view.busy || view.loading || view.failed}
          >
            {t("setUpJobTypes.continue")}
          </Button>
        }
      />
      <Body view={view} />
    </>
  );
}
