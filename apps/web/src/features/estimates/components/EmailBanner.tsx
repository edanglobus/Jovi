import { emailMark } from "@jovi/shared";
import { t } from "../../../i18n";
import { Banner } from "../../ui";
import type { EstimateEditor } from "../hooks/use-estimate-editor";

/**
 * The email of a sent estimate failed, or went to an address that is not saved any more, with Resend
 * (B532). Over a draft it names the version before it.
 */
export function EmailBanner({
  editor: { marked, shown, busy, canResend, onResend },
  hasNoEmail,
  online,
}: {
  editor: EstimateEditor;
  hasNoEmail: boolean;
  online: boolean;
}) {
  const mark = emailMark(marked);
  if (!marked || !mark) return null;
  const isFailed = mark === "failed";
  const { version } = marked;
  const title =
    marked.id === shown?.id
      ? t(isFailed ? "estimates.emailFailed" : "estimates.emailChanged")
      : t(isFailed ? "estimates.versionEmailFailed" : "estimates.versionEmailChanged", { version });
  const body = isFailed ? "" : t("estimates.emailChangedBody");
  return (
    <Banner
      type={isFailed ? "error" : "warning"}
      title={title}
      body={hasNoEmail ? t("estimates.noEmail") : body}
      {...(canResend && {
        action: { label: t("estimates.resend"), onPress: onResend, disabled: !online || busy },
      })}
    />
  );
}
