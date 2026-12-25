import { emailMark } from "@jovi/shared";
import { t } from "../../../i18n";
import { Banner, WaitingEmail } from "../../ui";
import type { EstimateEditor } from "../hooks/use-estimate-editor";

interface Props {
  editor: EstimateEditor;
  hasNoEmail: boolean;
  online: boolean;
  timeZone: string;
}

/**
 * The email of a sent estimate failed, or went to an address that is not saved any more, with Resend
 * (B532), or it waits for the next day (B525). Over a draft it names the version before it.
 */
export function EmailBanner({ timeZone, ...props }: Props) {
  const { marked, shown } = props.editor;
  if (!marked?.emailWaitsUntil || emailMark(marked) !== "waiting") {
    return <ResendBanner {...props} />;
  }
  return (
    <WaitingEmail
      until={marked.emailWaitsUntil}
      timeZone={timeZone}
      version={marked.id === shown?.id ? undefined : marked.version}
    />
  );
}

function ResendBanner({
  editor: { marked, shown, busy, canResend, onResend },
  hasNoEmail,
  online,
}: Omit<Props, "timeZone">) {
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
