// Business setup step 1 (B275). Thin: the steps are `setup-steps.ts`, the state `use-set-up.ts`.
import { t } from "../../../i18n";
import { AuthCard, AuthField, authStyles, ErrorLine } from "../../auth";
import { useSetUp } from "../hooks/use-set-up";

/** Design: design/web/new-business-setup-team-and-roles/setup-business-details-step-1.png (no service area: issue 472). */
export function SetUpBusinessPage({
  onDone,
}: {
  onDone?: (businessId: string) => Promise<void>;
} = {}) {
  const setUp = useSetUp(onDone);
  return (
    <AuthCard title={t("setUp.title")} logoInCard>
      <p style={authStyles.subtitle}>{t("setUp.subtitle")}</p>
      <form
        style={authStyles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void setUp.save();
        }}
      >
        <AuthField
          id="set-up-name"
          label={t("setUp.name")}
          value={setUp.form.name}
          onChange={setUp.setName}
          type="text"
          autoComplete="organization"
          error={setUp.lines.name}
        />
        <AuthField
          id="set-up-phone"
          label={t("setUp.phone")}
          value={setUp.form.phone}
          onChange={setUp.setPhone}
          type="tel"
          autoComplete="tel"
          error={setUp.lines.phone}
        />
        <ErrorLine error={setUp.error} />
        <button type="submit" disabled={setUp.busy} style={authStyles.button}>
          {t("setUp.continue")}
        </button>
      </form>
    </AuthCard>
  );
}
