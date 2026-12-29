// The frame of an estimate or invoice page, and what it says while it can't show one (B485).
import {
  DetailPage,
  type DetailPageProps,
  NewGroups,
  StateCard,
  type StateCardTone,
} from "@jovi/ui";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type TextKey, t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { NotLoaded } from "../../shell";

export function PageFrame({
  title,
  backLabel = t("common.back"),
  footer,
  children,
  ...look
}: Pick<DetailPageProps, "line" | "isLineLate" | "backEnd"> & {
  title: string;
  backLabel?: string | undefined;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const page = (
    <DetailPage
      {...look}
      title={title}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/today"))}
      backLabel={backLabel}
      insets={insets}
      footer={footer}
    >
      {children}
    </DetailPage>
  );
  return useIsNewLook() ? <NewGroups>{page}</NewGroups> : page;
}

export type NotReadyState = "loading" | "failed" | "offline" | "noJob" | "noAccess";

/** What the page itself says of its reads. */
type Words = Record<"loading" | "failed" | "offlineBody", string>;

const LOOKS: Record<NotReadyState, { tone: StateCardTone; body: TextKey | null }> = {
  loading: { tone: "neutral", body: null },
  failed: { tone: "danger", body: "priced.loadFailedBody" },
  offline: { tone: "warning", body: null },
  noJob: { tone: "neutral", body: "priced.noJobBody" },
  noAccess: { tone: "neutral", body: "priced.noAccessBody" },
};

export function NotReady({
  state,
  words,
  readAgain,
}: {
  state: NotReadyState;
  words: Words;
  readAgain?: () => void;
}) {
  const isNewLook = useIsNewLook();
  if (isNewLook && state === "failed" && readAgain) {
    return <NotLoaded what={t("notLoaded.page")} onRetry={readAgain} />;
  }
  const { tone, body } = LOOKS[state];
  const canRetry = state === "failed" || state === "offline";
  const title = state === "loading" || state === "failed" ? words[state] : t(`priced.${state}`);
  return (
    <StateCard
      inline
      tone={tone}
      title={title}
      body={state === "offline" ? words.offlineBody : body && t(body)}
      action={canRetry && readAgain ? { label: t("priced.tryAgain"), onPress: readAgain } : null}
    />
  );
}
