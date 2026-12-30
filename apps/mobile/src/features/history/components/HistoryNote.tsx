// What a history page says in the place of its list: it reads, there is nothing, or it failed.
import { tokens } from "@jovi/shared";
import { EmptyRow, GroupCard } from "@jovi/ui";
import { View } from "react-native";
import { type TextKey, t } from "../../../i18n";
import { ReadNote } from "../../shell";

export type NoteState = "loading" | "offline" | "failed" | "gone";

interface Words {
  text: TextKey;
  line?: TextKey;
  retry?: TextKey;
}

const OFFLINE: Words = {
  text: "history.offline",
  line: "history.offlineBody",
  retry: "history.checkConnection",
};

const retryOf = (key: TextKey | undefined, onPress: (() => void) | undefined) =>
  key && onPress ? { label: t(key), onPress } : undefined;

/** `loading` and `failed` name what the page reads. */
export function HistoryNote({
  state,
  loading,
  failed,
  failedLine = "history.failedBody",
  onRetry,
}: {
  state: NoteState;
  loading: TextKey;
  failed: TextKey;
  failedLine?: TextKey;
  onRetry?: (() => void) | undefined;
}) {
  const words: Record<NoteState, Words> = {
    loading: { text: loading },
    failed: { text: failed, line: failedLine, retry: "history.retry" },
    offline: OFFLINE,
    gone: { text: "history.gone" },
  };
  const { text, line, retry } = words[state];
  return (
    <ReadNote
      isPage
      text={t(text)}
      line={line && t(line)}
      isError={state === "failed"}
      retry={retryOf(retry, onRetry)}
    />
  );
}

/** Nothing in it yet. */
export function NothingHere({ title, body }: { title: TextKey; body: TextKey }) {
  return (
    <View style={{ paddingTop: tokens.space[2] }}>
      <GroupCard>
        <EmptyRow icon="clock" title={t(title)} body={t(body)} />
      </GroupCard>
    </View>
  );
}
