// An edit page of Account (B278): the shared frame, with the way back to Account.
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { backOr, EditPage } from "../../shell";
import type { EditButton } from "../edit-form";

type Props = {
  view: { title: string; body?: string; message: string | null; button: EditButton };
  /** Nothing to send yet. */
  disabled?: boolean;
  onSubmit: () => Promise<void>;
  children: ReactNode;
};

export function AccountEditPage({ view, disabled = false, onSubmit, children }: Props) {
  const { title, body, message, button } = view;
  return (
    <EditPage
      back={{
        label: t(useIsNewLook() ? "me.account" : "me.login.title"),
        onPress: () => backOr("/login-security"),
      }}
      title={title}
      {...(body && { why: body })}
      problem={message}
      save={{
        label: button.label,
        isSaving: button.sending,
        disabled,
        onPress: () => void onSubmit(),
      }}
    >
      {children}
    </EditPage>
  );
}
