// One business's board on Today (design/v4/ux-review/phone-owner-today.png): needs you, techs, the
// rest of today, coming up (B762) and closed today. Loading, offline and failed too. A tap on a tech's
// job opens Job actions, then the cancel reason sheet (B220).
import type { BoardJob } from "@jovi/shared";
import { FormNote, StateCard, space, textStyles, themed } from "@jovi/ui";
import { type Href, router } from "expo-router";
import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import type { NowJob } from "../../do-now";
import type { Me } from "../../job-words";
import type { BoardRead } from "../hooks/use-board";
import { type NeedButton, needsYouCard } from "../needs-you";
import { jobsBehind } from "../open-jobs";
import { closedCard, comingUpCard, laterCard, techsCard } from "../techs";
import { ClosedToday, ComingUp, NeedsYou, RestOfToday, Techs } from "./BoardCards";
import { BoardJobActions } from "./BoardJobActions";
import { BoardLoading } from "./BoardLoading";

interface Props {
  read: BoardRead;
  /** The business's name, over its cards when Today has two boards or more. */
  name: string | null;
  jobRoute: Me["jobRoute"];
  onDoNow: (job: NowJob) => void;
}

export function BusinessBoard({ read, name, jobRoute, onDoNow }: Props) {
  const styles = useStyles();
  return (
    <View style={styles.box}>
      {name ? (
        <Text accessibilityRole="header" style={styles.name}>
          {name}
        </Text>
      ) : null}
      <Cards read={read} jobRoute={jobRoute} onDoNow={onDoNow} />
    </View>
  );
}

function Cards({ read, jobRoute, onDoNow }: Omit<Props, "name">) {
  const { board, businessId, state, readAt, refetch } = read;
  const signedIn = useSignedIn();
  const [picked, setPicked] = useState<BoardJob[]>([]);
  const [callFailed, setCallFailed] = useState(false);

  if (state === "failed" || state === "offline") {
    return (
      <StateCard
        inline
        tone="neutral"
        title={t(`board.${state}`)}
        action={{ label: t("board.retry"), onPress: refetch }}
      />
    );
  }
  if (!board) return <BoardLoading />;

  const me = { userId: signedIn?.userId ?? "", jobRoute };
  const view = { now: readAt, businessId, businesses: signedIn?.businesses ?? {}, me };
  const closed = closedCard(board, view);
  const comingUp = comingUpCard(board, view);
  const open = (href: Href) => router.push(href);
  const pick = (job: BoardJob) => setPicked(jobsBehind(job, board, view));
  const pressButton = (button: NeedButton) => {
    setCallFailed(false);
    if ("href" in button) open(button.href);
    else if ("job" in button) pick(button.job);
    // No app for the call: say so instead of failing quietly (errors.md).
    else Linking.openURL(button.url).catch(() => setCallFailed(true));
  };
  return (
    <>
      {callFailed ? <FormNote tone="error">{t("board.callFailed")}</FormNote> : null}
      <NeedsYou
        card={needsYouCard(board, view)}
        onJob={pick}
        onOpen={open}
        onButton={pressButton}
      />
      <Techs card={techsCard(board, view)} onJob={pick} onOpen={open} />
      <RestOfToday card={laterCard(board, view)} onJob={pick} onDoNow={onDoNow} />
      {comingUp ? <ComingUp card={comingUp} onJob={pick} onDoNow={onDoNow} /> : null}
      {closed ? <ClosedToday card={closed} onOpen={open} /> : null}
      <BoardJobActions
        businessId={businessId}
        me={me}
        picked={picked}
        onPick={setPicked}
        onClose={() => setPicked([])}
      />
    </>
  );
}

const useStyles = themed((colors) => ({
  box: { gap: space.lg },
  name: { ...textStyles.title2, color: colors.legacy.ink, paddingHorizontal: space.xs },
}));
