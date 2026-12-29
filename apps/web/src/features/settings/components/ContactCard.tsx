// "Contact us" on Help (B328, design v0-release/web-help): Email us when there is an address, and
// Send feedback.
import { Button, ButtonLink, Card, FormNote, GroupCard, Textarea } from "@jovi/ui/web";
import { useId } from "react";
import { getConfig } from "../../../config";
import { t } from "../../../i18n";
import { text } from "../../ui";
import { feedbackError } from "../help";
import { useFeedback } from "../hooks/use-feedback";

/** The address is there as text too: a computer may have no mail app. */
function EmailUs({ address }: { address: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: "var(--space-sm) var(--space-md)",
      }}
    >
      <ButtonLink href={`mailto:${address}`} variant="secondary" icon="message">
        {t("settings.help.emailUs")}
      </ButtonLink>
      <span
        style={{
          ...text("callout"),
          color: "var(--color-text-secondary)",
          overflowWrap: "anywhere",
        }}
      >
        {address}
      </span>
    </div>
  );
}

function FeedbackForm({ canEmail }: { canEmail: boolean }) {
  const { feedback, setText, send } = useFeedback();
  const isBusy = feedback.step === "busy";
  return (
    <div style={{ display: "grid", gap: "var(--space-md)" }}>
      <Textarea
        label={t("settings.help.feedback")}
        hint={t("settings.help.goesWith")}
        rows={4}
        placeholder={t("settings.help.placeholder")}
        value={feedback.text}
        readOnly={isBusy}
        onChange={(event) => setText(event.target.value)}
        error={feedbackError(feedback)}
      />
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
        {/* Always there, so a screen reader hears the line when it comes. */}
        <div role="status" style={{ flex: 1, minInlineSize: 0 }}>
          {feedback.step === "sent" ? (
            <>
              <FormNote>{t("settings.help.sent")}</FormNote>
              {canEmail ? <FormNote>{t("settings.help.needAnswer")}</FormNote> : null}
            </>
          ) : feedback.text.trim() === "" ? (
            <FormNote>{t("settings.help.writeFirst")}</FormNote>
          ) : null}
        </div>
        <Button
          disabled={!feedback.canSend}
          loading={isBusy}
          loadingLabel={t("settings.help.sending")}
          onClick={() => void send()}
        >
          {t("settings.help.send")}
        </Button>
      </div>
    </div>
  );
}

export function ContactCard({ isNewLook }: { isNewLook: boolean }) {
  const titleId = useId();
  const address = getConfig().EXPO_PUBLIC_SUPPORT_EMAIL;
  if (isNewLook) {
    return (
      <GroupCard title={t("settings.help.contact")}>
        <li style={{ display: "grid", gap: "var(--space-lg)", padding: "var(--space-lg)" }}>
          {address ? <EmailUs address={address} /> : null}
          <FeedbackForm canEmail={Boolean(address)} />
        </li>
      </GroupCard>
    );
  }
  return (
    <section aria-labelledby={titleId}>
      <Card
        style={{
          display: "grid",
          gap: "var(--space-lg)",
          // As far in as the other cards' words: 16 on a phone, 24 from 600 px.
          padding: "var(--space-xl) clamp(var(--space-lg), 4vw, var(--space-xxl))",
          borderRadius: "var(--radius-sheet)",
        }}
      >
        <h2 id={titleId} style={{ ...text("body"), margin: 0, fontWeight: 600 }}>
          {t("settings.help.contact")}
        </h2>
        {address ? <EmailUs address={address} /> : null}
        <FeedbackForm canEmail={Boolean(address)} />
      </Card>
    </section>
  );
}
