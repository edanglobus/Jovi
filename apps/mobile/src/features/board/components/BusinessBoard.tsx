// One business's board on Today (design/v4/ux-review/phone-owner-today.png): the day's
// jobs by step, needs you, techs and coming up (B762). Loading, offline and failed too. A tap on a tech's
// job opens Job actions, then the cancel reason sheet (B220).

import type { BoardJob } from "@jovi/shared";
import { tokens } from "@jovi/shared";
import { FormNote, StateCard, space, themed } from "@jovi/ui";
import { type Href, router } from "expo-router";
import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import type { NowJob } from "../../do-now";
import type { Me } from "../../job-routes";
import { canceledCard, doneCard, emptyDay, stepCards } from "../day-steps";
import type { BoardRead } from "../hooks/use-board";
import { type NeedButton, needsYouCard } from "../needs-you";
import { jobsBehind } from "../open-jobs";
import { comingUpCard, techsCard } from "../techs";
import { Closed, ComingUp, EmptyDay, NeedsYou, Step, Techs } from "./BoardCards";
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
  const needs = needsYouCard(board, view);
  const empty = emptyDay(board, view);
  const done = doneCard(board, view);
  const canceled = canceledCard(board, view);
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
      {empty ? <EmptyDay card={empty} /> : null}
      {stepCards(board, view).map((card) => (
        <Step
          key={card.step}
          card={card}
          onJob={pick}
          onOpen={open}
          onButton={pressButton}
          onDoNow={onDoNow}
        />
      ))}
      {needs ? <NeedsYou card={needs} onJob={pick} onOpen={open} onButton={pressButton} /> : null}
      <Techs card={techsCard(board, view)} onJob={pick} onOpen={open} />
      {comingUp ? <ComingUp card={comingUp} onJob={pick} onOpen={open} onDoNow={onDoNow} /> : null}
      {/* Last: a long day's done jobs would push the techs out of sight. */}
      {done ? <Closed card={done} onOpen={open} /> : null}
      {canceled ? <Closed card={canceled} onOpen={open} /> : null}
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
  name: { ...tokens.text.heading2, color: colors.text.primary, paddingHorizontal: space.xs },
}));
