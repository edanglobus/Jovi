// "Your data" on My account (B324, design v0-release/web-delete-account): download, then delete.
import { Button, FormNote, GroupCard } from "@jovi/ui/web";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { Icon, type IconName, text } from "../../ui";
import { myDataLines } from "../account";
import { useMyData } from "../hooks/use-my-data";

const row: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "var(--space-md)",
  inlineSize: "100%",
  boxSizing: "border-box",
  padding: "var(--space-md) var(--space-lg)",
  border: "none",
  background: "transparent",
  textAlign: "start",
  cursor: "pointer",
};

function DataRow({
  icon,
  label,
  hint,
  isDanger = false,
  isOff = false,
  isFirst = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  hint: string;
  isDanger?: boolean;
  isOff?: boolean;
  isFirst?: boolean;
  onPress: () => void;
}) {
  const color = isDanger ? "var(--color-status-danger)" : "var(--color-text-primary)";
  return (
    <li style={isFirst ? undefined : { borderBlockStart: "1px solid var(--color-separator)" }}>
      <button
        type="button"
        onClick={onPress}
        disabled={isOff}
        style={{ ...row, ...(isOff && { opacity: 0.5, cursor: "default" }) }}
      >
        <Icon name={icon} color={isDanger ? color : "var(--color-fg-icon)"} />
        <span style={{ flex: 1, minInlineSize: 0, display: "grid" }}>
          <span style={{ ...text("body"), fontWeight: 500, color }}>{label}</span>
          <span style={{ ...text("callout"), color: "var(--color-text-tertiary)" }}>{hint}</span>
        </span>
        <Icon name="chevron-forward" color="var(--color-fg-icon)" />
      </button>
    </li>
  );
}

export function YourDataCard({ onDelete }: { onDelete: () => void }) {
  const { data, download, tryAgain } = useMyData();
  const canRetry = data.step === "failed" || data.step === "queue_failed";
  const lines = myDataLines(data);
  return (
    <div style={{ display: "grid", gap: "var(--space-md)", minInlineSize: 0 }}>
      <GroupCard title={t("settings.data.title")}>
        <DataRow
          icon="download"
          label={t("settings.data.download")}
          hint={t("settings.data.downloadHint")}
          isOff={data.step === "busy"}
          isFirst
          onPress={() => void download()}
        />
        <DataRow
          icon="x"
          label={t("settings.data.delete")}
          hint={t("settings.data.deleteHint")}
          isDanger
          onPress={onDelete}
        />
      </GroupCard>
      {lines.map((line, index) => (
        // The first line says what failed; the ones after it are news.
        <FormNote key={line} tone={canRetry && index === 0 ? "error" : "neutral"}>
          {line}
        </FormNote>
      ))}
      {canRetry ? (
        <div>
          <Button variant="secondary" size="sm" onClick={() => void tryAgain()}>
            {t("settings.delete.tryAgain")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
