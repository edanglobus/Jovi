import type { CSSProperties, ReactNode } from "react";
import { t } from "../../../i18n";
import { Button, cardStyle, Drawer, Icon, muted, phoneText, text } from "../../ui";
import type { MemberView } from "../hooks/use-member";
import { firstName } from "../member";
import { TurnOffDialog } from "./TurnOffDialog";

const column: CSSProperties = { display: "flex", flexDirection: "column", gap: "var(--space-md)" };
const heading: CSSProperties = { ...text("headline"), margin: 0, color: "var(--color-ink)" };
const failedStyle: CSSProperties = { ...text("subhead"), margin: 0, color: "var(--color-danger)" };

function Card({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <section style={{ ...cardStyle, gap: "var(--space-sm)" }}>
      <h3 style={heading}>{title}</h3>
      {sub ? <p style={muted}>{sub}</p> : null}
      {children}
    </section>
  );
}

const choiceStyle = (picked: boolean): CSSProperties => ({
  display: "flex",
  alignItems: "center",
  gap: "var(--space-md)",
  padding: "var(--space-md)",
  borderRadius: "var(--radius-md)",
  border: `1px solid ${picked ? "var(--color-accent)" : "var(--color-separator)"}`,
  background: picked ? "var(--color-accent-soft)" : "var(--color-background)",
});

const stepStyle: CSSProperties = {
  display: "flex",
  padding: "var(--space-xs)",
  border: "none",
  background: "none",
  color: "var(--color-accent)",
  cursor: "pointer",
};

/** Business default or a custom whole percent with − and + (design Tech share card). */
function ShareCard({ view, name }: { view: MemberView; name: string }) {
  const { choice, member } = view;
  const off = member?.active !== true;
  const custom = choice?.kind === "custom" ? choice.percent : null;
  return (
    <Card title={t("team.member.share")} sub={t("team.member.shareBody")}>
      <div style={choiceStyle(choice?.kind === "default")}>
        <label style={{ display: "flex", gap: "var(--space-md)", alignItems: "center", flex: 1 }}>
          <input
            type="radio"
            name="share"
            checked={choice?.kind === "default"}
            disabled={off}
            onChange={view.onPickDefault}
          />
          <span style={column}>
            <span style={text("headline")}>{t("team.member.default")}</span>
            {view.defaultPercent === null ? null : (
              <span style={muted}>{t("team.share", { percent: view.defaultPercent })}</span>
            )}
          </span>
        </label>
      </div>
      <div style={choiceStyle(custom !== null)}>
        <label style={{ display: "flex", gap: "var(--space-md)", alignItems: "center", flex: 1 }}>
          <input
            type="radio"
            name="share"
            checked={custom !== null}
            disabled={off}
            onChange={view.onPickCustom}
          />
          <span style={column}>
            <span style={text("headline")}>{t("team.member.custom", { name })}</span>
            <span style={muted}>{t("team.member.customHint")}</span>
          </span>
        </label>
        {custom === null ? null : (
          <span style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
            <button
              type="button"
              aria-label={t("team.member.lower")}
              disabled={off}
              onClick={() => view.onStep(-1)}
              style={stepStyle}
            >
              <Icon name="minus" size={18} />
            </button>
            <span style={{ ...text("headline"), minInlineSize: "3em", textAlign: "center" }}>
              {t("team.share", { percent: custom })}
            </span>
            <button
              type="button"
              aria-label={t("team.member.raise")}
              disabled={off}
              onClick={() => view.onStep(1)}
              style={stepStyle}
            >
              <Icon name="plus" size={18} />
            </button>
          </span>
        )}
      </div>
    </Card>
  );
}

/** Turned on: turn off (with the confirm). Turned off: the warning and turn back on. */
function AccessCard({ view, name }: { view: MemberView; name: string }) {
  if (view.member?.active) {
    return (
      <Card title={t("team.member.access")} sub={t("team.member.on")}>
        <p style={{ ...text("body"), margin: 0 }}>{t("team.member.onBody", { name })}</p>
        <span>
          <Button variant="danger" onPress={view.onTurnOff} disabled={view.busy}>
            {t("team.member.turnOff", { name })}
          </Button>
        </span>
      </Card>
    );
  }
  return (
    <Card title={t("team.member.access")} sub={t("team.member.off")}>
      <p
        style={{
          ...text("subhead"),
          margin: 0,
          padding: "var(--space-md)",
          borderRadius: "var(--radius-md)",
          background: "var(--color-warning-soft)",
          color: "var(--color-ink)",
        }}
      >
        {t("team.member.offBody", { name })}
      </p>
      <span>
        <Button onPress={view.onTurnOn} disabled={view.busy}>
          {t("team.member.turnOn", { name })}
        </Button>
      </span>
    </Card>
  );
}

/** A tech's drawer from the Team page (design Member drawer, Turned on and Turned off). */
export function MemberDrawer({ view }: { view: MemberView }) {
  const { member } = view;
  if (!member) return null;
  const name = firstName(member);
  const phone = phoneText(member.phone);
  return (
    <>
      <Drawer
        open
        title={member.name ?? phone}
        onClose={view.onClose}
        footer={
          <>
            <Button variant="ghost" onPress={view.onClose}>
              {t("team.member.close")}
            </Button>
            <Button onPress={view.onSave} disabled={!view.canSave}>
              {t("team.member.save")}
            </Button>
          </>
        }
      >
        <div style={column}>
          {view.failed ? (
            <p role="alert" style={failedStyle}>
              {view.failed}
            </p>
          ) : null}
          <Card title={t("team.member.person")} sub={member.roleName}>
            <p style={{ ...text("body"), margin: 0 }}>{phone}</p>
          </Card>
          <ShareCard view={view} name={name} />
          <AccessCard view={view} name={name} />
        </div>
      </Drawer>
      {view.confirm.open ? <TurnOffDialog view={view} name={name} /> : null}
    </>
  );
}
