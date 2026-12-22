// "Your data" on the Account screen (B324): the two rows, and "Download my data" in words. The steps
// are shared with the web; here the file goes to this person's cache folder and the share sheet.
// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens
import {
  type ApiClient,
  type BusinessActions,
  createMyDataSteps,
  type MyDataState,
  type SessionState,
} from "@jovi/shared";
import { t } from "../../i18n";
import { isSignedInAs } from "./same-person";

export interface YourDataRow {
  key: "download" | "delete";
  label: string;
  hint: string;
  danger: boolean;
}

export const yourDataRows = (): YourDataRow[] => [
  { key: "download", label: t("me.data.download"), hint: t("me.data.downloadHint"), danger: false },
  { key: "delete", label: t("me.data.delete"), hint: t("me.data.deleteHint"), danger: true },
];

export interface MyDataView {
  state: MyDataState["step"];
  lines: string[];
  tryAgain: string | null;
}

/** "Bright Home, Fast Fix"; a name we could not read still counts. */
const namesText = (names: (string | null)[]) =>
  names.map((name) => name ?? t("me.data.unnamed")).join(", ");

function linesOf({ step, leftOut, notQueued }: MyDataState): string[] {
  const missing = leftOut.length > 0 ? [t("me.data.leftOut", { names: namesText(leftOut) })] : [];
  switch (step) {
    case "busy":
      return [t("me.data.busy")];
    case "queued":
      return [t("me.data.queued"), ...missing];
    case "queue_failed":
      return [t("me.data.notQueued", { names: namesText(notQueued) }), ...missing];
    case "too_big":
      return [t("me.data.tooBig")];
    case "refused":
      return [t("me.data.refused", { names: namesText(leftOut) })];
    case "failed":
      return [t("me.data.failed")];
    default:
      return [];
  }
}

export function createMyData(deps: {
  api: Pick<ApiClient, "call">;
  userId: string;
  session: { state(): SessionState };
  /** From the token, display only. */
  businesses: BusinessActions;
  files: {
    /** Writes to this person's own folder; answers the file URI. */
    write(userId: string, name: string, base64: string): Promise<string>;
    share(uri: string, mimeType: string): Promise<void>;
  };
  newId: () => string;
}) {
  const isSamePerson = () => isSignedInAs(deps.session, deps.userId);
  const steps = createMyDataSteps({
    api: deps.api,
    businesses: () => deps.businesses,
    newId: deps.newId,
    isSamePerson,
    async save({ fileBase64, mimeType }) {
      const uri = await deps.files.write(deps.userId, t("me.data.fileName"), fileBase64);
      if (isSamePerson()) await deps.files.share(uri, mimeType);
    },
  });
  return {
    view(): MyDataView {
      const state = steps.state();
      const canRetry = state.step === "failed" || state.step === "queue_failed";
      return {
        state: state.step,
        lines: linesOf(state),
        tryAgain: canRetry ? t("me.login.tryAgain") : null,
      };
    },
    subscribe: steps.subscribe,
    download: steps.download,
    tryAgain: steps.tryAgain,
  };
}
