// Setup step 2 (B275, B322, design v4/onboarding/web-setup-2-business): the name, phone and logo, by
// the receipt a customer gets.
import { type BusinessLogo, type TradePackKey, toUsPhone, tradePacks } from "@jovi/shared";
import { Input } from "@jovi/ui/web";
import { type TextKey, t } from "../../../i18n";
import { phoneText, ReceiptPreview } from "../../ui";
import type { BusinessFormState } from "../hooks/use-business-form";
import { LogoField } from "./LogoField";
import { SetupPage } from "./SetupPage";

const words = (line: TextKey | undefined) => line && t(line);

export function BusinessStep({
  fields,
  savedLogo = null,
  trade = null,
  timeZone,
  error,
  busy,
  onContinue,
  onBack,
  onFinishLater,
}: {
  fields: BusinessFormState;
  /** null: none. undefined: it couldn't be read. */
  savedLogo?: BusinessLogo | null | undefined;
  trade?: TradePackKey | null;
  timeZone: string;
  error: TextKey | null;
  busy: boolean;
  onContinue: () => void;
  onBack?: (() => void) | undefined;
  onFinishLater?: (() => void) | undefined;
}) {
  const { form, lines, logo } = fields;
  const name = form.name.trim() || t("setUp.previewName");
  const phone = toUsPhone(form.phone);
  const job = trade ? tradePacks[trade].jobTypes[0]?.name : undefined;
  return (
    <SetupPage
      step={2}
      title={t("setUp.title")}
      subtitle={t("setUp.subtitle")}
      previewTitle={t("setUp.preview")}
      preview={
        <ReceiptPreview
          isWhole
          name={name}
          phone={phone ? phoneText(phone) : form.phone.trim()}
          logoUrl={logo?.url ?? savedLogo?.url ?? null}
          timeZone={timeZone}
          {...(job && { job })}
        />
      }
      error={error}
      busy={busy}
      onContinue={onContinue}
      onBack={onBack}
      onFinishLater={onFinishLater}
    >
      <Input
        size="lg"
        label={t("setUp.name")}
        autoComplete="organization"
        value={form.name}
        readOnly={busy}
        onChange={({ target }) => fields.type("name", target.value)}
        error={words(lines.name)}
      />
      <Input
        size="lg"
        type="tel"
        label={t("setUp.phone")}
        hint={t("setUp.phoneHint")}
        autoComplete="tel"
        value={form.phone}
        readOnly={busy}
        onChange={({ target }) => fields.type("phone", target.value)}
        error={words(lines.phone)}
      />
      <LogoField fields={fields} saved={savedLogo} name={name} busy={busy} />
    </SetupPage>
  );
}
